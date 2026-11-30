from flask import Flask, send_from_directory
from flask_cors import CORS
import os
import webbrowser
from threading import Timer
from config import get_config
from models import db
from routes import register_routes
from routes.api_common import err

FRONTEND_DIST = os.path.join(os.path.dirname(os.path.abspath(__file__)), "frontend", "dist")


def _init_docs(app):
    """Attach an interactive Swagger UI at /api/docs (best-effort)."""
    try:
        from flasgger import Swagger
    except ImportError:
        return  # docs are optional; the API works without them
    template = {
        "swagger": "2.0",
        "info": {
            "title": "Football Manager Sim API",
            "description": "A versioned REST API exposing clubs, squads, "
                           "players, fixtures, the league table, and match "
                           "simulation for the Football Manager Sim game.",
            "version": "1.0.0",
        },
        "basePath": "/",
        "schemes": ["http"],
    }
    config = {
        "headers": [],
        "specs": [{
            "endpoint": "apispec",
            "route": "/api/apispec.json",
            "rule_filter": lambda rule: rule.rule.startswith("/api/v1"),
            "model_filter": lambda tag: True,
        }],
        "static_url_path": "/flasgger_static",
        "swagger_ui": True,
        "specs_route": "/api/docs",
    }
    Swagger(app, template=template, config=config)


def _migrate_additive_columns(app):
    """Add columns introduced after a table already exists in a local SQLite DB.

    db.create_all() only creates missing *tables*, not new columns on ones
    that already exist. There's no Alembic here, so for a handful of nullable
    scalar columns a tiny guarded ALTER TABLE per-column is simpler and safer
    than requiring a full /new-game wipe every time the schema grows.
    """
    from sqlalchemy import text, inspect

    new_columns = {
        "fixtures": {
            "home_possession": "INTEGER", "away_possession": "INTEGER",
            "home_shots": "INTEGER", "away_shots": "INTEGER",
            "home_shots_on_target": "INTEGER", "away_shots_on_target": "INTEGER",
            "home_xg": "FLOAT", "away_xg": "FLOAT",
            "home_corners": "INTEGER", "away_corners": "INTEGER",
        },
        "match_events": {
            "team": "VARCHAR(8)",
            "extra": "TEXT",
        },
        "matches": {
            "stats_json": "TEXT",
        },
    }

    inspector = inspect(db.engine)
    existing_tables = set(inspector.get_table_names())
    for table, columns in new_columns.items():
        if table not in existing_tables:
            continue  # table will be created fresh by db.create_all() with the column already present
        existing_columns = {c["name"] for c in inspector.get_columns(table)}
        for column, sql_type in columns.items():
            if column in existing_columns:
                continue
            try:
                db.session.execute(text(f"ALTER TABLE {table} ADD COLUMN {column} {sql_type}"))
                db.session.commit()
            except Exception as exc:  # pragma: no cover - defensive, e.g. concurrent worker race
                db.session.rollback()
                print(f"Migration warning: could not add {table}.{column}: {exc}")


def create_app():
    app = Flask(__name__)
    app_config = get_config()
    app.config.from_object(app_config)
    db.init_app(app)
    CORS(app, supports_credentials=True, origins=app.config["CORS_ORIGINS"],
         resources={r"/api/*": {"origins": app.config["CORS_ORIGINS"]}})
    register_routes(app)
    _init_docs(app)

    with app.app_context():
        _migrate_additive_columns(app)
        db.create_all()
        from models.club import Club
        if Club.query.count() == 0:
            from data.seed_data import seed_all
            seed_all()

    return app

app = create_app()

@app.before_request
def restore_session():
    from flask import session
    if 'club_id' not in session:
        try:
            from models.game_state import GameState
            import json
            
            club_id_state = GameState.query.filter_by(
                key='last_club_id').first()
            if club_id_state and club_id_state.value:
                club_id = int(club_id_state.value)
                from models.club import Club
                club = Club.query.get(club_id)
                if club:
                    session['club_id'] = club_id
                    
                    # Restore formation
                    form_state = GameState.query.filter_by(
                        key='last_formation').first()
                    if form_state and form_state.value:
                        session['formation'] = form_state.value
                    
                    # Restore starting 11
                    xi_state = GameState.query.filter_by(
                        key='last_starting_11').first()
                    if xi_state and xi_state.value:
                        try:
                            session['starting_11'] = json.loads(
                                xi_state.value)
                        except:
                            pass
                    
                    session.modified = True
                    print(f"Session restored for club: {club.name}")
        except Exception as e:
            print(f"Session restore error: {e}")

@app.route('/admin/fix-nationalities')
def fix_nationalities():
    from data.seed_data import get_nationality, REAL_PLAYER_NATIONALITIES
    from models.player import Player
    from models.club import Club
    players = Player.query.all()
    fixed = 0
    for player in players:
        needs_fix = (
            not player.nationality or 
            player.nationality.strip() == '' or 
            player.nationality == 'Unknown' or
            player.nationality == 'None'
        )
        if needs_fix:
            if player.name in REAL_PLAYER_NATIONALITIES:
                player.nationality = REAL_PLAYER_NATIONALITIES[player.name]
            else:
                club = Club.query.get(player.club_id)
                league = club.league if club else None
                player.nationality = get_nationality(league)
            fixed += 1
    db.session.commit()
    return f"Fixed {fixed} players nationality. <a href='/'>Go home</a>"


@app.route("/", defaults={"path": ""})
@app.route("/<path:path>")
def serve_spa(path):
    """Serves the built React SPA for anything not already matched by /api/*.

    Werkzeug always prefers a fully-static rule (e.g. /api/v1/clubs) over this
    generic path converter, so real API routes are matched first; this only
    ever runs for genuinely unmatched paths — either an invalid /api/* call
    (answered with the same JSON envelope the API uses) or a client-side SPA
    route / static asset, which index.html + React Router take over from.
    """
    if path.startswith("api/"):
        return err("Resource not found", 404)
    candidate = os.path.join(FRONTEND_DIST, path)
    if path and os.path.isfile(candidate):
        return send_from_directory(FRONTEND_DIST, path)
    return send_from_directory(FRONTEND_DIST, "index.html")


if __name__ == "__main__":
    # Port 5000 is used by macOS Control Center (AirPlay Receiver) by default,
    # so we use 5050 instead. Override with the PORT env var if needed.
    port = int(os.environ.get("PORT", 5050))

    # Only auto-open browser when launched directly, not from the portal
    if not os.environ.get('LAUNCHED_FROM_PORTAL'):
        def open_browser():
            webbrowser.open(f"http://127.0.0.1:{port}/")
        Timer(1.5, open_browser).start()
    app.run(host="127.0.0.1", port=port, debug=False)
