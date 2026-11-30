"""Inbox endpoints: board messages for the current club."""
from flask import Blueprint

from models import db, InboxMessage
from .api_common import ok, err, get_current_club

api_inbox_bp = Blueprint("api_inbox", __name__, url_prefix="/api/v1/inbox")


@api_inbox_bp.route("")
def list_inbox():
    """List board messages for the current club
    ---
    tags: [Inbox]
    responses:
      200: {description: Messages, newest first}
      403: {description: No club selected}
    """
    club = get_current_club()
    if not club:
        return err("No club selected", 403)

    messages = InboxMessage.query.filter_by(club_id=club.id) \
        .order_by(InboxMessage.date_sent.desc(), InboxMessage.id.desc()).all()

    if not messages:
        db.session.add_all([
            InboxMessage(
                club_id=club.id, subject="Welcome to the Club",
                message="Welcome, Manager. The board has full confidence in your ability to lead this club forward. "
                        "Our ambition this season is clear - we expect you to deliver results that match our standing "
                        "in this league. Your transfer budget has been allocated and the squad is yours to shape. "
                        "We look forward to seeing your vision unfold on the pitch.",
            ),
            InboxMessage(
                club_id=club.id, subject="Transfer Window Open",
                message="The transfer window is now officially open. You have been allocated a transfer budget to "
                        "strengthen the squad as you see fit. The board trusts your judgment on recruitment - however, "
                        "we expect any significant expenditure to be matched by improved performances. Wage budget "
                        "constraints must also be respected. Good luck in the market.",
            ),
            InboxMessage(
                club_id=club.id, subject="Board Performance Review",
                message="The board has reviewed recent match performances and results. Based on current league "
                        "standing and result quality, your confidence rating has been updated accordingly. We urge "
                        "you to focus on consistency and ensure the team's playing style reflects the standards "
                        "expected at this club.",
            ),
        ])
        db.session.commit()
        messages = InboxMessage.query.filter_by(club_id=club.id) \
            .order_by(InboxMessage.date_sent.desc(), InboxMessage.id.desc()).all()

    return ok([{
        "id": m.id,
        "subject": m.subject,
        "message": m.message,
        "is_read": m.is_read,
        "date_sent": m.date_sent.isoformat() if m.date_sent else None,
    } for m in messages])


@api_inbox_bp.route("/<int:message_id>/read", methods=["POST"])
def mark_read(message_id):
    """Mark a message as read
    ---
    tags: [Inbox]
    parameters:
      - {name: message_id, in: path, type: integer, required: true}
    responses:
      200: {description: Marked as read}
      403: {description: No club selected}
      404: {description: Message not found}
    """
    club = get_current_club()
    if not club:
        return err("No club selected", 403)

    message = InboxMessage.query.filter_by(id=message_id, club_id=club.id).first()
    if not message:
        return err("Message not found", 404)

    message.is_read = True
    db.session.commit()
    return ok({"status": "read"})
