import io
import json
import zipfile
from pathlib import Path
from sqlalchemy import asc, select
from sqlalchemy.orm import Session

from app.models import League, Player, Team, User
from app.routers.leagues import _serialize_league
from app.routers.players import _serialize_player
from app.routers.teams import _serialize_team
from app.services.auction_engine import AuctionEngine
from app.services.reports import build_auction_report


PROJECT_ROOT = Path(__file__).resolve().parent.parent.parent.parent
FRONTEND_DIST = PROJECT_ROOT / "frontend" / "dist"

EXCLUDE_DIRS = {".git", ".venv", "node_modules", "__pycache__", ".pytest_cache", "dist", "uploads", "exports"}
EXCLUDE_SUFFIXES = {".db", ".db-shm", ".db-wal", ".sqlite3", ".tsbuildinfo", ".pyc"}


def build_project_zip_bytes() -> bytes:
    """Create a clean full-stack ZIP archive ready to upload to GitHub from any device."""
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for path in sorted(PROJECT_ROOT.rglob("*")):
            if not path.is_file():
                continue
            rel = path.relative_to(PROJECT_ROOT)
            if any(part in EXCLUDE_DIRS for part in rel.parts):
                continue
            if any(rel.name.endswith(sfx) for sfx in EXCLUDE_SUFFIXES):
                continue
            zf.write(path, arcname=f"sportsmela/{rel.as_posix()}")
    return buf.getvalue()


def build_standalone_html(db: Session) -> str:
    """Bundle the compiled React+Tailwind app with live seeded state into one self-contained HTML file."""
    assets_dir = FRONTEND_DIST / "assets"
    css_files = sorted(assets_dir.glob("*.css")) if assets_dir.exists() else []
    js_files = sorted(assets_dir.glob("*.js")) if assets_dir.exists() else []
    if not css_files or not js_files:
        raise RuntimeError("Frontend production build (frontend/dist) not found.")

    css_code = css_files[0].read_text(encoding="utf-8")
    js_code = js_files[0].read_text(encoding="utf-8").replace("</script>", "<\\/script>")

    leagues = db.scalars(select(League).order_by(asc(League.id))).all()
    teams = db.scalars(select(Team).order_by(asc(Team.id))).all()
    players = db.scalars(select(Player).order_by(asc(Player.league_id), asc(Player.player_number))).all()
    users = db.scalars(select(User).order_by(asc(User.id))).all()

    team_map = {t.id: t for t in teams}
    league_map = {l.id: l for l in leagues}

    seed_payload = {
        "leagues": [_serialize_league(db, lg).model_dump(mode="json") for lg in leagues],
        "teams": [_serialize_team(db, t, league_map[t.league_id]).model_dump(mode="json") for t in teams if t.league_id in league_map],
        "players": [_serialize_player(db, p, team_map).model_dump(mode="json") for p in players],
        "users": [
            {
                "id": u.id,
                "full_name": u.full_name,
                "email": u.email,
                "role": u.role,
                "is_active": u.is_active,
                "created_at": u.created_at.isoformat(),
            }
            for u in users
        ],
        "snapshots": {str(lg.id): AuctionEngine.build_snapshot(db, lg.id) for lg in leagues},
        "reports": {str(lg.id): build_auction_report(db, lg.id) for lg in leagues},
    }
    seed_json = json.dumps(seed_payload).replace("</script>", "<\\/script>")

    shim_js = f"""
window.__SPORTSMELA_STANDALONE__ = true;
(function() {{
  var DATA = {seed_json};
  var DEMO_PW = {{
    "admin@sportsmela.in": "Admin@123",
    "organiser@sportsmela.in": "Organiser@123",
    "auctioneer@sportsmela.in": "Auctioneer@123",
    "owner@sportsmela.in": "Owner@123",
    "spectator@sportsmela.in": "Spectator@123"
  }};
  var activeUser = null;
  var wsListeners = {{}};

  function ok(obj, status) {{
    return Promise.resolve(new Response(JSON.stringify(obj), {{
      status: status || 200,
      headers: {{ "Content-Type": "application/json" }}
    }}));
  }}
  function err(msg, status) {{
    return Promise.resolve(new Response(JSON.stringify({{ detail: msg }}), {{
      status: status || 400,
      headers: {{ "Content-Type": "application/json" }}
    }}));
  }}
  function emit(lid, snap) {{
    (wsListeners[lid] || []).forEach(function(ws) {{
      if (ws.onmessage) ws.onmessage({{ data: JSON.stringify({{ type: "state", data: snap }}) }});
    }});
  }}
  function getInc(lg, b) {{
    var tiers = lg.bid_increments || [{{up_to:5000,increment:500}},{{up_to:10000,increment:1000}},{{up_to:null,increment:2000}}];
    for (var i=0;i<tiers.length;i++) {{
      if (tiers[i].up_to === null || b < tiers[i].up_to) return tiers[i].increment;
    }}
    return 2000;
  }}
  function recomputeEligibility(lid) {{
    var s = DATA.snapshots[String(lid)];
    if (!s) return;
    var lg = s.league;
    var ses = s.session;
    var base = s.current_player ? s.current_player.base_price : lg.base_price;
    ses.next_bid = ses.leading_team ? ses.current_bid + getInc(lg, ses.current_bid) : base;
    var maxCap = 0;
    s.teams.forEach(function(t) {{
      var rsv = lg.reserve_icon_purse ? Math.max(0, lg.icon_players_per_team - t.icon_count) * lg.min_icon_price : 0;
      t.icon_reserve_held = rsv;
      t.max_bid_allowed = Math.max(0, t.remaining_purse - rsv);
      if (t.max_bid_allowed > maxCap) maxCap = t.max_bid_allowed;
      t.is_leading = Boolean(ses.leading_team && ses.leading_team.id === t.id && ses.status === "live");
      t.eligible = ses.status === "live" && Boolean(s.current_player) && (!ses.leading_team || ses.leading_team.id !== t.id) && t.squad_count < t.max_squad_size && ses.next_bid <= t.max_bid_allowed;
    }});
    ses.highest_cap = maxCap;
    emit(lid, s);
  }}

  setInterval(function() {{
    Object.keys(DATA.snapshots).forEach(function(lid) {{
      var s = DATA.snapshots[lid];
      if (s.session.status === "live") {{
        s.session.countdown_remaining = Math.max(0, s.session.countdown_remaining - 1);
        emit(lid, s);
      }}
    }});
  }}, 1000);

  var OrigWS = window.WebSocket;
  window.WebSocket = function(url) {{
    if (String(url).indexOf("/ws/auction/") !== -1) {{
      var lid = String(url).split("/ws/auction/")[1];
      var fake = {{
        readyState: 1,
        send: function() {{}},
        close: function() {{
          wsListeners[lid] = (wsListeners[lid] || []).filter(function(x) {{ return x !== fake; }});
        }}
      }};
      wsListeners[lid] = wsListeners[lid] || [];
      wsListeners[lid].push(fake);
      setTimeout(function() {{
        if (fake.onopen) fake.onopen({{}});
        if (fake.onmessage && DATA.snapshots[lid]) {{
          fake.onmessage({{ data: JSON.stringify({{ type: "state", data: DATA.snapshots[lid] }}) }});
        }}
      }}, 30);
      return fake;
    }}
    return new OrigWS(url);
  }};
  window.WebSocket.OPEN = 1;

  var origFetch = window.fetch;
  window.fetch = function(input, init) {{
    var url = typeof input === "string" ? input : input.url;
    if (!url || url.indexOf("/api/") !== 0) return origFetch.apply(this, arguments);
    var method = ((init && init.method) || "GET").toUpperCase();
    var body = null;
    if (init && typeof init.body === "string") {{
      try {{ body = JSON.parse(init.body); }} catch(e) {{}}
    }}
    var path = url.split("?")[0];
    var qs = new URLSearchParams(url.split("?")[1] || "");

    if (path === "/api/health") return ok({{ status: "ok", mode: "standalone" }});
    if (path === "/api/auth/login") {{
      var u = DATA.users.find(function(x) {{ return x.email.toLowerCase() === (body.email || "").toLowerCase(); }});
      if (!u) return err("Invalid email or password.", 401);
      activeUser = u;
      return ok({{ access_token: "standalone-" + u.id, token_type: "bearer", user: u }});
    }}
    if (path === "/api/auth/me") {{
      var tok = localStorage.getItem("sportsmela_token") || "";
      var uid = Number(tok.replace("standalone-", ""));
      var me = activeUser || DATA.users.find(function(x) {{ return x.id === uid; }});
      return me ? ok(me) : err("Authentication required", 401);
    }}
    if (path === "/api/leagues" && method === "GET") return ok(DATA.leagues);
    if (path.match(/^\\/api\\/leagues\\/\\d+$/) && method === "GET") {{
      var lid = Number(path.split("/").pop());
      var lg = DATA.leagues.find(function(x) {{ return x.id === lid; }});
      return lg ? ok(lg) : err("Not found", 404);
    }}
    if (path === "/api/teams" && method === "GET") {{
      var flid = qs.get("league_id");
      return ok(flid ? DATA.teams.filter(function(t) {{ return t.league_id === Number(flid); }}) : DATA.teams);
    }}
    if (path.match(/^\\/api\\/teams\\/\\d+$/) && method === "GET") {{
      var tid = Number(path.split("/").pop());
      var tm = DATA.teams.find(function(t) {{ return t.id === tid; }});
      if (!tm) return err("Team not found", 404);
      var tlg = DATA.leagues.find(function(l) {{ return l.id === tm.league_id; }});
      var sq = DATA.players.filter(function(p) {{ return p.team_id === tid; }});
      var rb = {{}}; sq.forEach(function(p) {{ rb[p.playing_role] = (rb[p.playing_role] || 0) + 1; }});
      return ok({{ team: tm, league: tlg, squad: sq, role_breakdown: rb }});
    }}
    if (path === "/api/players" && method === "GET") {{
      var pl = DATA.players.slice();
      if (qs.get("league_id")) pl = pl.filter(function(p) {{ return p.league_id === Number(qs.get("league_id")); }});
      if (qs.get("auction_status")) pl = pl.filter(function(p) {{ return p.auction_status === qs.get("auction_status"); }});
      if (qs.get("search")) {{
        var q = qs.get("search").toLowerCase();
        pl = pl.filter(function(p) {{ return p.full_name.toLowerCase().indexOf(q) !== -1 || (p.city||"").toLowerCase().indexOf(q) !== -1; }});
      }}
      return ok(pl);
    }}
    if ((path === "/api/players" || path === "/api/players/apply") && method === "POST") {{
      var nid = DATA.players.reduce(function(m,p){{return Math.max(m,p.id);}},0) + 1;
      var np = Object.assign({{
        id: nid, player_number: DATA.players.filter(function(p){{return p.league_id===body.league_id;}}).length + 1,
        photo_url: null, registration_status: path.indexOf("apply")!==-1 ? "pending" : "approved",
        auction_status: "pool", sold_price: 0, team_id: null, team_name: null, team_short_code: null, team_color: null,
        auction_round: 1, created_at: new Date().toISOString()
      }}, body);
      DATA.players.push(np);
      return ok(np, 201);
    }}
    if (path.match(/^\\/api\\/reports\\/\\d+$/) && method === "GET") {{
      var rlid = path.split("/").pop();
      return ok(DATA.reports[rlid] || {{}});
    }}
    if (path.match(/^\\/api\\/admin\\/overview$/)) {{
      return ok({{
        total_users: DATA.users.length, active_users: DATA.users.length,
        total_leagues: DATA.leagues.length, live_leagues: DATA.leagues.filter(function(l){{return l.status==="live";}}).length,
        total_teams: DATA.teams.length, total_players: DATA.players.length,
        pending_players: DATA.players.filter(function(p){{return p.registration_status==="pending";}}).length,
        sold_players: DATA.players.filter(function(p){{return p.auction_status==="sold"||p.auction_status==="icon";}}).length,
        total_bids: 0, total_auction_volume: 0
      }});
    }}
    if (path === "/api/admin/users") return ok(DATA.users);
    if (path === "/api/admin/players/pending") return ok(DATA.players.filter(function(p){{return p.registration_status==="pending";}}));
    if (path === "/api/admin/logs") return ok([]);

    var am = path.match(/^\\/api\\/auction\\/(\\d+)\\/(.+)$/);
    if (am) {{
      var alid = am[1], act = am[2], s = DATA.snapshots[alid];
      if (!s) return err("Not found", 404);
      if (act === "state") return ok(s);
      if (act === "start") {{
        s.session.status = "live";
        s.session.countdown_remaining = s.league.countdown_seconds;
        s.logs.unshift({{ id: Date.now(), event_type: "START", message: s.league.name + " started", created_at: new Date().toISOString() }});
      }} else if (act === "pause") {{
        s.session.status = s.session.status === "live" ? "paused" : "live";
      }} else if (act === "bid") {{
        var bt = s.teams.find(function(t){{return t.id === body.team_id;}});
        if (!bt || !bt.eligible) return err("Team cannot bid right now", 400);
        s.session.current_bid = s.session.next_bid;
        s.session.leading_team = {{ id: bt.id, name: bt.name, short_code: bt.short_code, color: bt.color, paddle_number: bt.paddle_number, remaining_purse: bt.remaining_purse }};
        s.bid_ladder.unshift({{ id: Date.now(), team_id: bt.id, team_name: bt.name, team_short_code: bt.short_code, team_color: bt.color, amount: s.session.current_bid, created_at: new Date().toISOString() }});
        var rst = s.session.accelerated_mode ? 6 : 10;
        if (s.session.countdown_remaining < rst - 2) s.session.countdown_remaining = rst;
      }} else if (act === "undo") {{
        if (!s.bid_ladder.length) return err("No bids to undo", 400);
        s.bid_ladder.shift();
        var top = s.bid_ladder[0];
        if (top) {{
          var lt = s.teams.find(function(t){{return t.id === top.team_id;}});
          s.session.current_bid = top.amount;
          s.session.leading_team = lt ? {{ id: lt.id, name: lt.name, short_code: lt.short_code, color: lt.color, paddle_number: lt.paddle_number, remaining_purse: lt.remaining_purse }} : null;
        }} else {{
          s.session.current_bid = s.current_player ? s.current_player.base_price : s.league.base_price;
          s.session.leading_team = null;
        }}
      }} else if (act === "sold" && s.session.leading_team && s.current_player) {{
        var wt = s.teams.find(function(t){{return t.id === s.session.leading_team.id;}});
        wt.remaining_purse -= s.session.current_bid;
        wt.squad_count += 1;
        wt.squad.push({{ id: s.current_player.id, player_number: s.current_player.player_number, full_name: s.current_player.full_name, photo_url: s.current_player.photo_url, playing_role: s.current_player.playing_role, auction_status: "sold", sold_price: s.session.current_bid }});
        var ord = s.order_of_play.find(function(o){{return o.id === s.current_player.id;}});
        if (ord) {{ ord.auction_status = "sold"; ord.sold_price = s.session.current_bid; ord.team_short_code = wt.short_code; ord.team_color = wt.color; ord.is_current = false; }}
        s.session.sold_count += 1;
        s.session.pool_remaining = Math.max(0, s.session.pool_remaining - 1);
        s.session.total_spent += s.session.current_bid;
        var isRec = s.session.current_bid > s.session.highest_bid_amount;
        if (isRec) s.session.highest_bid_amount = s.session.current_bid;
        s.session.last_event = {{ kind: "SOLD", player_id: s.current_player.id, player_name: s.current_player.full_name, player_number: s.current_player.player_number, team_id: wt.id, team_name: wt.name, team_short_code: wt.short_code, team_color: wt.color, price: s.session.current_bid, base_multiple: Number((s.session.current_bid / (s.current_player.base_price || s.league.base_price)).toFixed(1)), is_record: isRec }};
        s.session.status = "between_players";
        s.logs.unshift({{ id: Date.now(), event_type: "SOLD", message: "SOLD " + s.current_player.full_name + " to " + wt.name + " for Rs " + s.session.current_bid.toLocaleString("en-IN"), created_at: new Date().toISOString() }});
      }} else if (act === "unsold" && s.current_player) {{
        var uord = s.order_of_play.find(function(o){{return o.id === s.current_player.id;}});
        if (uord) {{ uord.auction_status = "unsold"; uord.is_current = false; }}
        s.session.unsold_count += 1;
        s.session.pool_remaining = Math.max(0, s.session.pool_remaining - 1);
        s.session.last_event = {{ kind: "UNSOLD", player_id: s.current_player.id, player_name: s.current_player.full_name, player_number: s.current_player.player_number }};
        s.session.status = "between_players";
        s.session.leading_team = null;
      }} else if (act === "next") {{
        if (s.session.queue_index >= s.session.queue.length - 1) {{
          s.session.status = "completed";
          s.session.last_event = {{ kind: "COMPLETE" }};
        }} else {{
          s.session.queue_index += 1;
          var npid = s.session.queue[s.session.queue_index];
          var npObj = DATA.players.find(function(p){{return p.id === npid;}});
          if (npObj) {{
            s.current_player = npObj;
            s.session.current_player_id = npObj.id;
            s.session.current_bid = npObj.base_price;
            s.session.leading_team = null;
            s.bid_ladder = [];
            s.session.countdown_remaining = s.league.countdown_seconds;
            s.session.status = "live";
            s.session.last_event = null;
          }}
        }}
      }} else if (act === "settings" && body) {{
        if (typeof body.accelerated_mode === "boolean") s.session.accelerated_mode = body.accelerated_mode;
        if (typeof body.auto_next === "boolean") s.session.auto_next = body.auto_next;
      }}
      recomputeEligibility(alid);
      return ok(s);
    }}
    return ok({{}});
  }};
}})();
"""

    return f"""<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
    <title>SPORTSMELA — Tennis Ball Cricket Auction &amp; League Platform</title>
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@600;700;800&family=Inter:wght@400;500;600;700&display=swap" />
    <style>{css_code}</style>
  </head>
  <body>
    <div id="root"></div>
    <script>{shim_js}</script>
    <script type="module">{js_code}</script>
  </body>
</html>
"""
