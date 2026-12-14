import { useEffect, useMemo, useRef, useState } from "react";
import type { AuctionSnapshot, AuctionTeamRow, Player } from "../types";
import { formatRs } from "../utils/format";
import { downloadPlayerResumePdf } from "../utils/pdfExport";
import { PlayerPortrait, TeamShield } from "./TeamShield";

interface BroadcastStageProps {
  snapshot: AuctionSnapshot;
  canPickIcons?: boolean;
  onAssignIcon?: (teamId: number, playerId: number) => void;
  onReauction?: () => void;
  onOpenReport?: () => void;
  stageRef?: React.RefObject<HTMLDivElement | null>;
}

function ConfettiBurst({ color }: { color: string }) {
  const pieces = useMemo(
    () =>
      Array.from({ length: 44 }, (_, i) => ({
        left: `${(i * 2.3 + ((i * 17) % 13)) % 100}%`,
        bg: i % 3 === 0 ? "#ffffff" : color,
        delay: `${((i * 7) % 10) * 0.07}s`,
        duration: `${1.5 + ((i * 11) % 12) * 0.1}s`,
      })),
    [color]
  );

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {pieces.map((p, idx) => (
        <i
          key={idx}
          className="confetti-piece"
          style={{
            left: p.left,
            backgroundColor: p.bg,
            animationDelay: p.delay,
            animationDuration: p.duration,
          }}
        />
      ))}
    </div>
  );
}

export function BroadcastStage({
  snapshot,
  canPickIcons = false,
  onAssignIcon,
  onReauction,
  onOpenReport,
  stageRef,
}: BroadcastStageProps) {
  const { league, session, current_player: player, teams, bid_ladder, logs, top_buys, order_of_play } =
    snapshot;

  const [animatedBid, setAnimatedBid] = useState(session.current_bid);
  const shownBidRef = useRef(session.current_bid);
  const [flashLeader, setFlashLeader] = useState(false);
  const prevBidIdRef = useRef<number | null>(null);

  const [drawerTeamId, setDrawerTeamId] = useState<number | null>(null);
  const [drawerPickMode, setDrawerPickMode] = useState(false);
  const [overlayDismissedKey, setOverlayDismissedKey] = useState<string | null>(null);

  // Smooth cubic-out bid counter animation matching TBCCL.html cnt()
  useEffect(() => {
    const target = session.current_bid;
    const from = shownBidRef.current;
    if (from === target) return;

    let rafId = 0;
    const start = performance.now();
    const duration = 360;

    const step = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      const value = Math.round(from + (target - from) * eased);
      shownBidRef.current = value;
      setAnimatedBid(value);
      if (progress < 1) {
        rafId = requestAnimationFrame(step);
      }
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [session.current_bid]);

  // Flash leading bidder panel when a new bid arrives
  useEffect(() => {
    const topBidId = bid_ladder[0]?.id ?? null;
    if (topBidId && topBidId !== prevBidIdRef.current) {
      setFlashLeader(true);
      const t = setTimeout(() => setFlashLeader(false), 680);
      prevBidIdRef.current = topBidId;
      return () => clearTimeout(t);
    }
    prevBidIdRef.current = topBidId;
  }, [bid_ladder]);

  // Overlay key management: automatically reveal when a new SOLD/UNSOLD/COMPLETE event occurs
  const eventKey = session.last_event
    ? `${session.last_event.kind}-${session.last_event.player_id ?? ""}-${session.last_event.price ?? ""}-${session.current_round}-${session.queue_index}`
    : null;

  const showOverlay =
    eventKey !== null &&
    overlayDismissedKey !== eventKey &&
    (session.status === "between_players" || session.status === "completed");

  const drawerTeam: AuctionTeamRow | null =
    teams.find((t) => t.id === drawerTeamId) || null;

  const canTeamPickIcons = (team: AuctionTeamRow) =>
    canPickIcons &&
    team.icon_count < league.icon_players_per_team &&
    (league.icon_selection_mode === "B"
      ? session.status === "not_started"
      : session.status === "completed");

  // Split player name like TBCCL hero()
  const nameParts = (player?.full_name || "Awaiting Player").trim().split(/\s+/);
  const firstName = nameParts.length > 1 ? nameParts[0] : player ? `Player No. ${player.player_number}` : "Pool Ready";
  const lastName = nameParts.length > 1 ? nameParts.slice(1).join(" ") : nameParts[0];

  // Countdown callout state
  let phaseText = "BIDDING OPEN";
  let phaseClass = "text-white";
  if (session.status === "completed") {
    phaseText = "AUCTION COMPLETE";
  } else if (session.status === "not_started") {
    phaseText = "READY TO START";
  } else if (session.status === "paused") {
    phaseText = "AUCTION PAUSED";
  } else if (session.status === "between_players") {
    phaseText = session.leading_team ? "SOLD" : "CLOSED";
  } else if (session.countdown_remaining <= 2) {
    phaseText = "FINAL CALL";
    phaseClass = "text-[#ff5a6b] animate-pulse-live";
  } else if (session.countdown_remaining <= 4) {
    phaseText = "GOING TWICE";
    phaseClass = "text-[#ff5a6b] animate-pulse-live";
  } else if (session.countdown_remaining <= 7) {
    phaseText = "GOING ONCE";
    phaseClass = "text-[#f2b84b]";
  }

  const timerPercent =
    session.status === "live" && session.countdown_total > 0
      ? Math.max(0, Math.min(100, (session.countdown_remaining / session.countdown_total) * 100))
      : 0;

  const poolCandidates = order_of_play.filter((p) => p.auction_status === "pool");

  return (
    <div ref={stageRef} className="broadcast-stage">
      {/* Header */}
      <div className="relative flex items-stretch justify-between gap-3 border-b border-white/10">
        <div className="clip-league-badge flex items-center gap-3 bg-gradient-to-r from-[#f2b84b] to-[#c98a1c] px-4 py-2.5 pr-10 text-[#1a1405]">
          <div>
            <b className="font-display block text-2xl font-extrabold leading-none tracking-wider">
              {league.short_code}
            </b>
            <span className="block text-[10px] font-bold tracking-[0.2em] uppercase">
              {league.season}
            </span>
          </div>
        </div>

        <div className="hidden md:flex flex-1 items-center font-display text-lg lg:text-xl font-bold tracking-[0.1em] uppercase text-[#dbe7ff] truncate">
          {league.name} &middot; Player Auction
        </div>

        <div className="flex items-center gap-2.5 pr-3.5 py-1.5">
          <span className="border border-white/15 bg-white/10 px-3 py-1 font-display text-sm font-bold tracking-[0.12em] uppercase text-[#f2b84b]">
            Round {session.current_round} &middot; {Math.min(session.queue_index + 1, Math.max(1, session.queue_length))}/
            {Math.max(1, session.queue_length)}
          </span>
          <span className="clip-live-pill flex items-center gap-1.5 bg-[#e11d48] px-3 py-1 text-xs font-bold tracking-[0.14em] text-white">
            <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse-live" />
            {session.status === "live" ? "LIVE" : session.status === "completed" ? "FINAL" : "STAGE"}
          </span>
        </div>
      </div>

      {/* Main Split Stage */}
      <div className="relative grid grid-cols-1 lg:grid-cols-[1.25fr_1fr] min-h-[420px]">
        {/* Left: Player Reveal */}
        <div className="relative flex items-end gap-4 sm:gap-5 p-5 sm:p-6 min-w-0">
          <PlayerPortrait
            photoUrl={player?.photo_url}
            playerNumber={player?.player_number}
            name={player?.full_name}
            className="w-[126px] sm:w-[225px]"
          />

          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#9fb0dd]">
              {league.name} &middot; {league.season}
            </div>
            <div className="font-display mt-1 text-lg sm:text-2xl font-semibold uppercase tracking-[0.18em] text-[#38bdf8]">
              {firstName}
            </div>
            <div className="font-display text-4xl sm:text-6xl xl:text-7xl font-extrabold uppercase leading-[0.92] tracking-tight break-words">
              {lastName}
            </div>

            <div className="my-3 flex flex-wrap gap-1.5">
              <span className="border-l-[3px] border-[#f2b84b] bg-white/10 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider">
                {player?.playing_role || "All-Rounder"}
              </span>
              {player?.city && (
                <span className="border-l-[3px] border-[#f2b84b] bg-white/10 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider">
                  {player.city}
                </span>
              )}
              {player?.batting_style && (
                <span className="border-l-[3px] border-[#f2b84b] bg-white/10 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider">
                  {player.batting_style}
                </span>
              )}
              {league.icon_players_per_team > 0 && (
                <span className="border-l-[3px] border-[#38bdf8] bg-white/10 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider">
                  Icon Eligible
                </span>
              )}
              {player && (
                <button
                  type="button"
                  onClick={() => downloadPlayerResumePdf(player as unknown as Player)}
                  className="border-l-[3px] border-[#f2b84b] bg-[#f2b84b]/20 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-[#f2b84b] hover:bg-[#f2b84b]/30 cursor-pointer"
                >
                  Career Resume PDF
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-px bg-white/15">
              <div className="bg-[#050a22]/80 px-2.5 py-2">
                <small className="block text-[9.5px] font-semibold tracking-[0.14em] text-[#9fb0dd]">
                  MATCHES
                </small>
                <b className="font-display text-xl sm:text-2xl font-bold leading-tight">
                  {player?.matches_played ?? 0}
                </b>
              </div>
              <div className="bg-[#050a22]/80 px-2.5 py-2">
                <small className="block text-[9.5px] font-semibold tracking-[0.14em] text-[#9fb0dd]">
                  RUNS / HS
                </small>
                <b className="font-display text-xl sm:text-2xl font-bold leading-tight">
                  {player?.total_runs ?? 0}
                  {player?.highest_score ? ` (${player.highest_score})` : ""}
                </b>
              </div>
              <div className="bg-[#050a22]/80 px-2.5 py-2">
                <small className="block text-[9.5px] font-semibold tracking-[0.14em] text-[#9fb0dd]">
                  WICKETS / BB
                </small>
                <b className="font-display text-xl sm:text-2xl font-bold leading-tight">
                  {player?.total_wickets ?? 0}
                  {player?.best_bowling && player.best_bowling !== "-" ? ` (${player.best_bowling})` : ""}
                </b>
              </div>
              <div className="bg-[#050a22]/80 px-2.5 py-2">
                <small className="block text-[9.5px] font-semibold tracking-[0.14em] text-[#9fb0dd]">
                  HIGHEST CAP
                </small>
                <b className="font-display text-xl sm:text-2xl font-bold leading-tight">
                  {session.highest_cap.toLocaleString("en-IN")}
                </b>
              </div>
            </div>
            {player?.major_tournaments_won && (
              <div className="mt-2 truncate text-[11px] text-[#c6d2f3]">
                <b className="text-[#f2b84b]">Titles:</b> {player.major_tournaments_won}
              </div>
            )}
          </div>
        </div>

        {/* Right: Live Bidding Panel */}
        <div className="relative flex flex-col gap-3 border-t lg:border-t-0 lg:border-l border-white/10 bg-gradient-to-b from-white/[0.04] to-transparent p-5 sm:p-6">
          <div className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#9fb0dd]">
            {session.leading_team
              ? "Current bid"
              : session.status !== "not_started"
              ? "Opening price"
              : "Base price"}
          </div>

          <div
            className="font-display text-6xl sm:text-7xl xl:text-8xl font-extrabold leading-[0.9] tracking-tight text-[#f2b84b]"
            style={{ textShadow: "0 0 28px rgba(242,184,75,0.32)" }}
          >
            {formatRs(animatedBid)}
          </div>

          <div className="flex flex-wrap gap-2 text-xs font-semibold">
            <span className="bg-white/10 px-2.5 py-1">
              Base <b className="text-[#f2b84b]">{formatRs(player?.base_price ?? league.base_price)}</b>
            </span>
            <span className="bg-white/10 px-2.5 py-1">
              Next bid <b className="text-[#f2b84b]">{formatRs(session.next_bid)}</b>
            </span>
            {session.leading_team && (
              <span className="bg-white/10 px-2.5 py-1">
                <b className="text-[#f2b84b]">
                  {(session.current_bid / (player?.base_price || league.base_price)).toFixed(1)}x
                </b>{" "}
                base
              </span>
            )}
            {session.accelerated_mode && (
              <span className="bg-[#e11d48] px-2.5 py-1 font-bold text-white">ACCELERATED</span>
            )}
          </div>

          {session.leading_team ? (
            <div
              className={`clip-leader flex items-center gap-3 border-l-[5px] px-3.5 py-3 ${
                flashLeader ? "animate-flash-bid" : ""
              }`}
              style={{
                borderLeftColor: session.leading_team.color,
                background: `linear-gradient(90deg, color-mix(in srgb, ${session.leading_team.color} 45%, #050a22), rgba(5,10,34,0.65))`,
              }}
            >
              <TeamShield
                shortCode={session.leading_team.short_code}
                color={session.leading_team.color}
                size={42}
              />
              <div className="min-w-0">
                <small className="block text-[11px] font-semibold uppercase tracking-wider text-[#c6d2f3]">
                  LEADING BIDDER &middot; PADDLE {session.leading_team.paddle_number}
                </small>
                <b className="font-display block text-2xl font-bold uppercase leading-none tracking-wide">
                  {session.leading_team.name}
                </b>
                <small className="text-xs text-[#c6d2f3]">
                  Purse after this bid: {formatRs(session.leading_team.remaining_purse - session.current_bid)}
                </small>
              </div>
            </div>
          ) : (
            <div className="clip-leader flex items-center gap-3 border-l-[5px] border-slate-600 bg-white/[0.04] px-3.5 py-3">
              <div>
                <small className="block text-[11px] font-semibold uppercase tracking-wider text-[#9fb0dd]">
                  LEADING BIDDER
                </small>
                <b className="font-display block text-2xl font-bold uppercase leading-none text-[#9fb0dd]">
                  Awaiting first bid
                </b>
              </div>
            </div>
          )}

          {/* Callout + Timer Bar */}
          <div className="flex items-baseline justify-between gap-2">
            <div className={`font-display text-2xl sm:text-3xl font-extrabold tracking-[0.14em] uppercase ${phaseClass}`}>
              {phaseText}
            </div>
            {session.status === "live" && (
              <span className="font-display text-xl font-bold text-[#9fb0dd]">
                {session.countdown_remaining}s
              </span>
            )}
          </div>

          <div className="clip-leader relative h-2.5 bg-white/10">
            <div
              className="absolute inset-y-0 left-0 bg-gradient-to-r from-[#38bdf8] to-[#f2b84b] transition-all duration-1000 linear"
              style={{ width: `${timerPercent}%` }}
            />
          </div>

          {/* Bid Ladder */}
          <div className="flex flex-col gap-1 text-[13px]">
            {bid_ladder.length > 0 ? (
              bid_ladder.slice(0, 4).map((b, idx) => (
                <div
                  key={b.id}
                  className={`flex items-center gap-2.5 px-2.5 py-1 ${
                    idx === 0 ? "bg-[#f2b84b]/15" : "bg-white/[0.05]"
                  }`}
                >
                  <TeamShield shortCode={b.team_short_code} color={b.team_color} size={20} />
                  <span className="truncate">{b.team_name}</span>
                  <em className="font-display ml-auto text-base font-bold not-italic text-white">
                    {formatRs(b.amount)}
                  </em>
                </div>
              ))
            ) : (
              <div className="bg-white/[0.05] px-2.5 py-1.5 text-[#9fb0dd]">
                Bid ladder will appear here
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Team Purse Strip */}
      <div
        className="grid gap-px border-t border-white/10 bg-white/10"
        style={{
          gridTemplateColumns: `repeat(${Math.min(5, Math.max(2, teams.length))}, minmax(0, 1fr))`,
        }}
      >
        {teams.map((t) => {
          const dimmed = session.status === "live" && !t.eligible && !t.is_leading;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setDrawerTeamId(t.id);
                setDrawerPickMode(false);
              }}
              className={`text-left px-2.5 py-2.5 transition-colors border-b-[3px] cursor-pointer min-w-0 ${
                t.is_leading
                  ? "bg-white/15 ring-1 ring-inset"
                  : "bg-[#050a22]/90 hover:bg-[#142264]/90"
              } ${dimmed ? "opacity-45" : ""}`}
              style={{
                borderBottomColor: t.color,
                boxShadow: t.is_leading ? `inset 0 0 0 1px ${t.color}` : undefined,
              }}
            >
              <div className="flex items-center gap-2">
                <TeamShield shortCode={t.short_code} color={t.color} size={30} />
                <div className="min-w-0">
                  <b className="font-display block truncate text-[13px] font-bold tracking-wider text-white">
                    {t.name}
                  </b>
                  <span className="font-display block text-lg font-bold leading-none text-[#f2b84b]">
                    {formatRs(t.remaining_purse)}
                  </span>
                </div>
              </div>

              <div className="mt-1.5 flex items-center gap-1">
                {Array.from({ length: t.max_squad_size }, (_, idx) => (
                  <i
                    key={idx}
                    className="h-1 w-2.5"
                    style={{
                      backgroundColor: idx < t.squad_count ? t.color : "rgba(255,255,255,0.2)",
                    }}
                  />
                ))}
                {league.icon_players_per_team > 0 && (
                  <span
                    className={`ml-auto px-1.5 py-0.5 text-[9px] font-bold ${
                      t.icon_count >= league.icon_players_per_team
                        ? "bg-[#f2b84b] text-[#1a1405]"
                        : "bg-slate-700 text-slate-300"
                    }`}
                  >
                    ICON {t.icon_count}/{league.icon_players_per_team}
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* Live Auction Ticker */}
      <div className="flex items-stretch overflow-hidden border-t border-white/10 bg-[#030717]">
        <b className="clip-ticker-tag z-10 bg-[#f2b84b] px-3 py-2 pr-4 font-display text-sm font-extrabold tracking-[0.14em] text-[#1a1405]">
          LATEST
        </b>
        <div className="flex flex-1 items-center overflow-hidden whitespace-nowrap">
          <div className="marquee-track text-[13px] text-[#cfd9f5]">
            {(logs.length > 0
              ? logs.slice(0, 8).map((l) => `${l.event_type}: ${l.message}`).join("   ◆   ")
              : `Welcome to ${league.name} ${league.season}`) +
              `   ◆   ${teams.length} teams · ${formatRs(league.team_purse)} purse · base price ${formatRs(
                league.base_price
              )} · ${league.icon_players_per_team} icon players/team` +
              (session.highest_bid_amount > 0
                ? `   ◆   Highest bid so far: ${formatRs(session.highest_bid_amount)}`
                : "")}
          </div>
        </div>
      </div>

      {/* SOLD / UNSOLD / COMPLETE Overlay */}
      {showOverlay && session.last_event && (
        <div
          onClick={() => {
            if (session.last_event?.kind !== "COMPLETE") {
              setOverlayDismissedKey(eventKey);
            }
          }}
          className="absolute inset-0 z-20 grid place-items-center bg-[#030717]/90 p-5 cursor-pointer"
        >
          {(session.last_event.kind === "SOLD" || session.last_event.kind === "COMPLETE") && (
            <ConfettiBurst color={session.last_event.team_color || "#f2b84b"} />
          )}

          {session.last_event.kind === "COMPLETE" ? (
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative z-10 w-full max-w-xl p-4 cursor-default"
            >
              <div className="font-display text-5xl sm:text-6xl font-extrabold tracking-wider text-[#f2b84b]">
                AUCTION COMPLETE
              </div>
              <div className="mt-1.5 text-sm text-[#c6d2f3]">
                {session.sold_count} players placed &middot; {session.unsold_count} unsold &middot;{" "}
                {formatRs(session.total_spent)} total spend
                {league.icon_selection_mode === "A" && canPickIcons
                  ? " · Icon selection is now open in team drawers"
                  : ""}
              </div>

              <div className="mt-4 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#9fb0dd]">
                Top Buys
              </div>
              <div className="mt-1.5 divide-y divide-white/10">
                {top_buys.slice(0, 4).map((tb, idx) => (
                  <div key={tb.id} className="flex items-center gap-3 py-2">
                    <b className="font-display w-6 text-2xl font-extrabold text-[#f2b84b]">
                      {idx + 1}
                    </b>
                    <TeamShield shortCode={tb.team_short_code} color={tb.team_color} size={26} />
                    <span className="flex-1 font-medium text-white">{tb.full_name}</span>
                    <b className="font-display text-xl font-bold text-[#f2b84b]">
                      {formatRs(tb.sold_price)}
                    </b>
                  </div>
                ))}
              </div>

              <div className="mt-5 flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => setOverlayDismissedKey(eventKey)}
                  className="bg-[#e8a92c] px-4 py-2 text-xs font-bold uppercase tracking-wider text-[#1a1405] cursor-pointer"
                >
                  Continue
                </button>
                {onReauction && session.unsold_count > 0 && (
                  <button
                    type="button"
                    onClick={onReauction}
                    className="border border-white/25 bg-white/10 px-4 py-2 text-xs font-bold uppercase tracking-wider text-white cursor-pointer"
                  >
                    Re-auction Unsold ({session.unsold_count})
                  </button>
                )}
                {onOpenReport && (
                  <button
                    type="button"
                    onClick={onOpenReport}
                    className="border border-[#f2b84b]/60 px-4 py-2 text-xs font-bold uppercase tracking-wider text-[#f2b84b] cursor-pointer"
                  >
                    View Auction Report
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="relative z-10 flex flex-wrap items-center justify-center gap-7 p-4">
              <PlayerPortrait
                photoUrl={session.last_event.player_photo}
                playerNumber={session.last_event.player_number}
                name={session.last_event.player_name}
                borderColor={session.last_event.team_color || "#a3b1c9"}
                className="w-[180px] sm:w-[210px]"
              />
              <div>
                <div className="text-sm font-semibold uppercase tracking-[0.2em] text-white">
                  {session.last_event.player_name}
                </div>
                <div
                  className="font-display animate-stamp-pop text-7xl sm:text-9xl font-extrabold leading-[0.86] tracking-wider"
                  style={{
                    color: session.last_event.team_color || "#a3b1c9",
                    textShadow: `0 0 42px color-mix(in srgb, ${
                      session.last_event.team_color || "#a3b1c9"
                    } 55%, transparent)`,
                  }}
                >
                  {session.last_event.kind}
                </div>
                {session.last_event.kind === "SOLD" ? (
                  <>
                    <div className="font-display mt-2 text-3xl font-bold uppercase tracking-wider text-white">
                      {session.last_event.team_name}
                    </div>
                    <div className="font-display text-5xl sm:text-6xl font-extrabold leading-none text-[#f2b84b]">
                      {formatRs(session.last_event.price || 0)}
                    </div>
                    <div className="mt-1 text-sm text-[#c6d2f3]">
                      {session.last_event.base_multiple}x base price
                    </div>
                    {session.last_event.is_record && (
                      <div className="font-display mt-2.5 inline-block bg-[#f2b84b] px-3.5 py-1 text-sm font-extrabold tracking-widest text-[#1a1405] animate-pulse-live">
                        NEW HIGHEST BID OF THE AUCTION
                      </div>
                    )}
                  </>
                ) : (
                  <div className="font-display mt-2 text-3xl font-bold uppercase tracking-wider text-[#9fb0dd]">
                    Returns to the pool
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Squad / Icon Drawer */}
      {drawerTeam && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute inset-y-0 right-0 z-30 w-[min(370px,92%)] overflow-y-auto border-l-2 bg-[#070e2c] p-4 shadow-2xl"
          style={{ borderLeftColor: drawerTeam.color }}
        >
          <div className="mb-3 flex items-center gap-3">
            <TeamShield shortCode={drawerTeam.short_code} color={drawerTeam.color} size={48} />
            <div>
              <div className="font-display text-2xl font-extrabold uppercase leading-none text-white">
                {drawerTeam.name}
              </div>
              <div className="text-xs text-[#9fb0dd]">
                Paddle {drawerTeam.paddle_number} &middot; {drawerTeam.owner_name || "Franchise"}
              </div>
            </div>
          </div>

          <div className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#9fb0dd]">
            Purse left
          </div>
          <div className="font-display text-4xl font-extrabold text-[#f2b84b]">
            {formatRs(drawerTeam.remaining_purse)}
          </div>
          <div className="mt-1 text-xs text-[#c6d2f3]">
            Icon reserve held: <b className="text-[#f2b84b]">{formatRs(drawerTeam.icon_reserve_held)}</b>{" "}
            &middot; Max bid now: <b className="text-[#f2b84b]">{formatRs(drawerTeam.max_bid_allowed)}</b>
          </div>

          {drawerPickMode && canTeamPickIcons(drawerTeam) ? (
            <div className="mt-4">
              <div className="mb-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#9fb0dd]">
                Choose icon player ({drawerTeam.icon_count}/{league.icon_players_per_team} chosen,{" "}
                {formatRs(league.min_icon_price)} min)
              </div>
              <div className="divide-y divide-white/10">
                {(league.icon_selection_mode === "B"
                  ? poolCandidates.map((p) => ({
                      id: p.id,
                      full_name: p.full_name,
                      photo_url: null as string | null,
                      playing_role: p.playing_role,
                    }))
                  : drawerTeam.squad.filter((p) => p.auction_status === "sold")
                ).map((cand) => (
                  <div key={cand.id} className="flex items-center gap-2.5 py-2">
                    <PlayerPortrait photoUrl={cand.photo_url} className="w-9" />
                    <div className="min-w-0 flex-1">
                      <b className="block truncate text-sm text-white">{cand.full_name}</b>
                      <span className="text-[11px] text-[#9fb0dd]">{cand.playing_role}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onAssignIcon?.(drawerTeam.id, cand.id)}
                      className="bg-[#e8a92c] px-2.5 py-1.5 text-xs font-bold text-[#1a1405] cursor-pointer"
                    >
                      Make Icon
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="mt-4">
              <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#9fb0dd]">
                Squad {drawerTeam.squad_count}/{drawerTeam.max_squad_size}
              </div>
              {drawerTeam.squad.length > 0 ? (
                <div className="divide-y divide-white/10">
                  {drawerTeam.squad.map((p) => (
                    <div key={p.id} className="flex items-center gap-2.5 py-2">
                      <PlayerPortrait photoUrl={p.photo_url} className="w-9" />
                      <div className="min-w-0 flex-1">
                        <b className="block truncate text-sm text-white">{p.full_name}</b>
                        <span className="text-[11px] text-[#9fb0dd]">{p.playing_role}</span>
                      </div>
                      {p.auction_status === "icon" && (
                        <span className="bg-[#f2b84b] px-1.5 py-0.5 text-[10px] font-extrabold text-[#1a1405]">
                          ICON
                        </span>
                      )}
                      <b className="font-display text-base font-bold text-[#f2b84b]">
                        {formatRs(p.sold_price)}
                      </b>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="py-2 text-xs text-[#9fb0dd]">No players purchased yet.</div>
              )}

              {canTeamPickIcons(drawerTeam) && (
                <button
                  type="button"
                  onClick={() => setDrawerPickMode(true)}
                  className="mt-3 w-full bg-[#e8a92c] px-3 py-2 text-xs font-bold uppercase tracking-wider text-[#1a1405] cursor-pointer"
                >
                  Pick Icon Players
                </button>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={() => setDrawerTeamId(null)}
            className="mt-4 w-full border border-white/20 bg-white/10 px-3 py-2 text-xs font-semibold text-white hover:bg-white/15 cursor-pointer"
          >
            Close
          </button>
        </div>
      )}
    </div>
  );
}
