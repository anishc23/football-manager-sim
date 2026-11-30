"""Serializers — turn SQLAlchemy models into clean, JSON-safe dictionaries.

Keeping serialization in one place means every API endpoint returns a
consistent shape, and the models stay free of presentation concerns.
"""


def _date(d):
    """ISO-format a date/datetime, or None."""
    return d.isoformat() if d else None


def serialize_club(club, summary=False):
    """Serialize a Club. Pass summary=True for a lightweight version."""
    data = {
        "id": club.id,
        "name": club.name,
        "league": club.league,
        "country": club.country,
        "transfer_budget": club.transfer_budget,
    }
    if summary:
        return data
    data.update({
        "stadium": club.stadium,
        "stadium_capacity": club.stadium_capacity,
        "overall_rating": club.overall_rating,
        "prestige": club.prestige,
        "wage_budget": club.wage_budget,
        "board_ambition": club.board_ambition,
        "board_confidence": club.board_confidence,
    })
    return data


def serialize_player(player, summary=False, include_market_value=False):
    """Serialize a Player. Pass summary=True for a lightweight version."""
    data = {
        "id": player.id,
        "name": player.name,
        "position": player.position,
        "overall": player.overall,
        "age": player.age,
        "nationality": player.nationality,
    }
    if include_market_value:
        from engine.transfer_valuation import estimate_value
        data["market_value"] = estimate_value(player)
        data["club_id"] = player.club_id
        data["club_name"] = player.club.name if player.club else None
        data["wage_per_week"] = player.wage_per_week
    if summary:
        return data
    data.update({
        "attributes": {
            "pace": player.pace,
            "shooting": player.shooting,
            "passing": player.passing,
            "dribbling": player.dribbling,
            "defending": player.defending,
            "physical": player.physical,
        },
        "potential": player.potential,
        "morale": player.morale,
        "wage_per_week": player.wage_per_week,
        "contract_end_date": _date(player.contract_end_date),
        "release_clause": player.release_clause,
        "club_id": player.club_id,
        "is_injured": player.is_injured,
        "is_captain": player.is_captain,
    })
    return data


def serialize_fixture(fixture):
    """Serialize a Fixture (a scheduled or played match)."""
    data = {
        "id": fixture.id,
        "season_id": fixture.season_id,
        "match_date": _date(fixture.match_date),
        "played": fixture.played,
        "home": {
            "club_id": fixture.home_club_id,
            "name": fixture.home_club.name if fixture.home_club else None,
            "score": fixture.home_score if fixture.played else None,
        },
        "away": {
            "club_id": fixture.away_club_id,
            "name": fixture.away_club.name if fixture.away_club else None,
            "score": fixture.away_score if fixture.played else None,
        },
    }
    if fixture.played and fixture.home_possession is not None:
        data["stats"] = {
            "possession": {"home": fixture.home_possession, "away": fixture.away_possession},
            "shots": {"home": fixture.home_shots, "away": fixture.away_shots},
            "shots_on_target": {"home": fixture.home_shots_on_target, "away": fixture.away_shots_on_target},
            "xg": {"home": fixture.home_xg, "away": fixture.away_xg},
            "corners": {"home": fixture.home_corners, "away": fixture.away_corners},
        }
    return data


def serialize_match_event(event):
    """Serialize a MatchEvent row back to the engine's original event shape."""
    import json

    data = {
        "minute": event.minute,
        "type": event.event_type,
        "team": event.team,
        "player": event.player.name if event.player else None,
        "player_id": event.player_id,
        "description": event.description,
    }
    if event.extra:
        try:
            data.update(json.loads(event.extra))
        except (TypeError, ValueError):
            pass
    return data


def serialize_tactics(tactics, players_by_id=None):
    """Serialize a TacticsSetup. `players_by_id` (optional) resolves
    starting_xi_ids to player summaries instead of bare ids.
    """
    import json

    try:
        xi_ids = json.loads(tactics.starting_xi_ids) if tactics.starting_xi_ids else []
    except (TypeError, ValueError):
        xi_ids = []

    data = {
        "club_id": tactics.club_id,
        "formation": tactics.formation,
        "mentality": tactics.mentality,
        "pressing": tactics.pressing,
        "starting_xi_ids": xi_ids,
    }
    if players_by_id is not None:
        data["starting_xi"] = [
            serialize_player(players_by_id[pid], summary=True)
            for pid in xi_ids if pid in players_by_id
        ]
    return data


def serialize_standing(standing, position=None):
    """Serialize a Standing row. `position` is the 1-indexed table rank."""
    return {
        "position": position,
        "club_id": standing.club_id,
        "club_name": standing.club.name if standing.club else None,
        "played": standing.played,
        "won": standing.won,
        "drawn": standing.drawn,
        "lost": standing.lost,
        "goals_for": standing.gf,
        "goals_against": standing.ga,
        "goal_difference": standing.gd,
        "points": standing.points,
    }
