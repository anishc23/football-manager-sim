from flask import Flask

from .api import api_bp
from .api_session import api_session_bp
from .api_tactics import api_tactics_bp
from .api_match import api_match_bp
from .api_transfers import api_transfers_bp
from .api_inbox import api_inbox_bp


def register_routes(app: Flask) -> None:
    app.register_blueprint(api_bp)
    app.register_blueprint(api_session_bp)
    app.register_blueprint(api_tactics_bp)
    app.register_blueprint(api_match_bp)
    app.register_blueprint(api_transfers_bp)
    app.register_blueprint(api_inbox_bp)
