"""Tactics endpoints: a club's saved formation/mentality/pressing/starting XI.

TacticsSetup is the single source of truth for a club's lineup — the old
Jinja2 UI used to also mirror this into session['starting_11']/GameState,
which meant three places could disagree. The API only ever reads/writes
TacticsSetup.
"""
import json

from flask import Blueprint, request

from models import db, Player
from models.tactics import TacticsSetup
from .api_common import ok, err
from .serializers import serialize_tactics

api_tactics_bp = Blueprint("api_tactics", __name__, url_prefix="/api/v1")


@api_tactics_bp.route("/clubs/<int:club_id>/tactics", methods=["GET"])
def get_tactics(club_id):
    """Get a club's saved tactics
    ---
    tags: [Tactics]
    parameters:
      - {name: club_id, in: path, type: integer, required: true}
    responses:
      200: {description: Saved tactics, or sensible defaults if none saved}
    """
    tactics = TacticsSetup.query.filter_by(club_id=club_id).first()
    if not tactics:
        return ok({
            "club_id": club_id, "formation": "4-3-3", "mentality": "Balanced",
            "pressing": "60", "starting_xi_ids": [], "starting_xi": [],
        })

    players = {p.id: p for p in Player.query.filter_by(club_id=club_id).all()}
    return ok(serialize_tactics(tactics, players_by_id=players))


@api_tactics_bp.route("/clubs/<int:club_id>/tactics", methods=["PUT"])
def save_tactics(club_id):
    """Save a club's tactics
    ---
    tags: [Tactics]
    parameters:
      - {name: club_id, in: path, type: integer, required: true}
    responses:
      200: {description: Tactics saved}
      400: {description: Invalid starting_xi_ids}
    """
    data = request.json or {}
    starting_xi_ids = data.get("starting_xi_ids", [])
    if not isinstance(starting_xi_ids, list):
        return err("starting_xi_ids must be a list of player ids", 400)

    tactics = TacticsSetup.query.filter_by(club_id=club_id).first()
    if not tactics:
        tactics = TacticsSetup(club_id=club_id)
        db.session.add(tactics)

    tactics.formation = data.get("formation", tactics.formation or "4-3-3")
    tactics.mentality = data.get("mentality", tactics.mentality or "Balanced")
    tactics.pressing = str(data.get("pressing", tactics.pressing or "60"))
    tactics.starting_xi_ids = json.dumps(starting_xi_ids)
    db.session.commit()

    players = {p.id: p for p in Player.query.filter_by(club_id=club_id).all()}
    return ok(serialize_tactics(tactics, players_by_id=players))
