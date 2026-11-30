from models import db
from datetime import datetime

class GameState(db.Model):
    __tablename__ = 'game_state'
    id = db.Column(db.Integer, primary_key=True)
    key = db.Column(db.String(50), unique=True, nullable=False)
    value = db.Column(db.String(500), nullable=True)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow)


def save_game_state(key, value):
    state = GameState.query.filter_by(key=key).first()
    if not state:
        state = GameState(key=key)
        db.session.add(state)
    state.value = str(value)
    state.updated_at = datetime.utcnow()
    db.session.commit()


def load_game_state(key):
    state = GameState.query.filter_by(key=key).first()
    return state.value if state else None
