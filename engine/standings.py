"""League standings, board confidence, and board inbox messages.

This logic used to be duplicated between routes/api.py's `_apply_standings`
and routes/main.py's `update_standings`/`update_board_confidence` — both the
web UI and the API now call these same functions instead of each keeping
their own copy.
"""
from models import db, Standing, Club
from models.inbox import InboxMessage


def apply_standings(fixture):
    """Updates both clubs' Standing rows for a freshly played fixture."""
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


def add_inbox_message(club_id, subject_text, message_text):
    msg = InboxMessage(
        club_id=club_id,
        subject=subject_text,
        message=message_text,
        is_read=False,
    )
    db.session.add(msg)
    db.session.commit()


def update_board_confidence(club_id, match_result, league_position, total_clubs):
    """Adjusts a club's board_confidence after a played match and, at the
    thresholds a board would actually react to, drops an inbox message.
    """
    club = Club.query.get(club_id)
    if not club:
        return

    current = club.board_confidence or 50

    if match_result == 'W':
        current += 5
    elif match_result == 'D':
        current += 1
    elif match_result == 'L':
        current -= 7

    position_ratio = league_position / total_clubs
    if position_ratio <= 0.2:
        current += 3
    elif position_ratio <= 0.4:
        current += 1
    elif position_ratio >= 0.8:
        current -= 5
    elif position_ratio >= 0.6:
        current -= 2

    club.board_confidence = max(0, min(100, current))
    db.session.commit()

    review_message = (
        "Based on current league standing and result quality, your confidence "
        "rating has been updated accordingly. We urge you to focus on "
        "consistency and ensure the team's playing style reflects the "
        "standards expected at this club."
    )
    if club.board_confidence <= 20:
        add_inbox_message(club_id, "Board Performance Review",
                           f"The board is extremely concerned about recent results. Immediate improvement is required. {review_message}")
    elif club.board_confidence <= 40:
        add_inbox_message(club_id, "Board Performance Review",
                           f"Results have been disappointing. The board expects better performances. {review_message}")
    elif club.board_confidence >= 80:
        add_inbox_message(club_id, "Board Performance Review",
                           f"Excellent work! The board is very pleased with recent performances. {review_message}")
    elif club.board_confidence >= 65:
        add_inbox_message(club_id, "Board Performance Review",
                           f"Good results recently. Keep up the positive momentum. {review_message}")
