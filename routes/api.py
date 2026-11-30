"""REST API for Football Manager Sim.

A versioned JSON API (mounted at /api/v1) that exposes the game's data and
actions as clean endpoints. It reuses the same models, match engine, and
standings logic as the web UI — the API is a second interface to the same
game, not a reimplementation.

Response envelope
-----------------
Success:  {"success": true,  "data": <payload>}
Error:    {"success": false, "error": {"code": <int>, "message": <str>}}
"""

from flask import Blueprint, request

from models import db, Club, Player, Fixture, Standing
from engine.match_engine import simulate_match, apply_injuries
from .api_common import ok, err
from .serializers import (
    serialize_club,
    serialize_player,
    serialize_fixture,
    serialize_standing,
)

api_bp = Blueprint("api", __name__, url_prefix="/api/v1")


# --------------------------------------------------------------------------- #
# Meta
# --------------------------------------------------------------------------- #
@api_bp.route("/health")
def health():
    """Service health check
    ---
    tags: [Meta]
    responses:
      200: {description: Service is up}
    """
    return ok({"status": "ok", "service": "fm-sim-api", "version": "v1"})


# --------------------------------------------------------------------------- #
# Clubs
# --------------------------------------------------------------------------- #
@api_bp.route("/clubs")
def list_clubs():
    """List all clubs
    ---
    tags: [Clubs]
    parameters:
      - name: league
        in: query
        type: string
        required: false
        description: Filter by league name (e.g. "Premier League")
    responses:
      200:
        description: A list of clubs
    """
    query = Club.query
    league = request.args.get("league")
    if league:
        query = query.filter(Club.league == league)
    clubs = query.order_by(Club.name).all()
    return ok([serialize_club(c, summary=True) for c in clubs])


@api_bp.route("/clubs/<int:club_id>")
def get_club(club_id):
    """Get a single club by ID
    ---
    tags: [Clubs]
    parameters:
      - {name: club_id, in: path, type: integer, required: true}
    responses:
      200: {description: Club details}
      404: {description: Club not found}
    """
    club = Club.query.get(club_id)
    if not club:
        return err("Club not found", 404)
    return ok(serialize_club(club))


@api_bp.route("/clubs/<int:club_id>/squad")
def get_squad(club_id):
    """Get a club's full squad
    ---
    tags: [Clubs]
    parameters:
      - {name: club_id, in: path, type: integer, required: true}
    responses:
      200: {description: Squad with player attributes}
      404: {description: Club not found}
    """
    club = Club.query.get(club_id)
    if not club:
        return err("Club not found", 404)
    players = sorted(club.players, key=lambda p: (p.overall or 0), reverse=True)
    return ok({
        "club": serialize_club(club, summary=True),
        "squad_size": len(players),
        "players": [serialize_player(p) for p in players],
    })


@api_bp.route("/clubs/<int:club_id>/finances")
def get_finances(club_id):
    """Get a club's financial summary
    ---
    tags: [Clubs]
    parameters:
      - {name: club_id, in: path, type: integer, required: true}
    responses:
      200: {description: Budgets and weekly wage bill}
      404: {description: Club not found}
    """
    club = Club.query.get(club_id)
    if not club:
        return err("Club not found", 404)
    weekly_wages = sum((p.wage_per_week or 0) for p in club.players)
    return ok({
        "club": serialize_club(club, summary=True),
        "transfer_budget": club.transfer_budget,
        "wage_budget": club.wage_budget,
        "weekly_wages": weekly_wages,
    })


# --------------------------------------------------------------------------- #
# Players
# --------------------------------------------------------------------------- #
@api_bp.route("/players/<int:player_id>")
def get_player(player_id):
    """Get a single player by ID
    ---
    tags: [Players]
    parameters:
      - {name: player_id, in: path, type: integer, required: true}
    responses:
      200: {description: Player details}
      404: {description: Player not found}
    """
    player = Player.query.get(player_id)
    if not player:
        return err("Player not found", 404)
    return ok(serialize_player(player))


@api_bp.route("/players/search")
def search_players():
    """Search players by name and/or position
    ---
    tags: [Players]
    parameters:
      - {name: name, in: query, type: string, required: false}
      - {name: position, in: query, type: string, required: false, description: "e.g. ST, CB, GK"}
    responses:
      200: {description: Up to 50 matching players}
    """
    query = Player.query
    name = request.args.get("name")
    position = request.args.get("position")
    if name:
        query = query.filter(Player.name.ilike(f"%{name}%"))
    if position:
        query = query.filter(Player.position == position)
    players = query.order_by(Player.overall.desc()).limit(50).all()
    return ok([serialize_player(p, summary=True) for p in players])


# --------------------------------------------------------------------------- #
# League table & fixtures
# --------------------------------------------------------------------------- #
@api_bp.route("/standings")
def get_standings():
    """Get the league table
    ---
    tags: [League]
    parameters:
      - {name: league, in: query, type: string, required: false, description: "Defaults to Premier League"}
    responses:
      200: {description: Ordered league table}
      404: {description: League not found}
    """
    league = request.args.get("league", "Premier League")
    club_ids = [c.id for c in Club.query.filter(Club.league == league).all()]
    if not club_ids:
        return err(f"No clubs found for league '{league}'", 404)
    rows = (
        Standing.query.filter(Standing.club_id.in_(club_ids))
        .order_by(Standing.points.desc(), Standing.gd.desc(), Standing.gf.desc())
        .all()
    )
    return ok({
        "league": league,
        "table": [serialize_standing(s, position=i + 1) for i, s in enumerate(rows)],
    })


@api_bp.route("/fixtures")
def list_fixtures():
    """List fixtures
    ---
    tags: [Fixtures]
    parameters:
      - {name: club_id, in: query, type: integer, required: false}
      - {name: played, in: query, type: string, required: false, description: "true or false"}
    responses:
      200: {description: List of fixtures}
    """
    query = Fixture.query
    club_id = request.args.get("club_id", type=int)
    if club_id:
        query = query.filter(
            (Fixture.home_club_id == club_id) | (Fixture.away_club_id == club_id)
        )
    played = request.args.get("played")
    if played is not None:
        query = query.filter(Fixture.played == (played.lower() == "true"))
    fixtures = query.order_by(Fixture.match_date).all()
    return ok([serialize_fixture(f) for f in fixtures])


@api_bp.route("/fixtures/<int:fixture_id>")
def get_fixture(fixture_id):
    """Get a single fixture by ID
    ---
    tags: [Fixtures]
    parameters:
      - {name: fixture_id, in: path, type: integer, required: true}
    responses:
      200: {description: Fixture details}
      404: {description: Fixture not found}
    """
    fixture = Fixture.query.get(fixture_id)
    if not fixture:
        return err("Fixture not found", 404)
    return ok(serialize_fixture(fixture))


# --------------------------------------------------------------------------- #
# Actions (write)
# --------------------------------------------------------------------------- #
@api_bp.route("/fixtures/<int:fixture_id>/simulate", methods=["POST"])
def simulate_fixture(fixture_id):
    """Simulate an unplayed fixture
    ---
    tags: [Fixtures]
    parameters:
      - {name: fixture_id, in: path, type: integer, required: true}
    responses:
      201: {description: Result with generated match events; table updated}
      404: {description: Fixture not found}
      409: {description: Fixture already played}
    """
    fixture = Fixture.query.get(fixture_id)
    if not fixture:
        return err("Fixture not found", 404)
    if fixture.played:
        return err("Fixture has already been played", 409)

    # Reuse the real match engine, then derive the final score from its events.
    events, stats = simulate_match(fixture)
    if events:
        last = events[-1]
        home_score = last.get("score_home", 0)
        away_score = last.get("score_away", 0)
    else:
        home_score = away_score = 0

    fixture.home_score = home_score
    fixture.away_score = away_score
    fixture.played = True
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

    _apply_standings(fixture)
    apply_injuries(events)

    try:
        db.session.commit()
    except Exception as exc:  # pragma: no cover - defensive
        db.session.rollback()
        return err(f"Failed to persist result: {exc}", 500)

    return ok({
        "fixture": serialize_fixture(fixture),
        "events": events,
        "stats": stats,
    }, status=201)


def _apply_standings(fixture):
    """Update both clubs' Standing rows for a freshly played fixture."""
    def get_or_create(club_id):
        row = Standing.query.filter_by(
            season_id=fixture.season_id, club_id=club_id
        ).first()
        if not row:
            row = Standing(
                season_id=fixture.season_id, club_id=club_id,
                played=0, won=0, drawn=0, lost=0, gf=0, ga=0, gd=0, points=0,
            )
            db.session.add(row)
            db.session.flush()
        return row

    home = get_or_create(fixture.home_club_id)
    away = get_or_create(fixture.away_club_id)

    home.played += 1
    away.played += 1
    home.gf += fixture.home_score
    home.ga += fixture.away_score
    away.gf += fixture.away_score
    away.ga += fixture.home_score
    home.gd = home.gf - home.ga
    away.gd = away.gf - away.ga

    if fixture.home_score > fixture.away_score:
        home.won += 1
        home.points += 3
        away.lost += 1
    elif fixture.home_score == fixture.away_score:
        home.drawn += 1
        away.drawn += 1
        home.points += 1
        away.points += 1
    else:
        away.won += 1
        away.points += 3
        home.lost += 1


# --------------------------------------------------------------------------- #
# Error handlers (scoped to this blueprint)
# --------------------------------------------------------------------------- #
@api_bp.errorhandler(404)
def _not_found(_e):
    return err("Resource not found", 404)


@api_bp.errorhandler(405)
def _method_not_allowed(_e):
    return err("Method not allowed", 405)


@api_bp.errorhandler(500)
def _server_error(_e):
    return err("Internal server error", 500)
