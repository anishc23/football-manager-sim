"""Transfer market endpoints: search and bid, mirroring the internal
/api/transfer/search and /api/transfer/bid endpoints in routes/main.py but
as documented, versioned, club-agnostic (session-driven) API endpoints.
"""
from flask import Blueprint, request

from models import db, Player
from engine.transfer_valuation import estimate_value
from .api_common import ok, err, get_current_club
from .serializers import serialize_player

api_transfers_bp = Blueprint("api_transfers", __name__, url_prefix="/api/v1/transfers")


@api_transfers_bp.route("/search")
def search():
    """Search players available to buy (excludes the current club's own squad)
    ---
    tags: [Transfers]
    parameters:
      - {name: q, in: query, type: string, required: false}
      - {name: position, in: query, type: string, required: false}
    responses:
      200: {description: Up to 20 matching players with market value}
      403: {description: No club selected}
    """
    club = get_current_club()
    if not club:
        return err("No club selected", 403)

    query = Player.query.filter(Player.club_id != club.id)
    q = request.args.get("q")
    position = request.args.get("position")
    if q:
        query = query.filter(Player.name.ilike(f"%{q}%"))
    if position:
        query = query.filter(Player.position == position)

    players = query.order_by(Player.overall.desc()).limit(20).all()
    return ok([serialize_player(p, summary=True, include_market_value=True) for p in players])


@api_transfers_bp.route("/bid", methods=["POST"])
def bid():
    """Submit a transfer bid for a player
    ---
    tags: [Transfers]
    responses:
      200: {description: "Bid result: accepted, countered, or rejected"}
      400: {description: Invalid bid}
      403: {description: No club selected}
      404: {description: Player not found}
    """
    club = get_current_club()
    if not club:
        return err("No club selected", 403)

    data = request.json or {}
    player = Player.query.get(data.get("player_id"))
    if not player:
        return err("Player not found", 404)

    try:
        offer_amount = float(data.get("amount", 0))
    except (TypeError, ValueError):
        return err("amount must be a number", 400)

    if offer_amount > (club.transfer_budget or 0):
        return ok({"result": "rejected", "message": "Board blocked: Insufficient transfer funds."})

    market_value = estimate_value(player)

    if offer_amount >= market_value * 0.95:
        old_club_name = player.club.name if player.club else None
        player.club_id = club.id
        club.transfer_budget -= offer_amount
        db.session.commit()
        return ok({
            "result": "accepted",
            "message": f"{old_club_name} accepts your offer of €{offer_amount:,.0f}! {player.name} joins your club!",
            "new_budget": club.transfer_budget,
        })

    if offer_amount >= market_value * 0.75:
        counter = int(market_value * 0.97)
        return ok({
            "result": "counter",
            "counter_amount": counter,
            "message": f"{player.club.name} rejects but counters with €{counter:,.0f}.",
        })

    return ok({
        "result": "rejected",
        "message": f"{player.club.name} rejects your offer. Try a higher bid.",
    })
