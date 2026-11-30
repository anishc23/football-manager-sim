"""Match lifecycle endpoints: lineup, start, live (event feed), substitution,
finish. Replaces the module-level `match_states = {}` dict that routes/main.py
used to keep in-process — that dict silently breaks under gunicorn's multiple
workers (a poll can land on a different worker than the one that started the
match). Events now live in the `Match`/`MatchEvent` tables instead.
"""
import json
import random
from datetime import datetime

from flask import Blueprint, request

from models import db, Club, Fixture, Player
from models.match import Match, MatchEvent
from models.tactics import TacticsSetup
from engine.match_engine import simulate_match, apply_injuries
from engine.standings import apply_standings, update_board_confidence
from .api_common import ok, err, get_current_club
from .serializers import serialize_fixture, serialize_match_event, serialize_player

api_match_bp = Blueprint("api_match", __name__, url_prefix="/api/v1")


def _require_fixture_and_club(fixture_id):
    """Loads the fixture and confirms the current session's club is playing in it."""
    fixture = Fixture.query.get(fixture_id)
    if not fixture:
        return None, None, err("Fixture not found", 404)
    club = get_current_club()
    if not club or club.id not in (fixture.home_club_id, fixture.away_club_id):
        return None, None, err("No club selected for this fixture", 403)
    return fixture, club, None


# --------------------------------------------------------------------------- #
# Lineup
# --------------------------------------------------------------------------- #
@api_match_bp.route("/fixtures/<int:fixture_id>/lineup", methods=["GET"])
def get_lineup(fixture_id):
    """Get the current club's squad (grouped by position) and saved lineup
    ---
    tags: [Match]
    parameters:
      - {name: fixture_id, in: path, type: integer, required: true}
    responses:
      200: {description: Squad grouped by position plus saved starting XI}
      403: {description: No club selected for this fixture}
      404: {description: Fixture not found}
    """
    fixture, club, error = _require_fixture_and_club(fixture_id)
    if error:
        return error

    players = Player.query.filter_by(club_id=club.id).order_by(Player.overall.desc()).all()
    players_by_position = {
        "GK": [serialize_player(p, summary=True) for p in players if p.position == "GK"],
        "DEF": [serialize_player(p, summary=True) for p in players if p.position in ("RB", "CB", "LB")],
        "MID": [serialize_player(p, summary=True) for p in players if p.position in ("CDM", "CM", "CAM")],
        "ATT": [serialize_player(p, summary=True) for p in players if p.position in ("LW", "RW", "ST")],
    }

    tactics = TacticsSetup.query.filter_by(club_id=club.id).first()
    starting_xi_ids = []
    if tactics and tactics.starting_xi_ids:
        try:
            starting_xi_ids = json.loads(tactics.starting_xi_ids)
        except (TypeError, ValueError):
            starting_xi_ids = []

    return ok({
        "fixture_id": fixture_id,
        "club_id": club.id,
        "players_by_position": players_by_position,
        "starting_xi_ids": starting_xi_ids,
        "formation": tactics.formation if tactics else "4-3-3",
    })


@api_match_bp.route("/fixtures/<int:fixture_id>/lineup", methods=["POST"])
def save_lineup(fixture_id):
    """Save the current club's starting XI/formation for this fixture
    ---
    tags: [Match]
    parameters:
      - {name: fixture_id, in: path, type: integer, required: true}
    responses:
      200: {description: Lineup saved}
      403: {description: No club selected for this fixture}
      404: {description: Fixture not found}
    """
    fixture, club, error = _require_fixture_and_club(fixture_id)
    if error:
        return error

    data = request.json or {}
    starting_xi_ids = data.get("starting_xi_ids", [])
    formation = data.get("formation", "4-3-3")

    tactics = TacticsSetup.query.filter_by(club_id=club.id).first()
    if not tactics:
        tactics = TacticsSetup(club_id=club.id)
        db.session.add(tactics)
    tactics.formation = formation
    tactics.starting_xi_ids = json.dumps(starting_xi_ids)
    db.session.commit()

    return ok({"status": "saved"})


# --------------------------------------------------------------------------- #
# Match lifecycle: start / live / substitution / finish
# --------------------------------------------------------------------------- #
def _resolve_player_id(fixture, team, name):
    if not name:
        return None
    club_id = fixture.home_club_id if team == "home" else fixture.away_club_id
    player = Player.query.filter_by(club_id=club_id, name=name).first()
    return player.id if player else None


_EVENT_COLUMN_KEYS = {"minute", "type", "team", "player", "player_id", "description",
                       "score_home", "score_away"}


def _persist_events(match, fixture, events):
    rows = []
    for event in events:
        player_id = event.get("player_id") or _resolve_player_id(fixture, event.get("team"), event.get("player"))
        extra = {k: v for k, v in event.items() if k not in _EVENT_COLUMN_KEYS}
        rows.append(MatchEvent(
            match_id=match.id,
            minute=event["minute"],
            event_type=event["type"],
            team=event.get("team"),
            player_id=player_id,
            description=event.get("description"),
            extra=json.dumps(extra) if extra else None,
        ))
    db.session.bulk_save_objects(rows)


@api_match_bp.route("/fixtures/<int:fixture_id>/start", methods=["POST"])
def start_match(fixture_id):
    """Simulate the fixture and persist its events (idempotent while unfinished)
    ---
    tags: [Match]
    parameters:
      - {name: fixture_id, in: path, type: integer, required: true}
    responses:
      201: {description: Match started, events generated}
      200: {description: Match was already started, returning existing state}
      403: {description: No club selected for this fixture}
      404: {description: Fixture not found}
      409: {description: Fixture already played}
    """
    fixture, club, error = _require_fixture_and_club(fixture_id)
    if error:
        return error
    if fixture.played:
        return err("Fixture has already been played", 409)

    existing = Match.query.filter_by(fixture_id=fixture_id).first()
    if existing and not existing.finished_at:
        return ok({"match_id": existing.id, "status": "already_started"}, status=200)

    events, stats = simulate_match(fixture)

    match = existing or Match(
        fixture_id=fixture_id,
        home_club_id=fixture.home_club_id,
        away_club_id=fixture.away_club_id,
    )
    match.stats_json = json.dumps(stats)
    db.session.add(match)
    db.session.flush()

    _persist_events(match, fixture, events)
    db.session.commit()

    return ok({"match_id": match.id, "status": "started"}, status=201)


@api_match_bp.route("/fixtures/<int:fixture_id>/live")
def get_live(fixture_id):
    """Fetch the persisted event feed for a started fixture
    ---
    tags: [Match]
    parameters:
      - {name: fixture_id, in: path, type: integer, required: true}
      - {name: before_minute, in: query, type: integer, required: false,
         description: "Only return events up to this minute, for progressive reveal"}
    responses:
      200: {description: Event feed and match status}
      404: {description: Match not started for this fixture}
    """
    match = Match.query.filter_by(fixture_id=fixture_id).first()
    if not match:
        return err("Match not started for this fixture", 404)

    query = MatchEvent.query.filter_by(match_id=match.id)
    before_minute = request.args.get("before_minute", type=int)
    if before_minute is not None:
        query = query.filter(MatchEvent.minute <= before_minute)
    events = query.order_by(MatchEvent.minute, MatchEvent.id).all()

    return ok({
        "match_id": match.id,
        "events": [serialize_match_event(e) for e in events],
        "finished": match.finished_at is not None,
    })


@api_match_bp.route("/fixtures/<int:fixture_id>/substitution", methods=["POST"])
def make_substitution(fixture_id):
    """Record a manual substitution during playback
    ---
    tags: [Match]
    parameters:
      - {name: fixture_id, in: path, type: integer, required: true}
    responses:
      200: {description: Substitution recorded}
      404: {description: Match not started for this fixture}
    """
    match = Match.query.filter_by(fixture_id=fixture_id).first()
    if not match:
        return err("Match not started for this fixture", 404)

    data = request.json or {}
    player_off = Player.query.get(data.get("player_off_id"))
    player_on = Player.query.get(data.get("player_on_id"))
    if not player_off or not player_on:
        return err("player_off_id and player_on_id are required", 400)

    fixture = Fixture.query.get(fixture_id)
    team = "home" if player_off.club_id == fixture.home_club_id else "away"
    minute = data.get("minute", 90)

    event = MatchEvent(
        match_id=match.id, minute=minute, event_type="substitution", team=team,
        player_id=player_on.id,
        description=f"{player_off.name} off, {player_on.name} on",
        extra=json.dumps({"player_off": player_off.name, "player_on": player_on.name, "manual": True}),
    )
    db.session.add(event)
    db.session.commit()

    return ok({"status": "recorded"})


@api_match_bp.route("/fixtures/<int:fixture_id>/finish", methods=["POST"])
def finish_match(fixture_id):
    """Finalize a played fixture: score, stats, standings, board confidence
    ---
    tags: [Match]
    parameters:
      - {name: fixture_id, in: path, type: integer, required: true}
    responses:
      200: {description: Fixture finalized}
      404: {description: Fixture or match not found}
      409: {description: Fixture already finished}
    """
    fixture = Fixture.query.get(fixture_id)
    if not fixture:
        return err("Fixture not found", 404)
    match = Match.query.filter_by(fixture_id=fixture_id).first()
    if not match:
        return err("Match not started for this fixture", 404)
    if fixture.played:
        return err("Fixture already finished", 409)

    events = MatchEvent.query.filter_by(match_id=match.id).order_by(MatchEvent.minute, MatchEvent.id).all()
    home_score = sum(1 for e in events if e.event_type == "goal" and e.team == "home")
    away_score = sum(1 for e in events if e.event_type == "goal" and e.team == "away")

    fixture.home_score = home_score
    fixture.away_score = away_score
    fixture.played = True

    if match.stats_json:
        stats = json.loads(match.stats_json)
        fixture.home_possession = stats["home_possession"]
        fixture.away_possession = stats["away_possession"]
        fixture.home_shots = stats["home_shots"]
        fixture.away_shots = stats["away_shots"]
        fixture.home_shots_on_target = stats["home_shots_on_target"]
        fixture.away_shots_on_target = stats["away_shots_on_target"]
        fixture.home_xg = stats["home_xg"]
        fixture.away_xg = stats["away_xg"]
        fixture.home_corners = stats["home_corners"]
        fixture.away_corners = stats["away_corners"]

    match.finished_at = datetime.utcnow()

    apply_standings(fixture)

    engine_events = [{
        "type": e.event_type, "player_id": e.player_id,
        "severity": json.loads(e.extra).get("severity") if e.extra else None,
    } for e in events if e.event_type == "injury"]
    apply_injuries(engine_events)

    db.session.commit()

    # Auto-simulate all other unplayed fixtures on the same date — only the
    # user's own match is manually played through; the rest of the league
    # auto-resolves so the season keeps moving.
    same_day_fixtures = Fixture.query.filter_by(
        match_date=fixture.match_date, played=False
    ).all()
    for other in same_day_fixtures:
        if other.id == fixture_id:
            continue
        home_club = Club.query.get(other.home_club_id)
        away_club = Club.query.get(other.away_club_id)
        h = home_club.overall_rating if home_club else 75
        a = away_club.overall_rating if away_club else 75
        other.home_score = max(0, min(7, int(random.gauss(h / 25, 1.2))))
        other.away_score = max(0, min(7, int(random.gauss(a / 25, 1.2))))
        other.played = True
        db.session.commit()
        apply_standings(other)
        db.session.commit()

    club_id = get_current_club().id if get_current_club() else None
    if club_id:
        result = None
        if fixture.home_club_id == club_id:
            result = "W" if home_score > away_score else "D" if home_score == away_score else "L"
        elif fixture.away_club_id == club_id:
            result = "W" if away_score > home_score else "D" if away_score == home_score else "L"

        if result:
            from models import Standing
            current_club = Club.query.get(club_id)
            league_clubs = Club.query.filter_by(league=current_club.league).all()
            total_clubs = len(league_clubs)
            all_standings = Standing.query.filter(
                Standing.club_id.in_([c.id for c in league_clubs])
            ).order_by(Standing.points.desc(), Standing.gd.desc(), Standing.gf.desc()).all()
            position = next((i + 1 for i, s in enumerate(all_standings) if s.club_id == club_id), total_clubs)
            update_board_confidence(club_id, result, position, total_clubs)

    return ok({"fixture": serialize_fixture(fixture)})
