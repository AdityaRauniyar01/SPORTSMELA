import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import { getDownloadURL, ref, uploadBytes } from "firebase/storage";
import { auth, firebaseStorage, firestoreDb } from "../firebase";
import type { League, Player, Team, User } from "../types";
import {
  assignIconFs,
  calcIconReserve,
  calcMaxBidAllowed,
  getAuctionSnapshotFs,
  markSoldFs,
  markUnsoldFs,
  nextPlayerFs,
  pauseOrResumeFs,
  placeBidFs,
  previousPlayerSafeFs,
  reauctionUnsoldFs,
  resetAuctionFs,
  skipPlayerFs,
  startAuctionFs,
  undoBidFs,
} from "./firebaseAuctionEngine";
import { seedFirestoreIfEmpty } from "./firebaseSeedData";

async function nextId(kind: "league" | "team" | "player" | "log"): Promise<number> {
  const colName =
    kind === "league"
      ? "leagues"
      : kind === "team"
      ? "teams"
      : kind === "player"
      ? "players"
      : "auction_logs";
  const snap = await getDocs(collection(firestoreDb, colName));
  let maxId = 0;
  snap.docs.forEach((d) => {
    const n = Number(d.data().id || d.id || 0);
    if (!Number.isNaN(n) && n > maxId) maxId = n;
  });
  return maxId + 1;
}

async function uploadImageOrDataUrl(storagePath: string, file: File): Promise<string> {
  try {
    const storageRef = ref(firebaseStorage, storagePath);
    await uploadBytes(storageRef, file);
    return await getDownloadURL(storageRef);
  } catch {
    // Fallback to compressed inline data URL if Storage bucket is not initialized yet
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement("canvas");
          canvas.width = 400;
          canvas.height = 500;
          const ctx = canvas.getContext("2d");
          if (!ctx) return resolve(String(reader.result));
          const scale = Math.max(400 / img.width, 500 / img.height);
          const w = img.width * scale;
          const h = img.height * scale;
          ctx.drawImage(img, (400 - w) / 2, (500 - h) / 3, w, h);
          resolve(canvas.toDataURL("image/jpeg", 0.82));
        };
        img.onerror = () => resolve(String(reader.result));
        img.src = String(reader.result);
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }
}

function enrichLeague(lg: League, teams: Team[], players: Player[]): League {
  const lTeams = teams.filter((t) => t.league_id === lg.id);
  const lPlayers = players.filter((p) => p.league_id === lg.id);
  const soldCount = lPlayers.filter((p) => p.auction_status === "sold" || p.auction_status === "icon").length;
  return {
    ...lg,
    team_count: lTeams.length,
    player_count: lPlayers.length,
    sold_count: soldCount,
  };
}

function enrichTeam(t: Team, league: League | undefined, players: Player[]): Team {
  const squad = players.filter(
    (p) => p.team_id === t.id && (p.auction_status === "sold" || p.auction_status === "icon")
  );
  const rsv = league ? calcIconReserve(league, t) : 0;
  const mxb = league ? calcMaxBidAllowed(league, t) : t.remaining_purse;
  return {
    ...t,
    squad_count: squad.length,
    total_spent: t.initial_purse - t.remaining_purse,
    icon_reserve_held: rsv,
    max_bid_allowed: mxb,
  };
}

function enrichPlayer(p: Player, teamMap: Map<number, Team>): Player {
  const tm = p.team_id ? teamMap.get(p.team_id) : undefined;
  return {
    ...p,
    specialties: p.specialties?.length ? p.specialties : [p.playing_role],
    team_name: tm?.name || null,
    team_short_code: tm?.short_code || null,
    team_color: tm?.color || null,
  };
}

export async function firebaseApiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const method = (options.method || "GET").toUpperCase();
  const [rawRoute, queryStr] = path.split("?");
  const qs = new URLSearchParams(queryStr || "");
  let body: Record<string, unknown> = {};
  if (typeof options.body === "string" && options.body.trim()) {
    body = JSON.parse(options.body);
  }
  const uid = auth.currentUser?.uid || null;

  // LEAGUES
  if (rawRoute === "/leagues" && method === "GET") {
    const [lgSnap, tmSnap, plSnap] = await Promise.all([
      getDocs(collection(firestoreDb, "leagues")),
      getDocs(collection(firestoreDb, "teams")),
      getDocs(collection(firestoreDb, "players")),
    ]);
    const teams = tmSnap.docs.map((d) => d.data() as Team);
    const players = plSnap.docs.map((d) => d.data() as Player);
    let leagues = lgSnap.docs.map((d) => enrichLeague(d.data() as League, teams, players));
    const st = qs.get("status_filter");
    if (st) leagues = leagues.filter((l) => l.status === st);
    return leagues.sort((a, b) => b.id - a.id) as T;
  }

  if (rawRoute.match(/^\/leagues\/\d+$/) && method === "GET") {
    const lid = Number(rawRoute.split("/")[2]);
    const [lgDoc, tmSnap, plSnap] = await Promise.all([
      getDoc(doc(firestoreDb, "leagues", String(lid))),
      getDocs(query(collection(firestoreDb, "teams"), where("league_id", "==", lid))),
      getDocs(query(collection(firestoreDb, "players"), where("league_id", "==", lid))),
    ]);
    if (!lgDoc.exists()) throw new Error("League not found.");
    return enrichLeague(
      lgDoc.data() as League,
      tmSnap.docs.map((d) => d.data() as Team),
      plSnap.docs.map((d) => d.data() as Player)
    ) as T;
  }

  if (rawRoute === "/leagues" && method === "POST") {
    if (!uid) throw new Error("Sign in required to create a league.");
    const id = await nextId("league");
    const now = new Date().toISOString();
    const lg: League = {
      id,
      name: String(body.name || "").trim(),
      short_code: String(body.short_code || "").trim().toUpperCase(),
      season: String(body.season || "Season 1"),
      logo_url: null,
      location: String(body.location || ""),
      description: String(body.description || ""),
      status: (body.status as League["status"]) || "upcoming",
      num_teams: Number(body.num_teams || 5),
      num_players: Number(body.num_players || 15),
      auction_date: String(body.auction_date || "2026-12-20"),
      auction_time: String(body.auction_time || "19:00"),
      team_purse: Number(body.team_purse || 50000),
      base_price: Number(body.base_price || 2000),
      max_squad_size: Number(body.max_squad_size || 5),
      min_squad_size: Number(body.min_squad_size || 4),
      icon_players_per_team: Number(body.icon_players_per_team ?? 2),
      min_icon_price: Number(body.min_icon_price ?? 10000),
      reserve_icon_purse: body.reserve_icon_purse !== false,
      icon_selection_mode: (body.icon_selection_mode as "A" | "B") || "A",
      bid_increments: (body.bid_increments as League["bid_increments"]) || [
        { up_to: 5000, increment: 500 },
        { up_to: 10000, increment: 1000 },
        { up_to: null, increment: 2000 },
      ],
      countdown_seconds: Number(body.countdown_seconds || 20),
      accelerated_countdown_seconds: Number(body.accelerated_countdown_seconds || 10),
      auction_format: String(body.auction_format || "Open Ascending Bid"),
      team_count: 0,
      player_count: 0,
      sold_count: 0,
      created_at: now,
    } as League;
    const { organiser_id: _o, auctioneer_id: _a, ...fsLeague } = lg as League & {
      organiser_id?: unknown;
      auctioneer_id?: unknown;
    };
    void _o;
    void _a;
    await setDoc(doc(firestoreDb, "leagues", String(id)), {
      ...fsLeague,
      organiser_uid: uid,
      auctioneer_uid: null,
    });
    await setDoc(doc(firestoreDb, "auction_sessions", String(id)), {
      league_id: id,
      status: "not_started",
      current_round: 1,
      queue: [],
      queue_index: 0,
      current_player_id: null,
      current_bid: lg.base_price,
      leading_team_id: null,
      countdown_remaining: lg.countdown_seconds,
      accelerated_mode: false,
      auto_next: true,
      highest_bid_amount: 0,
      highest_bid_player_id: null,
      last_event: null,
      updated_at: now,
    });
    return lg as T;
  }

  if (rawRoute.match(/^\/leagues\/\d+\/logo$/) && method === "POST") {
    const lid = Number(rawRoute.split("/")[2]);
    const fd = options.body as FormData;
    const file = fd.get("file") as File;
    const url = await uploadImageOrDataUrl(`leagues/${lid}_${Date.now()}_${file.name}`, file);
    await updateDoc(doc(firestoreDb, "leagues", String(lid)), { logo_url: url });
    return firebaseApiFetch<T>(`/leagues/${lid}`);
  }

  if (rawRoute.match(/^\/leagues\/\d+$/) && method === "DELETE") {
    const lid = Number(rawRoute.split("/")[2]);
    await deleteDoc(doc(firestoreDb, "leagues", String(lid)));
    return undefined as T;
  }

  // TEAMS
  if (rawRoute === "/teams" && method === "GET") {
    const [lgSnap, tmSnap, plSnap] = await Promise.all([
      getDocs(collection(firestoreDb, "leagues")),
      getDocs(collection(firestoreDb, "teams")),
      getDocs(collection(firestoreDb, "players")),
    ]);
    const lgMap = new Map(lgSnap.docs.map((d) => [Number(d.data().id), d.data() as League]));
    const players = plSnap.docs.map((d) => d.data() as Player);
    let teams = tmSnap.docs.map((d) => {
      const t = d.data() as Team;
      return enrichTeam(t, lgMap.get(t.league_id), players);
    });
    const flid = qs.get("league_id");
    if (flid) teams = teams.filter((t) => t.league_id === Number(flid));
    return teams.sort((a, b) => a.league_id - b.league_id || a.paddle_number - b.paddle_number) as T;
  }

  if (rawRoute.match(/^\/teams\/\d+$/) && method === "GET") {
    const tid = Number(rawRoute.split("/")[2]);
    const tmDoc = await getDoc(doc(firestoreDb, "teams", String(tid)));
    if (!tmDoc.exists()) throw new Error("Team not found.");
    const team = tmDoc.data() as Team;
    const [lgDoc, plSnap] = await Promise.all([
      getDoc(doc(firestoreDb, "leagues", String(team.league_id))),
      getDocs(query(collection(firestoreDb, "players"), where("team_id", "==", tid))),
    ]);
    const league = lgDoc.data() as League;
    const squad = plSnap.docs
      .map((d) => d.data() as Player)
      .filter((p) => p.auction_status === "sold" || p.auction_status === "icon")
      .sort((a, b) => a.player_number - b.player_number);
    const role_breakdown: Record<string, number> = {};
    squad.forEach((p) => {
      role_breakdown[p.playing_role] = (role_breakdown[p.playing_role] || 0) + 1;
    });
    return {
      team: enrichTeam(team, league, squad),
      league,
      squad,
      role_breakdown,
    } as T;
  }

  if (rawRoute === "/teams" && method === "POST") {
    const lid = Number(body.league_id);
    const lgDoc = await getDoc(doc(firestoreDb, "leagues", String(lid)));
    if (!lgDoc.exists()) throw new Error("League not found.");
    const lg = lgDoc.data() as League;
    const existing = await getDocs(query(collection(firestoreDb, "teams"), where("league_id", "==", lid)));
    const id = await nextId("team");
    const purse = Number(body.initial_purse || lg.team_purse);
    const team: Team = {
      id,
      league_id: lid,
      name: String(body.name || "").trim(),
      short_code: String(body.short_code || "").trim().toUpperCase(),
      color: String(body.color || "#f2b84b"),
      logo_url: null,
      owner_name: String(body.owner_name || ""),
      paddle_number: Number(body.paddle_number || existing.size + 1),
      initial_purse: purse,
      remaining_purse: purse,
      max_squad_size: Number(body.max_squad_size || lg.max_squad_size),
      icon_count: 0,
      squad_count: 0,
      total_spent: 0,
      icon_reserve_held: calcIconReserve(lg, { icon_count: 0 } as Team),
      max_bid_allowed: purse,
      created_at: new Date().toISOString(),
    } as Team;
    await setDoc(doc(firestoreDb, "teams", String(id)), { ...team, owner_uid: null });
    return team as T;
  }

  if (rawRoute.match(/^\/teams\/\d+$/) && method === "DELETE") {
    const tid = Number(rawRoute.split("/")[2]);
    await deleteDoc(doc(firestoreDb, "teams", String(tid)));
    return undefined as T;
  }

  // PLAYERS
  if (rawRoute === "/players" && method === "GET") {
    const [plSnap, tmSnap] = await Promise.all([
      getDocs(collection(firestoreDb, "players")),
      getDocs(collection(firestoreDb, "teams")),
    ]);
    const tmMap = new Map(tmSnap.docs.map((d) => [Number(d.data().id), d.data() as Team]));
    let players = plSnap.docs.map((d) => enrichPlayer(d.data() as Player, tmMap));
    if (qs.get("league_id")) players = players.filter((p) => p.league_id === Number(qs.get("league_id")));
    if (qs.get("auction_status")) players = players.filter((p) => p.auction_status === qs.get("auction_status"));
    if (qs.get("registration_status")) {
      players = players.filter((p) => p.registration_status === qs.get("registration_status"));
    }
    if (qs.get("search")) {
      const q = qs.get("search")!.toLowerCase();
      players = players.filter(
        (p) =>
          p.full_name.toLowerCase().includes(q) ||
          p.city.toLowerCase().includes(q) ||
          p.playing_role.toLowerCase().includes(q) ||
          (p.major_tournaments_won || "").toLowerCase().includes(q)
      );
    }
    return players.sort((a, b) => a.league_id - b.league_id || a.player_number - b.player_number) as T;
  }

  if ((rawRoute === "/players" || rawRoute === "/players/apply") && method === "POST") {
    if (!uid) throw new Error("Please sign in first to submit a player registration.");
    const lid = Number(body.league_id);
    const lgDoc = await getDoc(doc(firestoreDb, "leagues", String(lid)));
    if (!lgDoc.exists()) throw new Error("League not found.");
    const lg = lgDoc.data() as League;
    const existing = await getDocs(query(collection(firestoreDb, "players"), where("league_id", "==", lid)));
    const id = await nextId("player");
    const regStatus = rawRoute.endsWith("/apply") ? "pending" : String(body.registration_status || "approved");
    const specs = Array.isArray(body.specialties) && body.specialties.length ? body.specialties.map(String) : [String(body.playing_role || "All-Rounder")];
    const player: Player = {
      id,
      league_id: lid,
      player_number: Number(body.player_number || existing.size + 1),
      full_name: String(body.full_name || "").trim(),
      photo_url: null,
      age: body.age ? Number(body.age) : null,
      city: String(body.city || ""),
      batting_style: String(body.batting_style || "Right-hand Bat"),
      bowling_style: String(body.bowling_style || "Right-arm Medium"),
      playing_role: String(body.playing_role || specs[0]),
      specialties: specs,
      previous_teams: String(body.previous_teams || ""),
      experience: String(body.experience || "3 Seasons"),
      category: String(body.category || specs[0]),
      base_price: Number(body.base_price || lg.base_price),
      registration_status: regStatus,
      matches_played: Number(body.matches_played || 0),
      total_runs: Number(body.total_runs || 0),
      total_wickets: Number(body.total_wickets || 0),
      fielding_dismissals: Number(body.fielding_dismissals || 0),
      highest_score: String(body.highest_score || ""),
      best_bowling: String(body.best_bowling || ""),
      major_tournaments_won: String(body.major_tournaments_won || ""),
      career_achievements: String(body.career_achievements || ""),
      career_bio: String(body.career_bio || ""),
      auction_status: "pool",
      sold_price: 0,
      team_id: null,
      team_name: null,
      team_short_code: null,
      team_color: null,
      auction_round: 1,
      created_at: new Date().toISOString(),
    };
    await setDoc(doc(firestoreDb, "players", String(id)), player);
    return player as T;
  }

  if (rawRoute.match(/^\/players\/\d+$/) && method === "PATCH") {
    const pid = Number(rawRoute.split("/")[2]);
    await updateDoc(doc(firestoreDb, "players", String(pid)), body as Record<string, never>);
    const updated = await getDoc(doc(firestoreDb, "players", String(pid)));
    return updated.data() as T;
  }

  if (rawRoute.match(/^\/players\/\d+\/approve$/) && method === "POST") {
    const pid = Number(rawRoute.split("/")[2]);
    await updateDoc(doc(firestoreDb, "players", String(pid)), { registration_status: "approved" });
    const updated = await getDoc(doc(firestoreDb, "players", String(pid)));
    return updated.data() as T;
  }

  if (rawRoute.match(/^\/players\/\d+\/photo$/) && method === "POST") {
    const pid = Number(rawRoute.split("/")[2]);
    const fd = options.body as FormData;
    const file = fd.get("file") as File;
    const url = await uploadImageOrDataUrl(`players/${pid}_${Date.now()}_${file.name}`, file);
    await updateDoc(doc(firestoreDb, "players", String(pid)), { photo_url: url });
    const updated = await getDoc(doc(firestoreDb, "players", String(pid)));
    return updated.data() as T;
  }

  if (rawRoute.match(/^\/players\/\d+$/) && method === "DELETE") {
    const pid = Number(rawRoute.split("/")[2]);
    await deleteDoc(doc(firestoreDb, "players", String(pid)));
    return undefined as T;
  }

  if (rawRoute.match(/^\/players\/import\/\d+$/) && method === "POST") {
    const lid = Number(rawRoute.split("/")[3]);
    const fd = options.body as FormData;
    const file = fd.get("file") as File;
    const text = await file.text();
    const lines = text.split(/\r?\n/).filter((l) => l.trim());
    if (lines.length < 2) return { imported: 0, league_id: lid } as T;
    const headers = lines[0].split(",").map((h) => h.trim().toLowerCase().replace(/\s+/g, "_"));
    let imported = 0;
    for (const line of lines.slice(1)) {
      const cols = line.split(",").map((c) => c.trim());
      const row: Record<string, string> = {};
      headers.forEach((h, idx) => (row[h] = cols[idx] || ""));
      const name = row.full_name || row.name || row.player_name;
      if (!name) continue;
      await firebaseApiFetch("/players", {
        method: "POST",
        body: JSON.stringify({
          league_id: lid,
          full_name: name,
          city: row.city || "",
          playing_role: row.playing_role || row.role || "All-Rounder",
          batting_style: row.batting_style || "Right-hand Bat",
          base_price: row.base_price ? Number(row.base_price) : undefined,
          matches_played: Number(row.matches_played || row.matches || 0),
          total_runs: Number(row.total_runs || row.runs || 0),
          total_wickets: Number(row.total_wickets || row.wickets || 0),
        }),
      });
      imported += 1;
    }
    return { imported, league_id: lid } as T;
  }

  // AUCTION ENGINE
  const aucMatch = rawRoute.match(/^\/auction\/(\d+)\/(.+)$/);
  if (aucMatch) {
    const lid = Number(aucMatch[1]);
    const act = aucMatch[2];
    if (act === "state" && method === "GET") return (await getAuctionSnapshotFs(lid)) as T;
    if (act === "start") return (await startAuctionFs(lid)) as T;
    if (act === "pause") return (await pauseOrResumeFs(lid)) as T;
    if (act === "bid") return (await placeBidFs(lid, Number(body.team_id), uid)) as T;
    if (act === "undo") return (await undoBidFs(lid)) as T;
    if (act === "sold") return (await markSoldFs(lid)) as T;
    if (act === "unsold") return (await markUnsoldFs(lid, false)) as T;
    if (act === "next") return (await nextPlayerFs(lid)) as T;
    if (act === "previous") return (await previousPlayerSafeFs(lid)) as T;
    if (act === "skip") return (await skipPlayerFs(lid)) as T;
    if (act === "reauction") return (await reauctionUnsoldFs(lid)) as T;
    if (act === "icon") return (await assignIconFs(lid, Number(body.team_id), Number(body.player_id))) as T;
    if (act === "reset") return (await resetAuctionFs(lid)) as T;
    if (act === "settings" && method === "PATCH") {
      if (typeof body.accelerated_mode === "boolean") {
        await updateDoc(doc(firestoreDb, "auction_sessions", String(lid)), { accelerated_mode: body.accelerated_mode });
      }
      if (typeof body.auto_next === "boolean") {
        await updateDoc(doc(firestoreDb, "auction_sessions", String(lid)), { auto_next: body.auto_next });
      }
      if (typeof body.icon_selection_mode === "string") {
        await updateDoc(doc(firestoreDb, "leagues", String(lid)), { icon_selection_mode: body.icon_selection_mode });
      }
      return (await getAuctionSnapshotFs(lid)) as T;
    }
  }

  // REPORTS
  if (rawRoute.match(/^\/reports\/\d+$/) && method === "GET") {
    const lid = Number(rawRoute.split("/")[2]);
    const snap = await getAuctionSnapshotFs(lid);
    const sold = snap.order_of_play.filter((p) => p.auction_status === "sold" || p.auction_status === "icon");
    const unsold = snap.order_of_play.filter((p) => p.auction_status === "unsold");
    const totalSpend = snap.session.total_spent;
    const avg = sold.length ? Math.round(totalSpend / sold.length) : 0;
    const purchases = [...sold]
      .sort((a, b) => b.sold_price - a.sold_price)
      .map((p) => {
        const tm = snap.teams.find((t) => t.short_code === p.team_short_code);
        return {
          player_id: p.id,
          player_number: p.player_number,
          full_name: p.full_name,
          playing_role: p.playing_role,
          city: "",
          base_price: p.base_price,
          sold_price: p.sold_price,
          auction_status: p.auction_status,
          team_name: tm?.name || "",
          team_short_code: tm?.short_code || "",
          team_color: tm?.color || "#f2b84b",
        };
      });
    return {
      league: {
        id: snap.league.id,
        name: snap.league.name,
        short_code: snap.league.short_code,
        season: snap.league.season,
        location: snap.league.location,
        status: snap.league.status,
        auction_date: "",
      },
      summary: {
        total_players: snap.order_of_play.length,
        sold_count: sold.length,
        unsold_count: unsold.length,
        pool_count: snap.session.pool_remaining,
        total_spending: totalSpend,
        average_price: avg,
        highest_price: purchases[0]?.sold_price || 0,
        highest_player: purchases[0]?.full_name || null,
      },
      purchases,
      team_squads: snap.teams.map((t) => ({
        team_id: t.id,
        name: t.name,
        short_code: t.short_code,
        color: t.color,
        owner_name: t.owner_name,
        initial_purse: t.initial_purse,
        remaining_purse: t.remaining_purse,
        total_spent: t.initial_purse - t.remaining_purse,
        icon_count: t.icon_count,
        squad_count: t.squad_count,
        max_squad_size: t.max_squad_size,
        players: t.squad,
      })),
      unsold_players: unsold.map((u) => ({
        id: u.id,
        player_number: u.player_number,
        full_name: u.full_name,
        playing_role: u.playing_role,
        base_price: u.base_price,
      })),
      activity_log: snap.logs,
    } as T;
  }

  // ADMIN ENDPOINTS
  if (rawRoute === "/admin/overview" && method === "GET") {
    const [usSnap, lgSnap, tmSnap, plSnap, bdSnap] = await Promise.all([
      getDocs(collection(firestoreDb, "users")),
      getDocs(collection(firestoreDb, "leagues")),
      getDocs(collection(firestoreDb, "teams")),
      getDocs(collection(firestoreDb, "players")),
      getDocs(collection(firestoreDb, "bids")),
    ]);
    const users = usSnap.docs.map((d) => d.data() as User);
    const leagues = lgSnap.docs.map((d) => d.data() as League);
    const players = plSnap.docs.map((d) => d.data() as Player);
    const sold = players.filter((p) => p.auction_status === "sold" || p.auction_status === "icon");
    return {
      total_users: users.length,
      active_users: users.filter((u) => u.is_active).length,
      total_leagues: leagues.length,
      live_leagues: leagues.filter((l) => l.status === "live").length,
      total_teams: tmSnap.size,
      total_players: players.length,
      pending_players: players.filter((p) => p.registration_status === "pending").length,
      sold_players: sold.length,
      total_bids: bdSnap.docs.filter((d) => !d.data().is_undone).length,
      total_auction_volume: sold.reduce((s, p) => s + (p.sold_price || 0), 0),
    } as T;
  }

  if (rawRoute === "/admin/users" && method === "GET") {
    const snap = await getDocs(collection(firestoreDb, "users"));
    let users = snap.docs.map((d) => d.data() as User & { uid?: string });
    if (qs.get("role")) users = users.filter((u) => u.role === qs.get("role"));
    return users as T;
  }

  if (rawRoute.match(/^\/admin\/users\/[^/]+$/) && method === "PATCH") {
    const targetId = rawRoute.split("/")[3];
    const snap = await getDocs(collection(firestoreDb, "users"));
    const match = snap.docs.find((d) => d.id === targetId || String(d.data().id) === targetId);
    if (!match) throw new Error("User not found.");
    await updateDoc(match.ref, body as Record<string, never>);
    return (await getDoc(match.ref)).data() as T;
  }

  if (rawRoute === "/admin/players/pending" && method === "GET") {
    const [plSnap, lgSnap] = await Promise.all([
      getDocs(query(collection(firestoreDb, "players"), where("registration_status", "==", "pending"))),
      getDocs(collection(firestoreDb, "leagues")),
    ]);
    const lgMap = new Map(lgSnap.docs.map((d) => [Number(d.data().id), d.data() as League]));
    return plSnap.docs.map((d) => {
      const p = d.data() as Player;
      const lg = lgMap.get(p.league_id);
      return {
        ...p,
        league_name: lg?.name || "",
        league_short_code: lg?.short_code || "",
      };
    }) as T;
  }

  if (rawRoute.match(/^\/admin\/players\/\d+\/moderate$/) && method === "POST") {
    const pid = Number(rawRoute.split("/")[3]);
    await updateDoc(doc(firestoreDb, "players", String(pid)), { registration_status: body.decision });
    return { id: pid, registration_status: body.decision } as T;
  }

  if (rawRoute.match(/^\/admin\/leagues\/\d+\/governance$/) && method === "PATCH") {
    const lid = Number(rawRoute.split("/")[3]);
    await updateDoc(doc(firestoreDb, "leagues", String(lid)), body as Record<string, never>);
    return (await getDoc(doc(firestoreDb, "leagues", String(lid)))).data() as T;
  }

  if (rawRoute.match(/^\/admin\/teams\/\d+\/assign-owner$/) && method === "PATCH") {
    const tid = Number(rawRoute.split("/")[3]);
    await updateDoc(doc(firestoreDb, "teams", String(tid)), {
      owner_uid: body.owner_user_id ? String(body.owner_user_id) : null,
    });
    return { id: tid, owner_user_id: body.owner_user_id ?? null } as T;
  }

  if (rawRoute === "/admin/logs" && method === "GET") {
    const [logSnap, lgSnap] = await Promise.all([
      getDocs(query(collection(firestoreDb, "auction_logs"), orderBy("created_at", "desc"))),
      getDocs(collection(firestoreDb, "leagues")),
    ]);
    const lgMap = new Map(lgSnap.docs.map((d) => [Number(d.data().id), d.data() as League]));
    return logSnap.docs.slice(0, 80).map((d) => {
      const l = d.data();
      return {
        ...l,
        league_short_code: lgMap.get(Number(l.league_id))?.short_code || "",
      };
    }) as T;
  }

  if (rawRoute === "/admin/seed" && method === "POST") {
    const seeded = await seedFirestoreIfEmpty(uid);
    return { seeded } as T;
  }

  throw new Error(`Unsupported endpoint: ${method} ${rawRoute}`);
}
