"""API test suite for Football Manager Sim.

These run against a fresh, seeded in-process app (no server needed). They
cover the read endpoints, the write/simulate flow, and error handling —
the same things CI checks on every push.
"""

import os
import tempfile

import pytest


@pytest.fixture(scope="module")
def client():
    # Use a throwaway SQLite file so tests never touch a real save.
    db_fd, db_path = tempfile.mkstemp(suffix=".db")
    os.environ["DATABASE_URL"] = f"sqlite:///{db_path}"
    os.environ["LAUNCHED_FROM_PORTAL"] = "1"

    from app import create_app
    app = create_app()
    app.config["TESTING"] = True

    with app.test_client() as c:
        yield c

    os.close(db_fd)
    os.unlink(db_path)


# --------------------------------------------------------------------------- #
# Meta
# --------------------------------------------------------------------------- #
def test_health(client):
    res = client.get("/api/v1/health")
    assert res.status_code == 200
    body = res.get_json()
    assert body["success"] is True
    assert body["data"]["status"] == "ok"


# --------------------------------------------------------------------------- #
# Clubs
# --------------------------------------------------------------------------- #
def test_list_clubs(client):
    res = client.get("/api/v1/clubs")
    assert res.status_code == 200
    clubs = res.get_json()["data"]
    assert len(clubs) > 0
    assert {"id", "name", "league"} <= clubs[0].keys()


def test_list_clubs_filtered(client):
    res = client.get("/api/v1/clubs?league=Premier League")
    assert res.status_code == 200
    clubs = res.get_json()["data"]
    assert len(clubs) == 20
    assert all(c["league"] == "Premier League" for c in clubs)


def test_get_club(client):
    res = client.get("/api/v1/clubs/1")
    assert res.status_code == 200
    assert res.get_json()["data"]["id"] == 1


def test_get_club_not_found(client):
    res = client.get("/api/v1/clubs/999999")
    assert res.status_code == 404
    assert res.get_json()["success"] is False


def test_get_squad(client):
    res = client.get("/api/v1/clubs/1/squad")
    assert res.status_code == 200
    data = res.get_json()["data"]
    assert data["squad_size"] > 0
    player = data["players"][0]
    # Attributes must be populated (regression guard for the None-stats bug).
    assert player["attributes"]["pace"] is not None


# --------------------------------------------------------------------------- #
# Players
# --------------------------------------------------------------------------- #
def test_player_search_by_position(client):
    res = client.get("/api/v1/players/search?position=ST")
    assert res.status_code == 200
    players = res.get_json()["data"]
    assert len(players) > 0
    assert all(p["position"] == "ST" for p in players)


def test_get_player_not_found(client):
    res = client.get("/api/v1/players/999999")
    assert res.status_code == 404


# --------------------------------------------------------------------------- #
# Standings & fixtures
# --------------------------------------------------------------------------- #
def test_standings(client):
    res = client.get("/api/v1/standings?league=Premier League")
    assert res.status_code == 200
    data = res.get_json()["data"]
    assert len(data["table"]) == 20
    assert data["table"][0]["position"] == 1


def test_list_fixtures(client):
    res = client.get("/api/v1/fixtures?played=false")
    assert res.status_code == 200
    fixtures = res.get_json()["data"]
    assert len(fixtures) > 0
    assert all(f["played"] is False for f in fixtures)


# --------------------------------------------------------------------------- #
# Write: simulate a fixture
# --------------------------------------------------------------------------- #
def test_simulate_fixture_flow(client):
    # Grab an unplayed fixture.
    fixtures = client.get("/api/v1/fixtures?played=false").get_json()["data"]
    fixture_id = fixtures[0]["id"]

    # Simulate it.
    res = client.post(f"/api/v1/fixtures/{fixture_id}/simulate")
    assert res.status_code == 201
    data = res.get_json()["data"]
    assert data["fixture"]["played"] is True
    assert data["fixture"]["home"]["score"] is not None

    # Realism stats: possession splits 100, everything else is non-negative.
    stats = data["stats"]
    assert stats["home_possession"] + stats["away_possession"] == 100
    assert 0 <= stats["home_possession"] <= 100
    assert stats["home_shots"] >= 0 and stats["away_shots"] >= 0
    assert stats["home_shots_on_target"] <= stats["home_shots"]
    assert stats["away_shots_on_target"] <= stats["away_shots"]
    assert stats["home_xg"] >= 0 and stats["away_xg"] >= 0

    # The persisted fixture round-trips the same stats on a later GET.
    res_get = client.get(f"/api/v1/fixtures/{fixture_id}")
    assert res_get.get_json()["data"]["stats"]["possession"]["home"] == stats["home_possession"]

    # Simulating again must be rejected.
    res2 = client.post(f"/api/v1/fixtures/{fixture_id}/simulate")
    assert res2.status_code == 409


def test_simulate_missing_fixture(client):
    res = client.post("/api/v1/fixtures/999999/simulate")
    assert res.status_code == 404
