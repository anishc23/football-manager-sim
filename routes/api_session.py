"""Session endpoints: which club the current browser session is managing.

This game has no login system — a signed Flask session cookie holding
`club_id` is the only "identity" it needs (single local user, not
multi-tenant). These endpoints are the API-native replacement for the
Jinja2 UI's /select-club, /switch-club, and /new-game routes.
"""
from flask import Blueprint, request, session

from models import db, Club
from models.game_state import save_game_state
from .api_common import ok, err, get_current_club
from .serializers import serialize_club

api_session_bp = Blueprint("api_session", __name__, url_prefix="/api/v1/session")


@api_session_bp.route("", methods=["GET"])
def get_session():
    """Get the current session's selected club, if any
    ---
    tags: [Session]
    responses:
      200: {description: Current club, or null if none selected}
    """
    club = get_current_club()
    return ok({
        "club_id": club.id if club else None,
        "club": serialize_club(club, summary=True) if club else None,
    })


@api_session_bp.route("/select-club", methods=["POST"])
def select_club():
    """Select the club to manage for this session
    ---
    tags: [Session]
    responses:
      200: {description: Club selected}
      404: {description: Club not found}
    """
    data = request.json or {}
    club = Club.query.get(data.get("club_id"))
    if not club:
        return err("Club not found", 404)

    session["club_id"] = club.id
    session.modified = True
    save_game_state("last_club_id", club.id)

    return ok({"club": serialize_club(club, summary=True)})


@api_session_bp.route("/switch-club", methods=["POST"])
def switch_club():
    """Clear the current club selection
    ---
    tags: [Session]
    responses:
      200: {description: Selection cleared}
    """
    session.pop("club_id", None)
    session.pop("starting_11", None)
    session.pop("bench", None)
    session.pop("formation", None)
    save_game_state("last_club_id", "")
    return ok({"status": "cleared"})


@api_session_bp.route("/new-game", methods=["POST"])
def new_game():
    """Wipe the save and reseed a fresh game
    ---
    tags: [Session]
    responses:
      200: {description: New game started}
    """
    session.clear()
    db.drop_all()
    db.create_all()
    from data.seed_data import seed_all
    seed_all()
    save_game_state("last_club_id", "")
    save_game_state("last_formation", "")
    save_game_state("last_starting_11", "")
    return ok({"status": "new_game_started"})
