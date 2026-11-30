"""Coverage for the Phase 2 API expansion: session, tactics, the full match
lifecycle (start/live/finish backed by Match/MatchEvent instead of the old
per-process dict), transfers, and inbox.
"""
import os
import tempfile

import pytest


@pytest.fixture(scope="module")
def app():
    db_fd, db_path = tempfile.mkstemp(suffix=".db")
    os.environ["DATABASE_URL"] = f"sqlite:///{db_path}"
    os.environ["LAUNCHED_FROM_PORTAL"] = "1"

    from app import create_app
    flask_app = create_app()
    flask_app.config["TESTING"] = True

    yield flask_app

    os.close(db_fd)
    os.unlink(db_path)


@pytest.fixture(scope="module")
def client(app):
    with app.test_client() as c:
        yield c


def _select_club(client, club_id):
    res = client.post("/api/v1/session/select-club", json={"club_id": club_id})
    assert res.status_code == 200
    return res.get_json()["data"]


# --------------------------------------------------------------------------- #
# Session
# --------------------------------------------------------------------------- #
def test_session_flow(client):
    res = client.get("/api/v1/session")
    assert res.get_json()["data"]["club_id"] is None

    selected = _select_club(client, 1)
    assert selected["club"]["id"] == 1

    res = client.get("/api/v1/session")
    assert res.get_json()["data"]["club_id"] == 1

    res = client.post("/api/v1/session/switch-club")
    assert res.status_code == 200
    res = client.get("/api/v1/session")
    assert res.get_json()["data"]["club_id"] is None

    # Re-select for the rest of the tests in this module.
    _select_club(client, 1)


def test_select_club_not_found(client):
    res = client.post("/api/v1/session/select-club", json={"club_id": 999999})
    assert res.status_code == 404
    _select_club(client, 1)  # restore selection for later tests


# --------------------------------------------------------------------------- #
# Tactics
# --------------------------------------------------------------------------- #
def test_tactics_round_trip(client):
    _select_club(client, 1)
    squad = client.get("/api/v1/clubs/1/squad").get_json()["data"]["players"]
    xi_ids = [p["id"] for p in squad[:11]]

    res = client.put("/api/v1/clubs/1/tactics", json={
        "formation": "4-4-2", "mentality": "Attacking", "pressing": "80",
        "starting_xi_ids": xi_ids,
    })
    assert res.status_code == 200
    data = res.get_json()["data"]
    assert data["formation"] == "4-4-2"
    assert data["mentality"] == "Attacking"
    assert set(data["starting_xi_ids"]) == set(xi_ids)
    assert len(data["starting_xi"]) == 11

    res_get = client.get("/api/v1/clubs/1/tactics")
    assert res_get.get_json()["data"]["formation"] == "4-4-2"


def test_tactics_defaults_when_unsaved(client):
    res = client.get("/api/v1/clubs/2/tactics")
    data = res.get_json()["data"]
    assert data["formation"] == "4-3-3"
    assert data["starting_xi_ids"] == []


def test_tactics_rejects_invalid_starting_xi(client):
    res = client.put("/api/v1/clubs/1/tactics", json={"starting_xi_ids": "not-a-list"})
    assert res.status_code == 400


# --------------------------------------------------------------------------- #
# Full match lifecycle
# --------------------------------------------------------------------------- #
def _find_fixture_for_club(client, club_id):
    fixtures = client.get(f"/api/v1/fixtures?club_id={club_id}&played=false").get_json()["data"]
    return fixtures[0]["id"]


def test_lineup_save_and_get(client):
    _select_club(client, 1)
    fixture_id = _find_fixture_for_club(client, 1)

    res = client.get(f"/api/v1/fixtures/{fixture_id}/lineup")
    assert res.status_code == 200
    players_by_position = res.get_json()["data"]["players_by_position"]
    assert "GK" in players_by_position and "DEF" in players_by_position

    squad = client.get("/api/v1/clubs/1/squad").get_json()["data"]["players"]
    xi_ids = [p["id"] for p in squad[:11]]
    res = client.post(f"/api/v1/fixtures/{fixture_id}/lineup", json={
        "starting_xi_ids": xi_ids, "formation": "4-2-3-1",
    })
    assert res.status_code == 200

    res_get = client.get(f"/api/v1/fixtures/{fixture_id}/lineup")
    assert set(res_get.get_json()["data"]["starting_xi_ids"]) == set(xi_ids)


def test_lineup_rejects_club_not_in_fixture(client):
    _select_club(client, 1)
    # Find a fixture that does NOT involve club 1.
    all_unplayed = client.get("/api/v1/fixtures?played=false").get_json()["data"]
    other_fixture = next(f for f in all_unplayed if f["home"]["club_id"] != 1 and f["away"]["club_id"] != 1)
    res = client.get(f"/api/v1/fixtures/{other_fixture['id']}/lineup")
    assert res.status_code == 403


def test_match_start_is_idempotent_and_live_persists_events(client):
    _select_club(client, 1)
    fixture_id = _find_fixture_for_club(client, 1)

    res = client.post(f"/api/v1/fixtures/{fixture_id}/start")
    assert res.status_code == 201
    match_id = res.get_json()["data"]["match_id"]

    # Starting again before finishing must reuse the same match, not re-simulate.
    res2 = client.post(f"/api/v1/fixtures/{fixture_id}/start")
    assert res2.status_code == 200
    assert res2.get_json()["data"]["match_id"] == match_id

    res_live = client.get(f"/api/v1/fixtures/{fixture_id}/live")
    assert res_live.status_code == 200
    live_data = res_live.get_json()["data"]
    assert live_data["finished"] is False
    assert len(live_data["events"]) > 0
    # Enriched Phase 1 schema fields should have survived the round trip
    # through the DB (persisted in MatchEvent.extra, reconstructed by the serializer).
    scoring_or_chance = [e for e in live_data["events"] if e["type"] in ("goal", "chance")]
    assert scoring_or_chance, "expected at least one goal/chance event"
    assert "zone" in scoring_or_chance[0]
    assert "possession_sequence_id" in scoring_or_chance[0]

    res_finish = client.post(f"/api/v1/fixtures/{fixture_id}/finish")
    assert res_finish.status_code == 200
    fixture_data = res_finish.get_json()["data"]["fixture"]
    assert fixture_data["played"] is True
    home_goals = sum(1 for e in live_data["events"] if e["type"] == "goal" and e["team"] == "home")
    assert fixture_data["home"]["score"] == home_goals

    res_live_after = client.get(f"/api/v1/fixtures/{fixture_id}/live")
    assert res_live_after.get_json()["data"]["finished"] is True

    # Finishing again must be rejected — it's already played.
    res_finish2 = client.post(f"/api/v1/fixtures/{fixture_id}/finish")
    assert res_finish2.status_code == 409


def test_substitution_records_event(client):
    _select_club(client, 1)
    fixture_id = _find_fixture_for_club(client, 1)
    client.post(f"/api/v1/fixtures/{fixture_id}/start")

    squad = client.get("/api/v1/clubs/1/squad").get_json()["data"]["players"]
    res = client.post(f"/api/v1/fixtures/{fixture_id}/substitution", json={
        "player_off_id": squad[0]["id"], "player_on_id": squad[-1]["id"], "minute": 70,
    })
    assert res.status_code == 200

    events = client.get(f"/api/v1/fixtures/{fixture_id}/live").get_json()["data"]["events"]
    manual_subs = [e for e in events if e["type"] == "substitution" and e.get("manual")]
    assert manual_subs


# --------------------------------------------------------------------------- #
# Transfers
# --------------------------------------------------------------------------- #
def test_transfer_search_excludes_own_squad_and_includes_market_value(client):
    _select_club(client, 1)
    res = client.get("/api/v1/transfers/search?position=ST")
    assert res.status_code == 200
    players = res.get_json()["data"]
    assert players
    assert all(p["position"] == "ST" for p in players)
    assert all(p["club_id"] != 1 for p in players)
    assert all("market_value" in p for p in players)


def test_transfer_bid_reject_and_accept(client, app):
    from models import db, Club

    _select_club(client, 1)
    players = client.get("/api/v1/transfers/search").get_json()["data"]
    target = players[0]

    # A tiny offer should be rejected outright.
    res = client.post("/api/v1/transfers/bid", json={"player_id": target["id"], "amount": 1})
    assert res.get_json()["data"]["result"] == "rejected"

    # Give the club a huge budget so a full-price bid is accepted.
    with app.app_context():
        club = Club.query.get(1)
        club.transfer_budget = target["market_value"] * 2
        db.session.commit()

    res = client.post("/api/v1/transfers/bid", json={
        "player_id": target["id"], "amount": target["market_value"],
    })
    assert res.get_json()["data"]["result"] == "accepted"


# --------------------------------------------------------------------------- #
# Inbox
# --------------------------------------------------------------------------- #
def test_inbox_list_and_mark_read(client, app):
    from models import db, InboxMessage

    _select_club(client, 1)
    with app.app_context():
        msg = InboxMessage(club_id=1, subject="Test", message="Hello manager.", is_read=False)
        db.session.add(msg)
        db.session.commit()
        msg_id = msg.id

    res = client.get("/api/v1/inbox")
    assert res.status_code == 200
    messages = res.get_json()["data"]
    assert any(m["id"] == msg_id and not m["is_read"] for m in messages)

    res_read = client.post(f"/api/v1/inbox/{msg_id}/read")
    assert res_read.status_code == 200

    messages_after = client.get("/api/v1/inbox").get_json()["data"]
    assert next(m for m in messages_after if m["id"] == msg_id)["is_read"] is True


def test_inbox_read_not_found(client):
    _select_club(client, 1)
    res = client.post("/api/v1/inbox/999999/read")
    assert res.status_code == 404
