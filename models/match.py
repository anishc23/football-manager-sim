from datetime import datetime

from . import db


class Match(db.Model):
    __tablename__ = "matches"

    id = db.Column(db.Integer, primary_key=True)
    fixture_id = db.Column(db.Integer, db.ForeignKey("fixtures.id"), nullable=False)

    home_club_id = db.Column(db.Integer, db.ForeignKey("clubs.id"), nullable=False)
    away_club_id = db.Column(db.Integer, db.ForeignKey("clubs.id"), nullable=False)

    home_goals = db.Column(db.Integer, default=0)
    away_goals = db.Column(db.Integer, default=0)

    started_at = db.Column(db.DateTime, default=datetime.utcnow)
    finished_at = db.Column(db.DateTime)

    # JSON-encoded match totals (possession/shots/xg/corners) from the engine,
    # held here between /start (when they're computed) and /finish (when they
    # get copied onto the Fixture row) — only ever consumed as a whole blob.
    stats_json = db.Column(db.Text)

    events = db.relationship("MatchEvent", back_populates="match", lazy="dynamic")


class MatchEvent(db.Model):
    __tablename__ = "match_events"

    id = db.Column(db.Integer, primary_key=True)
    match_id = db.Column(db.Integer, db.ForeignKey("matches.id"), nullable=False)

    minute = db.Column(db.Integer, nullable=False)
    event_type = db.Column(
        db.String(32), nullable=False
    )  # goal/yellow_card/substitution/chance/injury/etc.
    team = db.Column(db.String(8))  # "home" or "away"
    player_id = db.Column(db.Integer, db.ForeignKey("players.id"), nullable=True)
    description = db.Column(db.String(256))

    # JSON-encoded extras from the match engine's enriched event schema
    # (zone/x/y/possession_sequence_id/on_ball_team/severity/etc.) — only
    # ever consumed as a whole blob by the event renderer, so a single text
    # column is simpler here than one column per field.
    extra = db.Column(db.Text)

    created_at = db.Column(db.DateTime, default=datetime.utcnow)

    match = db.relationship("Match", back_populates="events")
    player = db.relationship("Player")

