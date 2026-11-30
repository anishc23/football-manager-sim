"""Unit tests for the match engine's realism model: line strengths, xG bounds,
possession clamping, injury event structure, and tactics effects. These test
the engine directly (not through the HTTP API) since it has grown complex
enough to deserve its own coverage independent of the API layer.
"""
import os
import tempfile

import pytest


@pytest.fixture(scope="module")
def app_ctx():
    db_fd, db_path = tempfile.mkstemp(suffix=".db")
    os.environ["DATABASE_URL"] = f"sqlite:///{db_path}"
    os.environ["LAUNCHED_FROM_PORTAL"] = "1"

    from app import create_app
    app = create_app()
    with app.app_context():
        yield app

    os.close(db_fd)
    os.unlink(db_path)


@pytest.fixture
def sample_fixture(app_ctx):
    from models import Fixture
    return Fixture.query.filter_by(played=False).first()


# --------------------------------------------------------------------------- #
# Pure helpers (no DB needed)
# --------------------------------------------------------------------------- #
def test_effective_rating_uses_position_attributes():
    from types import SimpleNamespace
    from engine.match_engine import _effective_rating

    striker = SimpleNamespace(position="ST", overall=70, shooting=90, pace=90,
                              dribbling=80, defending=30, physical=70, passing=50)
    defender = SimpleNamespace(position="CB", overall=70, shooting=30, pace=60,
                               dribbling=40, defending=90, physical=85, passing=50)

    # A striker's blended rating should lean on shooting/pace, lifting it above flat `overall`.
    assert _effective_rating(striker) > striker.overall
    # A CB's blended rating should lean on defending/physical, likewise above `overall`.
    assert _effective_rating(defender) > defender.overall


def test_shot_xg_bounds():
    from engine.match_engine import _shot_xg

    low = _shot_xg("midfield", attacker_rating=40, defense_rating=90, gk_rating=90)
    high = _shot_xg("box", attacker_rating=95, defense_rating=30, gk_rating=30)

    assert 0.02 <= low <= 0.85
    assert 0.02 <= high <= 0.85
    assert high > low


# --------------------------------------------------------------------------- #
# Full simulate_match() runs
# --------------------------------------------------------------------------- #
def test_possession_is_clamped_and_splits_100(sample_fixture):
    from engine.match_engine import simulate_match

    _, stats = simulate_match(sample_fixture)
    assert 30 <= stats["home_possession"] <= 70
    assert 30 <= stats["away_possession"] <= 70
    assert stats["home_possession"] + stats["away_possession"] == 100


def test_shots_on_target_never_exceeds_shots(sample_fixture):
    from engine.match_engine import simulate_match

    _, stats = simulate_match(sample_fixture)
    assert stats["home_shots_on_target"] <= stats["home_shots"]
    assert stats["away_shots_on_target"] <= stats["away_shots"]
    assert stats["home_xg"] >= 0 and stats["away_xg"] >= 0


def test_injury_event_structure(sample_fixture, monkeypatch):
    import engine.match_engine as engine

    monkeypatch.setattr(engine, "INJURY_CHANCE_PER_MIN", 1.0)
    events, _ = engine.simulate_match(sample_fixture)

    injuries = [e for e in events if e["type"] == "injury"]
    assert injuries, "expected at least one injury event with INJURY_CHANCE_PER_MIN forced to 1.0"
    for event in injuries:
        assert event["severity"] in ("minor", "moderate", "severe")
        assert event.get("player_id") is not None


def test_mentality_shifts_shot_volume(app_ctx):
    """Attacking mentality should produce more shots on average than Defensive,
    all else held equal. A statistical check over repeated trials, not an
    exact-value assertion, since the model is inherently random.
    """
    from models import db, Fixture
    from models.tactics import TacticsSetup
    from engine.match_engine import simulate_match

    fixture = Fixture.query.filter_by(played=False).first()
    home_club_id = fixture.home_club_id

    tactics = TacticsSetup.query.filter_by(club_id=home_club_id).first()
    if not tactics:
        tactics = TacticsSetup(club_id=home_club_id)
        db.session.add(tactics)

    trials = 30

    tactics.mentality = "Attacking"
    db.session.commit()
    attacking_shots = sum(simulate_match(fixture)[1]["home_shots"] for _ in range(trials))

    tactics.mentality = "Defensive"
    db.session.commit()
    defensive_shots = sum(simulate_match(fixture)[1]["home_shots"] for _ in range(trials))

    assert attacking_shots > defensive_shots
