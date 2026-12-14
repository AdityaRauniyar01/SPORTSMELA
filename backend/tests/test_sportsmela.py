import os
import tempfile
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

# Use isolated temp DB for automated test suite
_tmp_db = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
_tmp_db.close()
os.environ["DATABASE_URL"] = f"sqlite:///{Path(_tmp_db.name).as_posix()}"

from app.main import app  # noqa: E402


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c


def _login(client: TestClient, email: str, password: str) -> str:
    res = client.post("/api/auth/login", json={"email": email, "password": password})
    assert res.status_code == 200, res.text
    return res.json()["access_token"]


def test_health_and_seeded_tbccl(client: TestClient):
    res = client.get("/api/health")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"

    leagues = client.get("/api/leagues").json()
    tbccl = next((l for l in leagues if l["short_code"] == "TBCCL"), None)
    assert tbccl is not None
    assert tbccl["team_purse"] == 50000
    assert tbccl["base_price"] == 2000
    assert tbccl["icon_players_per_team"] == 2
    assert tbccl["min_icon_price"] == 10000
    assert tbccl["team_count"] == 5
    assert tbccl["player_count"] == 14


def test_rbac_blocks_spectator_from_auction_controls(client: TestClient):
    spec_token = _login(client, "spectator@sportsmela.in", "Spectator@123")
    leagues = client.get("/api/leagues").json()
    tbccl = next(l for l in leagues if l["short_code"] == "TBCCL")

    res = client.post(
        f"/api/auction/{tbccl['id']}/start",
        headers={"Authorization": f"Bearer {spec_token}"},
    )
    assert res.status_code == 403


def test_league_creation_csv_import_and_team_dashboard(client: TestClient):
    org_token = _login(client, "organiser@sportsmela.in", "Organiser@123")
    headers = {"Authorization": f"Bearer {org_token}"}

    # Create independent league with custom rules
    lg_res = client.post(
        "/api/leagues",
        json={
            "name": "Awadh Night League",
            "short_code": "ANL",
            "season": "Season 1",
            "location": "Lucknow",
            "team_purse": 60000,
            "base_price": 3000,
            "max_squad_size": 6,
            "min_squad_size": 4,
            "icon_players_per_team": 1,
            "min_icon_price": 12000,
            "reserve_icon_purse": True,
            "icon_selection_mode": "B",
        },
        headers=headers,
    )
    assert lg_res.status_code == 201, lg_res.text
    lid = lg_res.json()["id"]

    t1 = client.post(
        "/api/teams",
        json={"league_id": lid, "name": "Lucknow Lions", "short_code": "LKL", "color": "#f59e0b"},
        headers=headers,
    )
    assert t1.status_code == 201
    t2 = client.post(
        "/api/teams",
        json={"league_id": lid, "name": "Banaras Bulls", "short_code": "BNB", "color": "#3b82f6"},
        headers=headers,
    )
    assert t2.status_code == 201

    # Import players via CSV
    csv_bytes = (
        "full_name,city,playing_role,batting_style,base_price\n"
        "Raghav Singh,Lucknow,All-Rounder,Right-hand Bat,3000\n"
        "Anshul Verma,Varanasi,Batter,Left-hand Bat,3000\n"
    ).encode("utf-8")
    imp = client.post(
        f"/api/players/import/{lid}",
        files={"file": ("players.csv", csv_bytes, "text/csv")},
        headers=headers,
    )
    assert imp.status_code == 200
    assert imp.json()["imported"] == 2

    # Team dashboard reflects icon reserve properly (1 * 12000 = 12000)
    dash = client.get(f"/api/teams/{t1.json()['id']}")
    assert dash.status_code == 200
    assert dash.json()["team"]["icon_reserve_held"] == 12000
    assert dash.json()["team"]["max_bid_allowed"] == 48000


def test_auction_lifecycle_websocket_and_reports(client: TestClient):
    auc_token = _login(client, "auctioneer@sportsmela.in", "Auctioneer@123")
    headers = {"Authorization": f"Bearer {auc_token}"}

    leagues = client.get("/api/leagues").json()
    tbccl = next(l for l in leagues if l["short_code"] == "TBCCL")
    lid = tbccl["id"]

    # Reset first for deterministic run
    r_reset = client.post(f"/api/auction/{lid}/reset", headers=headers)
    assert r_reset.status_code == 200

    # WebSocket connection receives initial state
    with client.websocket_connect(f"/ws/auction/{lid}") as ws:
        init_msg = ws.receive_json()
        assert init_msg["type"] == "state"
        assert init_msg["data"]["league"]["short_code"] == "TBCCL"

        # Start auction
        r_start = client.post(f"/api/auction/{lid}/start", headers=headers)
        assert r_start.status_code == 200
        snap = r_start.json()
        assert snap["session"]["status"] == "live"
        assert snap["current_player"]["full_name"] == "Vaibhav"

        ws_start = ws.receive_json()
        assert ws_start["type"] == "start"

    team1 = snap["teams"][0]
    team2 = snap["teams"][1]

    # Icon reserve is 2 * 10000 = 20000, so max bid allowed is 30000
    assert team1["icon_reserve_held"] == 20000
    assert team1["max_bid_allowed"] == 30000

    # Place first bid -> base price 2000
    b1 = client.post(f"/api/auction/{lid}/bid", json={"team_id": team1["id"]}, headers=headers)
    assert b1.status_code == 200
    assert b1.json()["session"]["current_bid"] == 2000
    assert b1.json()["session"]["next_bid"] == 2500

    # Same team cannot outbid itself
    b_dup = client.post(f"/api/auction/{lid}/bid", json={"team_id": team1["id"]}, headers=headers)
    assert b_dup.status_code == 400

    # Second team bids -> 2500
    b2 = client.post(f"/api/auction/{lid}/bid", json={"team_id": team2["id"]}, headers=headers)
    assert b2.status_code == 200
    assert b2.json()["session"]["current_bid"] == 2500
    assert b2.json()["session"]["leading_team"]["id"] == team2["id"]

    # Undo -> reverts to 2000 and team1 leading
    u1 = client.post(f"/api/auction/{lid}/undo", headers=headers)
    assert u1.status_code == 200
    assert u1.json()["session"]["current_bid"] == 2000
    assert u1.json()["session"]["leading_team"]["id"] == team1["id"]

    # Mark SOLD -> team1 purse becomes 48000
    s1 = client.post(f"/api/auction/{lid}/sold", headers=headers)
    assert s1.status_code == 200
    sold_snap = s1.json()
    updated_t1 = next(t for t in sold_snap["teams"] if t["id"] == team1["id"])
    assert updated_t1["remaining_purse"] == 48000
    assert updated_t1["squad_count"] == 1

    # Advance to next player and mark UNSOLD
    n1 = client.post(f"/api/auction/{lid}/next", headers=headers)
    assert n1.status_code == 200
    assert n1.json()["current_player"]["full_name"] == "Satyam"

    un1 = client.post(f"/api/auction/{lid}/unsold", headers=headers)
    assert un1.status_code == 200
    assert un1.json()["session"]["unsold_count"] == 1

    # Previous player safe: cannot go back to Vaibhav (already SOLD)
    n2 = client.post(f"/api/auction/{lid}/next", headers=headers)
    assert n2.status_code == 200
    prev_ok = client.post(f"/api/auction/{lid}/previous", headers=headers)
    assert prev_ok.status_code == 200
    assert prev_ok.json()["current_player"]["full_name"] == "Satyam"
    prev_blocked = client.post(f"/api/auction/{lid}/previous", headers=headers)
    assert prev_blocked.status_code == 400

    # Reports CSV & PDF work
    r_json = client.get(f"/api/reports/{lid}")
    assert r_json.status_code == 200
    assert r_json.json()["summary"]["sold_count"] == 1

    r_csv = client.get(f"/api/reports/{lid}/csv")
    assert r_csv.status_code == 200
    assert b"Vaibhav" in r_csv.content

    r_pdf = client.get(f"/api/reports/{lid}/pdf")
    assert r_pdf.status_code == 200
    assert r_pdf.content.startswith(b"%PDF")

    # Reset back cleanly
    client.post(f"/api/auction/{lid}/reset", headers=headers)


def test_player_career_registration_and_resume_pdf(client: TestClient):
    leagues = client.get("/api/leagues").json()
    tbccl = next(l for l in leagues if l["short_code"] == "TBCCL")
    lid = tbccl["id"]

    # Public player self-registration with full career credentials
    apply_res = client.post(
        "/api/players/apply",
        json={
            "league_id": lid,
            "full_name": "Karanveer Singh",
            "age": 24,
            "city": "Varanasi",
            "playing_role": "All-Rounder",
            "specialties": ["Batsman", "Bowler", "Fielder", "All-Rounder"],
            "batting_style": "Right-hand Bat",
            "bowling_style": "Right-arm Fast",
            "experience": "6 Seasons",
            "matches_played": 88,
            "total_runs": 2140,
            "total_wickets": 79,
            "fielding_dismissals": 36,
            "highest_score": "96*",
            "best_bowling": "5/11",
            "major_tournaments_won": "UP Turf Cup 2025, Varanasi Floodlight League",
            "career_achievements": "2x Player of the Tournament",
            "career_bio": "Explosive finisher and death-overs fast bowler.",
        },
    )
    assert apply_res.status_code == 201, apply_res.text
    created = apply_res.json()
    assert created["registration_status"] == "pending"
    assert created["matches_played"] == 88
    assert created["total_runs"] == 2140
    assert created["total_wickets"] == 79
    assert "Fielder" in created["specialties"]

    # Organiser approves pending player
    org_token = _login(client, "organiser@sportsmela.in", "Organiser@123")
    app_res = client.post(
        f"/api/players/{created['id']}/approve",
        headers={"Authorization": f"Bearer {org_token}"},
    )
    assert app_res.status_code == 200
    assert app_res.json()["registration_status"] == "approved"

    # Career Resume PDF generates cleanly
    pdf_res = client.get(f"/api/players/{created['id']}/resume.pdf")
    assert pdf_res.status_code == 200
    assert pdf_res.content.startswith(b"%PDF")


def test_admin_panel_user_governance_and_moderation(client: TestClient):
    admin_token = _login(client, "admin@sportsmela.in", "Admin@123")
    headers = {"Authorization": f"Bearer {admin_token}"}

    # Overview KPIs
    ov = client.get("/api/admin/overview", headers=headers)
    assert ov.status_code == 200
    assert ov.json()["total_leagues"] >= 3

    # Create a new user as Super Admin
    cu = client.post(
        "/api/admin/users",
        json={
            "full_name": "Test Auctioneer",
            "email": "testauc@sportsmela.in",
            "password": "Password@123",
            "role": "auctioneer",
        },
        headers=headers,
    )
    assert cu.status_code == 201, cu.text
    uid = cu.json()["id"]

    # Suspend & change role
    pu = client.patch(
        f"/api/admin/users/{uid}",
        json={"role": "team_owner", "is_active": False},
        headers=headers,
    )
    assert pu.status_code == 200
    assert pu.json()["role"] == "team_owner"
    assert pu.json()["is_active"] is False

    # Delete user cleanly
    du = client.delete(f"/api/admin/users/{uid}", headers=headers)
    assert du.status_code == 204

    # Cross-league logs accessible
    logs = client.get("/api/admin/logs", headers=headers)
    assert logs.status_code == 200
    assert isinstance(logs.json(), list)

    # Export ZIP & standalone HTML endpoints
    zip_res = client.get("/api/export/project.zip")
    assert zip_res.status_code == 200
    assert zip_res.content.startswith(b"PK")

    html_res = client.get("/api/export/standalone.html")
    assert html_res.status_code == 200
    assert b"__SPORTSMELA_STANDALONE__" in html_res.content
    assert b"TBCCL" in html_res.content

