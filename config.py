import os

BASE_DIR = os.path.abspath(os.path.dirname(__file__))


class Config:
    SECRET_KEY = os.environ.get("SECRET_KEY", "dev-secret-key-change-me")
    SQLALCHEMY_DATABASE_URI = os.environ.get(
        "DATABASE_URL", f"sqlite:///{os.path.join(BASE_DIR, 'football_manager.db')}"
    )
    SQLALCHEMY_TRACK_MODIFICATIONS = False

    # Origins allowed to hit /api/v1 with credentials (cookies). Only matters
    # for local dev where a separate frontend dev server (e.g. Vite on 5173)
    # calls this Flask app directly cross-origin; in production the frontend
    # is served same-origin by Flask, so CORS doesn't come into play there.
    CORS_ORIGINS = os.environ.get(
        "CORS_ORIGINS", "http://localhost:5173"
    ).split(",")


class DevelopmentConfig(Config):
    DEBUG = True


class ProductionConfig(Config):
    DEBUG = False


config_by_name = {
    "development": DevelopmentConfig,
    "production": ProductionConfig,
}


def get_config():
    env = os.environ.get("FLASK_ENV", "development")
    return config_by_name.get(env, DevelopmentConfig)

