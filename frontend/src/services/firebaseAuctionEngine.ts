import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import { firestoreDb } from "../firebase";
import type { AuctionSnapshot, BidIncrementRule, League, Player, Team } from "../types";

export interface FsSessionDoc {
  league_id: number;
  status: "not_started" | "live" | "paused" | "between_players" | "completed";
  current_round: number;
  queue: number[];
  queue_index: number;
  current_player_id: number | null;
  current_bid: number;
  leading_team_id: number | null;
  countdown_remaining: number;
  accelerated_mode: boolean;
  auto_next: boolean;
  highest_bid_amount: number;
  highest_bid_player_id: number | null;
  last_event: AuctionSnapshot["session"]["last_event"];
  updated_at: string;
}

export interface FsBidDoc {
  id: number;
  league_id: number;
  player_id: number;
  team_id: number;
  round_number: number;
  amount: number;
  is_undone: boolean;
  placed_by_uid?: string | null;
  created_at: string;
}

export interface FsLogDoc {
  id: number;
  league_id: number;
  event_type: string;
  message: string;
  created_at: string;
}

export function getBidIncrement(tiers: BidIncrementRule[], currentBid: number): number {
  for (const tier of tiers) {
    if (tier.up_to === null || currentBid < Number(tier.up_to)) {
      return Number(tier.increment || 500);
    }
  }
  return 2000;
}

export function calcIconReserve(league: League, team: Team): number {
  if (!league.reserve_icon_purse) return 0;
  const remaining = Math.max(0, league.icon_players_per_team - team.icon_count);
  return remaining * league.min_icon_price;
}

export function calcMaxBidAllowed(league: League, team: Team): number {
  return Math.max(0, team.remaining_purse - calcIconReserve(league, team));
}

export function buildSnapshotFromDocs(
  league: League,
  session: FsSessionDoc,
  teams: Team[],
  players: Player[],
  bids: FsBidDoc[],
  logs: FsLogDoc[]
): AuctionSnapshot {
  const sortedTeams = [...teams].sort((a, b) => a.paddle_number - b.paddle_number || a.id - b.id);
  const sortedPlayers = [...players].sort((a, b) => a.player_number - b.player_number || a.id - b.id);
  const teamMap = new Map(sortedTeams.map((t) => [t.id, t]));
  const playerMap = new Map(sortedPlayers.map((p) => [p.id, p]));

  const currentPlayer = session.current_player_id ? playerMap.get(session.current_player_id) || null : null;
  const base = currentPlayer?.base_price ?? league.base_price;
  const nextBid =
    session.leading_team_id === null
      ? base
      : session.current_bid + getBidIncrement(league.bid_increments || [], session.current_bid);

  let highestCap = 0;
  const teamRows = sortedTeams.map((t) => {
    const squadPlayers = sortedPlayers.filter(
      (p) => p.team_id === t.id && (p.auction_status === "sold" || p.auction_status === "icon")
    );
    const sqCount = squadPlayers.length;
    const rsv = calcIconReserve(league, t);
    const mxb = calcMaxBidAllowed(league, t);
    highestCap = Math.max(highestCap, mxb);
    const eligible =
      session.status === "live" &&
      currentPlayer !== null &&
      t.id !== session.leading_team_id &&
      sqCount < t.max_squad_size &&
      nextBid <= mxb;

    return {
      id: t.id,
      name: t.name,
      short_code: t.short_code,
      color: t.color,
      logo_url: t.logo_url,
      owner_name: t.owner_name,
      paddle_number: t.paddle_number,
      initial_purse: t.initial_purse,
      remaining_purse: t.remaining_purse,
      max_squad_size: t.max_squad_size,
      squad_count: sqCount,
      icon_count: t.icon_count,
      icon_reserve_held: rsv,
      max_bid_allowed: mxb,
      eligible,
      is_leading: t.id === session.leading_team_id && session.status === "live",
      squad: squadPlayers.map((p) => ({
        id: p.id,
        player_number: p.player_number,
        full_name: p.full_name,
        photo_url: p.photo_url,
        playing_role: p.playing_role,
        auction_status: p.auction_status,
        sold_price: p.sold_price,
      })),
    };
  });

  const activeBids = currentPlayer
    ? bids
        .filter(
          (b) =>
            b.player_id === currentPlayer.id &&
            b.round_number === session.current_round &&
            !b.is_undone
        )
        .sort((a, b) => b.id - a.id)
        .slice(0, 6)
    : [];

  const bidLadder = activeBids
    .map((b) => {
      const tm = teamMap.get(b.team_id);
      if (!tm) return null;
      return {
        id: b.id,
        team_id: tm.id,
        team_name: tm.name,
        team_short_code: tm.short_code,
        team_color: tm.color,
        amount: b.amount,
        created_at: b.created_at,
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  const soldPlayers = sortedPlayers.filter(
    (p) => p.auction_status === "sold" || p.auction_status === "icon"
  );
  const poolRemaining = sortedPlayers.filter(
    (p) => p.auction_status === "pool" && p.registration_status === "approved"
  ).length;
  const unsoldCount = sortedPlayers.filter((p) => p.auction_status === "unsold").length;
  const totalSpent = soldPlayers.reduce((sum, p) => sum + (p.sold_price || 0), 0);
  const leadingTeam = session.leading_team_id ? teamMap.get(session.leading_team_id) || null : null;

  return {
    league: {
      id: league.id,
      name: league.name,
      short_code: league.short_code,
      season: league.season,
      logo_url: league.logo_url,
      location: league.location,
      status: league.status,
      team_purse: league.team_purse,
      base_price: league.base_price,
      max_squad_size: league.max_squad_size,
      min_squad_size: league.min_squad_size,
      icon_players_per_team: league.icon_players_per_team,
      min_icon_price: league.min_icon_price,
      reserve_icon_purse: league.reserve_icon_purse,
      icon_selection_mode: league.icon_selection_mode,
      countdown_seconds: league.countdown_seconds,
      accelerated_countdown_seconds: league.accelerated_countdown_seconds,
      bid_increments: league.bid_increments,
    },
    session: {
      status: session.status,
      current_round: session.current_round,
      queue: session.queue || [],
      queue_index: session.queue_index,
      queue_length: (session.queue || []).length,
      current_player_id: session.current_player_id,
      current_bid: session.current_bid,
      next_bid: nextBid,
      leading_team: leadingTeam
        ? {
            id: leadingTeam.id,
            name: leadingTeam.name,
            short_code: leadingTeam.short_code,
            color: leadingTeam.color,
            paddle_number: leadingTeam.paddle_number,
            remaining_purse: leadingTeam.remaining_purse,
          }
        : null,
      countdown_remaining: session.countdown_remaining,
      countdown_total: session.accelerated_mode
        ? league.accelerated_countdown_seconds
        : league.countdown_seconds,
      accelerated_mode: session.accelerated_mode,
      auto_next: session.auto_next,
      highest_bid_amount: session.highest_bid_amount,
      highest_cap: highestCap,
      pool_remaining: poolRemaining,
      unsold_count: unsoldCount,
      sold_count: soldPlayers.length,
      total_spent: totalSpent,
      last_event: session.last_event || null,
    },
    current_player: currentPlayer
      ? {
          id: currentPlayer.id,
          player_number: currentPlayer.player_number,
          full_name: currentPlayer.full_name,
          photo_url: currentPlayer.photo_url,
          age: currentPlayer.age,
          city: currentPlayer.city,
          batting_style: currentPlayer.batting_style,
          bowling_style: currentPlayer.bowling_style,
          playing_role: currentPlayer.playing_role,
          specialties: currentPlayer.specialties || [currentPlayer.playing_role],
          previous_teams: currentPlayer.previous_teams,
          experience: currentPlayer.experience,
          category: currentPlayer.category,
          base_price: currentPlayer.base_price,
          matches_played: currentPlayer.matches_played || 0,
          total_runs: currentPlayer.total_runs || 0,
          total_wickets: currentPlayer.total_wickets || 0,
          fielding_dismissals: currentPlayer.fielding_dismissals || 0,
          highest_score: currentPlayer.highest_score || "",
          best_bowling: currentPlayer.best_bowling || "",
          major_tournaments_won: currentPlayer.major_tournaments_won || "",
          auction_status: currentPlayer.auction_status,
        }
      : null,
    teams: teamRows,
    bid_ladder: bidLadder,
    order_of_play: sortedPlayers
      .filter((p) => p.registration_status === "approved")
      .map((p) => {
        const tm = p.team_id ? teamMap.get(p.team_id) : undefined;
        return {
          id: p.id,
          player_number: p.player_number,
          full_name: p.full_name,
          playing_role: p.playing_role,
          specialties: p.specialties || [p.playing_role],
          matches_played: p.matches_played || 0,
          total_runs: p.total_runs || 0,
          total_wickets: p.total_wickets || 0,
          base_price: p.base_price,
          auction_status: p.auction_status,
          sold_price: p.sold_price,
          team_short_code: tm?.short_code || null,
          team_color: tm?.color || null,
          is_current:
            p.id === session.current_player_id &&
            (session.status === "live" || session.status === "paused"),
        };
      }),
    logs: [...logs]
      .sort((a, b) => b.id - a.id)
      .slice(0, 25)
      .map((l) => ({
        id: l.id,
        event_type: l.event_type,
        message: l.message,
        created_at: l.created_at,
      })),
    top_buys: [...soldPlayers]
      .sort((a, b) => b.sold_price - a.sold_price)
      .slice(0, 5)
      .map((p) => {
        const tm = p.team_id ? teamMap.get(p.team_id) : undefined;
        return {
          id: p.id,
          full_name: p.full_name,
          sold_price: p.sold_price,
          auction_status: p.auction_status,
          team_name: tm?.name || "",
          team_short_code: tm?.short_code || "",
          team_color: tm?.color || "#f2b84b",
        };
      }),
  };
}

async function appendLog(leagueId: number, eventType: string, message: string) {
  const id = Date.now();
  await setDoc(doc(firestoreDb, "auction_logs", String(id)), {
    id,
    league_id: leagueId,
    event_type: eventType,
    message,
    created_at: new Date().toISOString(),
  });
}

export async function getAuctionSnapshotFs(leagueId: number): Promise<AuctionSnapshot> {
  const [lgSnap, sesSnap, tmSnap, plSnap, bdSnap, logSnap] = await Promise.all([
    getDocs(query(collection(firestoreDb, "leagues"), where("id", "==", leagueId))),
    getDocs(query(collection(firestoreDb, "auction_sessions"), where("league_id", "==", leagueId))),
    getDocs(query(collection(firestoreDb, "teams"), where("league_id", "==", leagueId))),
    getDocs(query(collection(firestoreDb, "players"), where("league_id", "==", leagueId))),
    getDocs(query(collection(firestoreDb, "bids"), where("league_id", "==", leagueId))),
    getDocs(query(collection(firestoreDb, "auction_logs"), where("league_id", "==", leagueId))),
  ]);

  if (lgSnap.empty) throw new Error("League not found.");
  const league = lgSnap.docs[0].data() as League;
  const teams = tmSnap.docs.map((d) => d.data() as Team);
  const players = plSnap.docs.map((d) => d.data() as Player);
  const bids = bdSnap.docs.map((d) => d.data() as FsBidDoc);
  const logs = logSnap.docs.map((d) => d.data() as FsLogDoc);

  let session: FsSessionDoc;
  if (sesSnap.empty) {
    const poolIds = players
      .filter((p) => p.registration_status === "approved" && p.auction_status === "pool")
      .sort((a, b) => a.player_number - b.player_number || a.id - b.id)
      .map((p) => p.id);
    session = {
      league_id: leagueId,
      status: league.status === "completed" ? "completed" : "not_started",
      current_round: 1,
      queue: poolIds,
      queue_index: 0,
      current_player_id: poolIds[0] ?? null,
      current_bid: league.base_price,
      leading_team_id: null,
      countdown_remaining: league.countdown_seconds,
      accelerated_mode: false,
      auto_next: true,
      highest_bid_amount: 0,
      highest_bid_player_id: null,
      last_event: null,
      updated_at: new Date().toISOString(),
    };
  } else {
    session = sesSnap.docs[0].data() as FsSessionDoc;
  }

  return buildSnapshotFromDocs(league, session, teams, players, bids, logs);
}

export async function startAuctionFs(leagueId: number): Promise<AuctionSnapshot> {
  const [lgSnap, plSnap, tmSnap] = await Promise.all([
    getDocs(query(collection(firestoreDb, "leagues"), where("id", "==", leagueId))),
    getDocs(query(collection(firestoreDb, "players"), where("league_id", "==", leagueId))),
    getDocs(query(collection(firestoreDb, "teams"), where("league_id", "==", leagueId))),
  ]);
  if (lgSnap.empty) throw new Error("League not found.");
  const league = lgSnap.docs[0].data() as League;
  if (tmSnap.size < 2) throw new Error("Register at least 2 teams before starting the auction.");

  const pool = plSnap.docs
    .map((d) => d.data() as Player)
    .filter((p) => p.registration_status === "approved" && p.auction_status === "pool")
    .sort((a, b) => a.player_number - b.player_number || a.id - b.id);
  if (!pool.length) throw new Error("No approved players available in the pool.");

  const first = pool[0];
  await setDoc(
    doc(firestoreDb, "auction_sessions", String(leagueId)),
    {
      league_id: leagueId,
      status: "live",
      current_round: 1,
      queue: pool.map((p) => p.id),
      queue_index: 0,
      current_player_id: first.id,
      current_bid: first.base_price || league.base_price,
      leading_team_id: null,
      countdown_remaining: league.countdown_seconds,
      accelerated_mode: false,
      auto_next: true,
      highest_bid_amount: 0,
      highest_bid_player_id: null,
      last_event: null,
      updated_at: new Date().toISOString(),
    },
    { merge: true }
  );
  await updateDoc(doc(firestoreDb, "leagues", String(leagueId)), { status: "live" });
  await appendLog(leagueId, "START", `${league.name} ${league.season} auction started (Round 1).`);
  return getAuctionSnapshotFs(leagueId);
}

export async function pauseOrResumeFs(leagueId: number): Promise<AuctionSnapshot> {
  const sesRef = doc(firestoreDb, "auction_sessions", String(leagueId));
  await runTransaction(firestoreDb, async (tx) => {
    const snap = await tx.get(sesRef);
    if (!snap.exists()) throw new Error("Session not found.");
    const ses = snap.data() as FsSessionDoc;
    if (ses.status !== "live" && ses.status !== "paused") {
      throw new Error("Auction is not currently active.");
    }
    const nextStatus = ses.status === "live" ? "paused" : "live";
    tx.update(sesRef, { status: nextStatus, updated_at: new Date().toISOString() });
  });
  await appendLog(leagueId, "PAUSE", "Auction pause/resume state toggled.");
  return getAuctionSnapshotFs(leagueId);
}

export async function placeBidFs(leagueId: number, teamId: number, uid: string | null): Promise<AuctionSnapshot> {
  const sesRef = doc(firestoreDb, "auction_sessions", String(leagueId));
  const lgRef = doc(firestoreDb, "leagues", String(leagueId));
  const tmRef = doc(firestoreDb, "teams", String(teamId));
  const plSnap = await getDocs(
    query(collection(firestoreDb, "players"), where("league_id", "==", leagueId), where("team_id", "==", teamId))
  );
  const currentSquadCount = plSnap.docs.filter((d) => {
    const st = d.data().auction_status;
    return st === "sold" || st === "icon";
  }).length;

  let bidAmount = 0;
  let playerName = "player";
  let teamName = "team";

  await runTransaction(firestoreDb, async (tx) => {
    const [sesDoc, lgDoc, tmDoc] = await Promise.all([tx.get(sesRef), tx.get(lgRef), tx.get(tmRef)]);
    if (!sesDoc.exists() || !lgDoc.exists() || !tmDoc.exists()) {
      throw new Error("Auction session, league, or team missing.");
    }
    const ses = sesDoc.data() as FsSessionDoc;
    const lg = lgDoc.data() as League;
    const tm = tmDoc.data() as Team;

    if (ses.status !== "live" || !ses.current_player_id) {
      throw new Error("Bidding is not currently open.");
    }
    const plDoc = await tx.get(doc(firestoreDb, "players", String(ses.current_player_id)));
    if (!plDoc.exists()) throw new Error("Current player not found.");
    const pl = plDoc.data() as Player;

    if (tm.id === ses.leading_team_id) {
      throw new Error(`${tm.name} already holds the leading bid.`);
    }
    if (currentSquadCount >= tm.max_squad_size) {
      throw new Error(`${tm.name} squad is already full.`);
    }

    const nextBid =
      ses.leading_team_id === null
        ? pl.base_price || lg.base_price
        : ses.current_bid + getBidIncrement(lg.bid_increments || [], ses.current_bid);
    const mxb = calcMaxBidAllowed(lg, tm);
    if (nextBid > mxb) {
      throw new Error(`Bid exceeds ${tm.name} max allowed cap (Rs ${mxb.toLocaleString("en-IN")}).`);
    }

    const resetTo = ses.accelerated_mode ? 6 : 10;
    const nextCountdown = ses.countdown_remaining < resetTo - 2 ? resetTo : ses.countdown_remaining;
    const bidId = Date.now();

    tx.update(sesRef, {
      current_bid: nextBid,
      leading_team_id: tm.id,
      countdown_remaining: nextCountdown,
      updated_at: new Date().toISOString(),
    });
    tx.set(doc(firestoreDb, "bids", String(bidId)), {
      id: bidId,
      league_id: leagueId,
      player_id: pl.id,
      team_id: tm.id,
      round_number: ses.current_round,
      amount: nextBid,
      is_undone: false,
      placed_by_uid: uid,
      created_at: new Date().toISOString(),
    });

    bidAmount = nextBid;
    playerName = pl.full_name;
    teamName = tm.name;
  });

  await appendLog(leagueId, "BID", `${teamName} bid Rs ${bidAmount.toLocaleString("en-IN")} for ${playerName}`);
  return getAuctionSnapshotFs(leagueId);
}

export async function undoBidFs(leagueId: number): Promise<AuctionSnapshot> {
  const sesRef = doc(firestoreDb, "auction_sessions", String(leagueId));
  const lgSnap = await getDocs(query(collection(firestoreDb, "leagues"), where("id", "==", leagueId)));
  if (lgSnap.empty) throw new Error("League not found.");
  const league = lgSnap.docs[0].data() as League;

  const sesDocSnap = await getDocs(query(collection(firestoreDb, "auction_sessions"), where("league_id", "==", leagueId)));
  if (sesDocSnap.empty) throw new Error("Session not found.");
  const ses = sesDocSnap.docs[0].data() as FsSessionDoc;
  if ((ses.status !== "live" && ses.status !== "paused") || !ses.current_player_id) {
    throw new Error("Can only undo bids while a player is live.");
  }

  const bidsSnap = await getDocs(query(collection(firestoreDb, "bids"), where("league_id", "==", leagueId)));
  const active = bidsSnap.docs
    .map((d) => d.data() as FsBidDoc)
    .filter(
      (b) =>
        b.player_id === ses.current_player_id &&
        b.round_number === ses.current_round &&
        !b.is_undone
    )
    .sort((a, b) => b.id - a.id);

  if (!active.length) throw new Error("No active bids to undo for this player.");
  const latest = active[0];
  const prev = active[1] || null;

  const plSnap = await getDocs(query(collection(firestoreDb, "players"), where("id", "==", ses.current_player_id)));
  const playerBase = !plSnap.empty ? (plSnap.docs[0].data() as Player).base_price : league.base_price;

  await updateDoc(doc(firestoreDb, "bids", String(latest.id)), { is_undone: true });
  await updateDoc(sesRef, {
    current_bid: prev ? prev.amount : playerBase,
    leading_team_id: prev ? prev.team_id : null,
    updated_at: new Date().toISOString(),
  });
  await appendLog(leagueId, "UNDO", `Bid Rs ${latest.amount.toLocaleString("en-IN")} undone.`);
  return getAuctionSnapshotFs(leagueId);
}

export async function markSoldFs(leagueId: number): Promise<AuctionSnapshot> {
  const sesRef = doc(firestoreDb, "auction_sessions", String(leagueId));
  const lgRef = doc(firestoreDb, "leagues", String(leagueId));

  let soldMsg = "";
  await runTransaction(firestoreDb, async (tx) => {
    const [sesDoc, lgDoc] = await Promise.all([tx.get(sesRef), tx.get(lgRef)]);
    if (!sesDoc.exists() || !lgDoc.exists()) throw new Error("Session or league not found.");
    const ses = sesDoc.data() as FsSessionDoc;
    const lg = lgDoc.data() as League;
    if ((ses.status !== "live" && ses.status !== "paused") || !ses.current_player_id || !ses.leading_team_id) {
      throw new Error("Cannot mark SOLD without an active leading bidder.");
    }

    const plRef = doc(firestoreDb, "players", String(ses.current_player_id));
    const tmRef = doc(firestoreDb, "teams", String(ses.leading_team_id));
    const [plDoc, tmDoc] = await Promise.all([tx.get(plRef), tx.get(tmRef)]);
    if (!plDoc.exists() || !tmDoc.exists()) throw new Error("Player or leading team missing.");
    const pl = plDoc.data() as Player;
    const tm = tmDoc.data() as Team;

    if (ses.current_bid > calcMaxBidAllowed(lg, tm)) {
      throw new Error(`${tm.name} cannot afford this bid due to purse/icon reserve.`);
    }

    const isRecord = ses.current_bid > ses.highest_bid_amount;
    const base = pl.base_price || lg.base_price;
    const eventPayload = {
      kind: "SOLD" as const,
      player_id: pl.id,
      player_name: pl.full_name,
      player_photo: pl.photo_url,
      player_number: pl.player_number,
      team_id: tm.id,
      team_name: tm.name,
      team_short_code: tm.short_code,
      team_color: tm.color,
      price: ses.current_bid,
      base_multiple: base ? Number((ses.current_bid / base).toFixed(1)) : 1.0,
      is_record: isRecord,
    };

    tx.update(plRef, {
      auction_status: "sold",
      team_id: tm.id,
      sold_price: ses.current_bid,
      auction_round: ses.current_round,
    });
    tx.update(tmRef, { remaining_purse: tm.remaining_purse - ses.current_bid });
    tx.update(sesRef, {
      status: "between_players",
      highest_bid_amount: isRecord ? ses.current_bid : ses.highest_bid_amount,
      highest_bid_player_id: isRecord ? pl.id : ses.highest_bid_player_id,
      last_event: eventPayload,
      updated_at: new Date().toISOString(),
    });
    soldMsg = `SOLD ${pl.full_name} to ${tm.name} for Rs ${ses.current_bid.toLocaleString("en-IN")}`;
  });

  await appendLog(leagueId, "SOLD", soldMsg);
  return getAuctionSnapshotFs(leagueId);
}

export async function markUnsoldFs(leagueId: number, skipped = false): Promise<AuctionSnapshot> {
  const sesRef = doc(firestoreDb, "auction_sessions", String(leagueId));
  let msg = "";
  await runTransaction(firestoreDb, async (tx) => {
    const sesDoc = await tx.get(sesRef);
    if (!sesDoc.exists()) throw new Error("Session not found.");
    const ses = sesDoc.data() as FsSessionDoc;
    if ((ses.status !== "live" && ses.status !== "paused") || !ses.current_player_id) {
      throw new Error("No active player on stage.");
    }
    const plRef = doc(firestoreDb, "players", String(ses.current_player_id));
    const plDoc = await tx.get(plRef);
    if (!plDoc.exists()) throw new Error("Player not found.");
    const pl = plDoc.data() as Player;

    tx.update(plRef, {
      auction_status: "unsold",
      team_id: null,
      sold_price: 0,
      auction_round: ses.current_round,
    });
    tx.update(sesRef, {
      status: "between_players",
      leading_team_id: null,
      last_event: {
        kind: "UNSOLD",
        player_id: pl.id,
        player_name: pl.full_name,
        player_photo: pl.photo_url,
        player_number: pl.player_number,
      },
      updated_at: new Date().toISOString(),
    });
    msg = `${skipped ? "SKIPPED" : "UNSOLD"} ${pl.full_name}`;
  });

  await appendLog(leagueId, skipped ? "SKIP" : "UNSOLD", msg);
  return getAuctionSnapshotFs(leagueId);
}

export async function nextPlayerFs(leagueId: number): Promise<AuctionSnapshot> {
  const sesRef = doc(firestoreDb, "auction_sessions", String(leagueId));
  const sesDocSnap = await getDocs(query(collection(firestoreDb, "auction_sessions"), where("league_id", "==", leagueId)));
  if (sesDocSnap.empty) throw new Error("Start the auction first.");
  const ses = sesDocSnap.docs[0].data() as FsSessionDoc;
  if (ses.status === "completed") throw new Error("Auction is already completed.");
  if (ses.status === "not_started") throw new Error("Start the auction first.");

  if ((ses.status === "live" || ses.status === "paused") && ses.current_player_id) {
    if (ses.leading_team_id !== null) {
      await markSoldFs(leagueId);
    } else {
      await markUnsoldFs(leagueId, false);
    }
  }

  const refreshed = await getAuctionSnapshotFs(leagueId);
  const queue = refreshed.session.queue;
  const idx = refreshed.session.queue_index;
  if (idx >= queue.length - 1) {
    await updateDoc(sesRef, {
      status: "completed",
      leading_team_id: null,
      last_event: { kind: "COMPLETE" },
      updated_at: new Date().toISOString(),
    });
    await updateDoc(doc(firestoreDb, "leagues", String(leagueId)), { status: "completed" });
    await appendLog(leagueId, "COMPLETE", `Auction Round ${refreshed.session.current_round} completed.`);
    return getAuctionSnapshotFs(leagueId);
  }

  const nextPid = queue[idx + 1];
  const plSnap = await getDocs(query(collection(firestoreDb, "players"), where("id", "==", nextPid)));
  const np = !plSnap.empty ? (plSnap.docs[0].data() as Player) : null;
  await updateDoc(sesRef, {
    queue_index: idx + 1,
    current_player_id: nextPid,
    current_bid: np?.base_price || refreshed.league.base_price,
    leading_team_id: null,
    countdown_remaining: refreshed.session.accelerated_mode
      ? refreshed.league.accelerated_countdown_seconds
      : refreshed.league.countdown_seconds,
    status: "live",
    last_event: null,
    updated_at: new Date().toISOString(),
  });
  return getAuctionSnapshotFs(leagueId);
}

export async function skipPlayerFs(leagueId: number): Promise<AuctionSnapshot> {
  const sesSnap = await getDocs(query(collection(firestoreDb, "auction_sessions"), where("league_id", "==", leagueId)));
  if (!sesSnap.empty) {
    const ses = sesSnap.docs[0].data() as FsSessionDoc;
    if ((ses.status === "live" || ses.status === "paused") && ses.current_player_id) {
      await markUnsoldFs(leagueId, true);
    }
  }
  return nextPlayerFs(leagueId);
}

export async function previousPlayerSafeFs(leagueId: number): Promise<AuctionSnapshot> {
  const snap = await getAuctionSnapshotFs(leagueId);
  const idx = snap.session.queue_index;
  if (idx <= 0 || !snap.session.queue.length) {
    throw new Error("Already at the first player in this round.");
  }
  const prevPid = snap.session.queue[idx - 1];
  const prevSnap = await getDocs(query(collection(firestoreDb, "players"), where("id", "==", prevPid)));
  if (prevSnap.empty) throw new Error("Previous player not found.");
  const prevPlayer = prevSnap.docs[0].data() as Player;
  if (prevPlayer.auction_status === "sold" || prevPlayer.auction_status === "icon") {
    throw new Error("Cannot go back to a player who is already SOLD or ICON (purse integrity protection).");
  }
  await updateDoc(doc(firestoreDb, "players", String(prevPid)), { auction_status: "pool" });
  await updateDoc(doc(firestoreDb, "auction_sessions", String(leagueId)), {
    queue_index: idx - 1,
    current_player_id: prevPid,
    current_bid: prevPlayer.base_price || snap.league.base_price,
    leading_team_id: null,
    countdown_remaining: snap.session.accelerated_mode
      ? snap.league.accelerated_countdown_seconds
      : snap.league.countdown_seconds,
    status: "live",
    last_event: null,
    updated_at: new Date().toISOString(),
  });
  await appendLog(leagueId, "PREVIOUS", `Returned safely to ${prevPlayer.full_name}.`);
  return getAuctionSnapshotFs(leagueId);
}

export async function reauctionUnsoldFs(leagueId: number): Promise<AuctionSnapshot> {
  const snap = await getAuctionSnapshotFs(leagueId);
  const plSnap = await getDocs(query(collection(firestoreDb, "players"), where("league_id", "==", leagueId)));
  const unsold = plSnap.docs
    .map((d) => d.data() as Player)
    .filter((p) => p.registration_status === "approved" && p.auction_status === "unsold")
    .sort((a, b) => a.player_number - b.player_number || a.id - b.id);
  if (!unsold.length) throw new Error("No unsold players available for re-auction.");

  await Promise.all(unsold.map((p) => updateDoc(doc(firestoreDb, "players", String(p.id)), { auction_status: "pool" })));
  const nextRound = snap.session.current_round + 1;
  await updateDoc(doc(firestoreDb, "leagues", String(leagueId)), { status: "live" });
  await updateDoc(doc(firestoreDb, "auction_sessions", String(leagueId)), {
    current_round: nextRound,
    queue: unsold.map((p) => p.id),
    queue_index: 0,
    current_player_id: unsold[0].id,
    current_bid: unsold[0].base_price || snap.league.base_price,
    leading_team_id: null,
    countdown_remaining: snap.session.accelerated_mode
      ? snap.league.accelerated_countdown_seconds
      : snap.league.countdown_seconds,
    status: "live",
    last_event: null,
    updated_at: new Date().toISOString(),
  });
  await appendLog(leagueId, "REAUCTION", `Round ${nextRound} re-auction started with ${unsold.length} unsold players.`);
  return getAuctionSnapshotFs(leagueId);
}

export async function assignIconFs(leagueId: number, teamId: number, playerId: number): Promise<AuctionSnapshot> {
  const snap = await getAuctionSnapshotFs(leagueId);
  const lg = snap.league;
  const tmRef = doc(firestoreDb, "teams", String(teamId));
  const plRef = doc(firestoreDb, "players", String(playerId));
  const sesRef = doc(firestoreDb, "auction_sessions", String(leagueId));

  let logMsg = "";
  await runTransaction(firestoreDb, async (tx) => {
    const [tmDoc, plDoc, sesDoc] = await Promise.all([tx.get(tmRef), tx.get(plRef), tx.get(sesRef)]);
    if (!tmDoc.exists() || !plDoc.exists() || !sesDoc.exists()) throw new Error("Team or player not found.");
    const tm = tmDoc.data() as Team;
    const pl = plDoc.data() as Player;
    const ses = sesDoc.data() as FsSessionDoc;

    if (tm.icon_count >= lg.icon_players_per_team) {
      throw new Error(`${tm.name} already has maximum icon players.`);
    }
    if (lg.icon_selection_mode === "B") {
      if (ses.status !== "not_started") throw new Error("Pre-auction icons can only be picked before starting.");
      if (pl.auction_status !== "pool") throw new Error("Selected player is not in the pool.");
      if (tm.remaining_purse < lg.min_icon_price) throw new Error("Insufficient remaining purse for icon price.");
      tx.update(plRef, { auction_status: "icon", team_id: tm.id, sold_price: lg.min_icon_price });
      tx.update(tmRef, { remaining_purse: tm.remaining_purse - lg.min_icon_price, icon_count: tm.icon_count + 1 });
      const q = (ses.queue || []).filter((id) => id !== pl.id);
      tx.update(sesRef, { queue: q, current_player_id: q[0] ?? null });
      logMsg = `ICON ${pl.full_name} assigned to ${tm.name} at Rs ${lg.min_icon_price.toLocaleString("en-IN")}`;
    } else {
      if (ses.status !== "completed") throw new Error("Post-auction icons can only be picked once the round finishes.");
      if (pl.auction_status !== "sold" || pl.team_id !== tm.id) throw new Error("Player must belong to this team.");
      const extra = Math.max(0, lg.min_icon_price - pl.sold_price);
      if (tm.remaining_purse < extra) throw new Error("Insufficient purse for minimum icon price top-up.");
      const finalPrice = Math.max(pl.sold_price, lg.min_icon_price);
      tx.update(plRef, { auction_status: "icon", sold_price: finalPrice });
      tx.update(tmRef, { remaining_purse: tm.remaining_purse - extra, icon_count: tm.icon_count + 1 });
      logMsg = `ICON ${pl.full_name} assigned to ${tm.name} at Rs ${finalPrice.toLocaleString("en-IN")}`;
    }
  });
  await appendLog(leagueId, "ICON", logMsg);
  return getAuctionSnapshotFs(leagueId);
}

export async function resetAuctionFs(leagueId: number): Promise<AuctionSnapshot> {
  const [lgSnap, tmSnap, plSnap, bdSnap, logSnap] = await Promise.all([
    getDocs(query(collection(firestoreDb, "leagues"), where("id", "==", leagueId))),
    getDocs(query(collection(firestoreDb, "teams"), where("league_id", "==", leagueId))),
    getDocs(query(collection(firestoreDb, "players"), where("league_id", "==", leagueId))),
    getDocs(query(collection(firestoreDb, "bids"), where("league_id", "==", leagueId))),
    getDocs(query(collection(firestoreDb, "auction_logs"), where("league_id", "==", leagueId))),
  ]);
  if (lgSnap.empty) throw new Error("League not found.");
  const lg = lgSnap.docs[0].data() as League;

  await Promise.all([
    ...tmSnap.docs.map((d) => {
      const t = d.data() as Team;
      return updateDoc(d.ref, { remaining_purse: t.initial_purse, icon_count: 0 });
    }),
    ...plSnap.docs.map((d) =>
      updateDoc(d.ref, { auction_status: "pool", sold_price: 0, team_id: null, auction_round: 1 })
    ),
    ...bdSnap.docs.map((d) => deleteDoc(d.ref)),
    ...logSnap.docs.map((d) => deleteDoc(d.ref)),
  ]);

  const players = plSnap.docs
    .map((d) => d.data() as Player)
    .filter((p) => p.registration_status === "approved")
    .sort((a, b) => a.player_number - b.player_number || a.id - b.id);

  await setDoc(doc(firestoreDb, "auction_sessions", String(leagueId)), {
    league_id: leagueId,
    status: "not_started",
    current_round: 1,
    queue: players.map((p) => p.id),
    queue_index: 0,
    current_player_id: players[0]?.id ?? null,
    current_bid: lg.base_price,
    leading_team_id: null,
    countdown_remaining: lg.countdown_seconds,
    accelerated_mode: false,
    auto_next: true,
    highest_bid_amount: 0,
    highest_bid_player_id: null,
    last_event: null,
    updated_at: new Date().toISOString(),
  });
  await updateDoc(doc(firestoreDb, "leagues", String(leagueId)), { status: "upcoming" });
  await appendLog(leagueId, "RESET", `${lg.name} auction reset to initial pool.`);
  return getAuctionSnapshotFs(leagueId);
}
