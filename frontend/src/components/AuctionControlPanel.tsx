import { useState } from "react";
import {
  Play,
  Pause,
  SkipForward,
  SkipBack,
  Undo2,
  RotateCcw,
  Volume2,
  VolumeX,
  Maximize2,
  Upload,
  FileText,
} from "lucide-react";
import type { AuctionSnapshot, Player } from "../types";
import { formatRs } from "../utils/format";
import { downloadPlayerResumePdf } from "../utils/pdfExport";
import { TeamShield } from "./TeamShield";

interface AuctionControlPanelProps {
  snapshot: AuctionSnapshot;
  busy: boolean;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onFullscreen: () => void;
  onStart: () => void;
  onPauseResume: () => void;
  onNext: () => void;
  onPrevious: () => void;
  onSkip: () => void;
  onPlaceBid: (teamId: number) => void;
  onUndo: () => void;
  onSold: () => void;
  onUnsold: () => void;
  onReauction: () => void;
  onAssignIcon: (teamId: number, playerId: number) => void;
  onToggleAccelerated: () => void;
  onToggleAutoNext: () => void;
  onSwitchIconMode: (mode: "A" | "B") => void;
  onUploadCurrentPhoto: (file: File) => void;
  onResetDemo: () => void;
}

export function AuctionControlPanel({
  snapshot,
  busy,
  soundEnabled,
  onToggleSound,
  onFullscreen,
  onStart,
  onPauseResume,
  onNext,
  onPrevious,
  onSkip,
  onPlaceBid,
  onUndo,
  onSold,
  onUnsold,
  onReauction,
  onAssignIcon,
  onToggleAccelerated,
  onToggleAutoNext,
  onSwitchIconMode,
  onUploadCurrentPhoto,
  onResetDemo,
}: AuctionControlPanelProps) {
  const { league, session, teams, order_of_play, logs, current_player } = snapshot;
  const [confirmAction, setConfirmAction] = useState<null | { label: string; run: () => void }>(null);
  const [iconPickerTeamId, setIconPickerTeamId] = useState<number | null>(null);

  const isStarted = session.status !== "not_started";
  const isDone = session.status === "completed";
  const isLive = session.status === "live";
  const isPaused = session.status === "paused";
  const isActivePlayer = isLive || isPaused;

  const iconPickerTeam = teams.find((t) => t.id === iconPickerTeamId) || null;
  const poolCandidates = order_of_play.filter((p) => p.auction_status === "pool");

  const canPickIcon = (iconCount: number) =>
    iconCount < league.icon_players_per_team &&
    (league.icon_selection_mode === "B" ? session.status === "not_started" : session.status === "completed");

  return (
    <div className="rounded-xl border border-[#D8DDE8] bg-white p-4 sm:p-5 shadow-xs">
      <div className="grid grid-cols-1 lg:grid-cols-[1.35fr_1fr] gap-6">
        {/* Left Controls */}
        <div className="space-y-4">
          <div>
            <h4 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">
              Auction Flow
            </h4>
            <div className="flex flex-wrap gap-2">
              {isDone ? (
                <button
                  type="button"
                  disabled={busy || session.unsold_count === 0}
                  onClick={onReauction}
                  className="rounded-lg bg-[#e8a92c] px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-[#1a1405] disabled:opacity-40 cursor-pointer"
                >
                  Re-auction Unsold ({session.unsold_count})
                </button>
              ) : isStarted ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={onNext}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#e8a92c] px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-[#1a1405] disabled:opacity-40 cursor-pointer"
                >
                  <SkipForward className="h-4 w-4" />
                  Next Player
                </button>
              ) : (
                <button
                  type="button"
                  disabled={busy}
                  onClick={onStart}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#e8a92c] px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-[#1a1405] disabled:opacity-40 cursor-pointer"
                >
                  <Play className="h-4 w-4" />
                  Start Auction
                </button>
              )}

              <button
                type="button"
                disabled={busy || !isActivePlayer}
                onClick={onPauseResume}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8DDE8] bg-[#F3F5F9] px-3.5 py-2.5 text-xs font-bold text-slate-800 disabled:opacity-40 cursor-pointer"
              >
                {isPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
                {isPaused ? "Resume" : "Pause"}
              </button>

              <button
                type="button"
                disabled={busy || !isActivePlayer || snapshot.bid_ladder.length === 0}
                onClick={() =>
                  setConfirmAction({
                    label: "Undo the latest bid on this player?",
                    run: onUndo,
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8DDE8] bg-[#F3F5F9] px-3.5 py-2.5 text-xs font-bold text-slate-800 disabled:opacity-40 cursor-pointer"
              >
                <Undo2 className="h-3.5 w-3.5" />
                Undo Bid
              </button>

              <button
                type="button"
                disabled={busy || !isStarted || isDone || session.queue_index === 0}
                onClick={onPrevious}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8DDE8] bg-[#F3F5F9] px-3.5 py-2.5 text-xs font-bold text-slate-800 disabled:opacity-40 cursor-pointer"
              >
                <SkipBack className="h-3.5 w-3.5" />
                Prev (Safe)
              </button>

              <button
                type="button"
                disabled={busy || !isStarted || isDone}
                onClick={() =>
                  setConfirmAction({
                    label: "Skip current player and mark as UNSOLD?",
                    run: onSkip,
                  })
                }
                className="rounded-lg border border-[#D8DDE8] bg-[#F3F5F9] px-3.5 py-2.5 text-xs font-bold text-slate-800 disabled:opacity-40 cursor-pointer"
              >
                Skip Player
              </button>
            </div>
          </div>

          {/* Team Bidding Paddles */}
          <div>
            <h4 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">
              Bidding Paddles (Tap or press 1–{Math.min(9, teams.length)})
            </h4>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2">
              {teams.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  disabled={busy || !t.eligible}
                  onClick={() => onPlaceBid(t.id)}
                  className="flex items-center gap-2 rounded-lg border border-[#D8DDE8] border-t-[3px] bg-[#F3F5F9] p-2.5 text-left hover:border-slate-400 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  style={{ borderTopColor: t.color }}
                >
                  <TeamShield shortCode={t.short_code} color={t.color} size={26} />
                  <div className="min-w-0">
                    <b className="block truncate text-xs font-bold text-slate-900">{t.name}</b>
                    <span className="block text-[11px] font-semibold text-[#0F8A5F]">
                      {t.is_leading
                        ? "Leading"
                        : t.eligible
                        ? formatRs(session.next_bid)
                        : isLive
                        ? `Max ${formatRs(t.max_bid_allowed)}`
                        : "—"}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Hammer */}
          <div>
            <h4 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">
              Hammer Decision
            </h4>
            <div className="flex gap-2.5">
              <button
                type="button"
                disabled={busy || !isActivePlayer || !session.leading_team}
                onClick={onSold}
                className="flex-1 rounded-lg bg-[#0F8A5F] py-3.5 text-sm font-extrabold uppercase tracking-wider text-white disabled:opacity-40 cursor-pointer"
              >
                SOLD
              </button>
              <button
                type="button"
                disabled={busy || !isActivePlayer}
                onClick={() =>
                  setConfirmAction({
                    label: `Mark ${current_player?.full_name || "player"} as UNSOLD?`,
                    run: onUnsold,
                  })
                }
                className="flex-1 rounded-lg bg-[#C93A40] py-3.5 text-sm font-extrabold uppercase tracking-wider text-white disabled:opacity-40 cursor-pointer"
              >
                UNSOLD
              </button>
            </div>
          </div>

          {/* Icon Players Section */}
          {league.icon_players_per_team > 0 && (
            <div>
              <h4 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                Icon Players &middot; {league.icon_players_per_team} per team,{" "}
                {formatRs(league.min_icon_price)} min{" "}
                {league.reserve_icon_purse
                  ? `(${formatRs(league.icon_players_per_team * league.min_icon_price)} reserved)`
                  : ""}
              </h4>
              <div className="mb-2 flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busy || isStarted}
                  onClick={() => onSwitchIconMode("B")}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-bold cursor-pointer disabled:opacity-45 ${
                    league.icon_selection_mode === "B"
                      ? "border-[#0F8A5F] text-[#0F8A5F] bg-emerald-50"
                      : "border-[#D8DDE8] bg-[#F3F5F9] text-slate-700"
                  }`}
                >
                  Select Before Auction
                </button>
                <button
                  type="button"
                  disabled={busy || isStarted}
                  onClick={() => onSwitchIconMode("A")}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-bold cursor-pointer disabled:opacity-45 ${
                    league.icon_selection_mode === "A"
                      ? "border-[#0F8A5F] text-[#0F8A5F] bg-emerald-50"
                      : "border-[#D8DDE8] bg-[#F3F5F9] text-slate-700"
                  }`}
                >
                  Select After Auction
                </button>
              </div>

              <div className="space-y-1.5">
                {teams.map((t) => {
                  const icons = t.squad.filter((p) => p.auction_status === "icon");
                  return (
                    <div
                      key={t.id}
                      className="flex flex-wrap items-center gap-2.5 rounded-lg border border-[#D8DDE8] border-l-4 bg-[#F3F5F9] px-3 py-2 text-xs"
                      style={{ borderLeftColor: t.color }}
                    >
                      <TeamShield shortCode={t.short_code} color={t.color} size={22} />
                      <b className="w-24 truncate text-slate-900">{t.name}</b>
                      <div className="flex flex-1 flex-wrap gap-1.5">
                        {Array.from({ length: league.icon_players_per_team }, (_, j) =>
                          icons[j] ? (
                            <span
                              key={j}
                              className="rounded-full border border-[#e8a92c] bg-white px-2.5 py-0.5 font-semibold text-slate-900"
                            >
                              {icons[j].full_name}{" "}
                              <em className="not-italic text-slate-500">
                                {formatRs(icons[j].sold_price)}
                              </em>
                            </span>
                          ) : (
                            <span
                              key={j}
                              className="rounded-full border border-slate-300 px-2.5 py-0.5 text-slate-400"
                            >
                              Slot {j + 1} empty
                            </span>
                          )
                        )}
                      </div>
                      <button
                        type="button"
                        disabled={busy || !canPickIcon(t.icon_count)}
                        onClick={() => setIconPickerTeamId(t.id)}
                        className="rounded-md border border-[#D8DDE8] bg-white px-2.5 py-1 font-bold text-slate-800 disabled:opacity-40 cursor-pointer"
                      >
                        Pick Icons
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Settings */}
          <div>
            <h4 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">
              Control Settings
            </h4>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={onToggleAccelerated}
                className={`rounded-lg border px-3 py-2 text-xs font-bold cursor-pointer ${
                  session.accelerated_mode
                    ? "border-[#0F8A5F] text-[#0F8A5F] bg-emerald-50"
                    : "border-[#D8DDE8] bg-[#F3F5F9] text-slate-700"
                }`}
              >
                Accelerated Round
              </button>
              <button
                type="button"
                onClick={onToggleAutoNext}
                className={`rounded-lg border px-3 py-2 text-xs font-bold cursor-pointer ${
                  session.auto_next
                    ? "border-[#0F8A5F] text-[#0F8A5F] bg-emerald-50"
                    : "border-[#D8DDE8] bg-[#F3F5F9] text-slate-700"
                }`}
              >
                Auto Next
              </button>
              <button
                type="button"
                onClick={onToggleSound}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-bold cursor-pointer ${
                  soundEnabled
                    ? "border-[#0F8A5F] text-[#0F8A5F] bg-emerald-50"
                    : "border-[#D8DDE8] bg-[#F3F5F9] text-slate-700"
                }`}
              >
                {soundEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
                Sound
              </button>
              <button
                type="button"
                onClick={onFullscreen}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8DDE8] bg-[#F3F5F9] px-3 py-2 text-xs font-bold text-slate-700 cursor-pointer"
              >
                <Maximize2 className="h-3.5 w-3.5" />
                Fullscreen
              </button>
              {current_player && (
                <label className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8DDE8] bg-[#F3F5F9] px-3 py-2 text-xs font-bold text-slate-700 cursor-pointer">
                  <Upload className="h-3.5 w-3.5" />
                  Photo: {current_player.full_name}
                  <input
                    type="file"
                    accept="image/*"
                    hidden
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) onUploadCurrentPhoto(f);
                      e.target.value = "";
                    }}
                  />
                </label>
              )}
              <button
                type="button"
                onClick={() =>
                  setConfirmAction({
                    label: "Reset this auction back to the initial player pool and full team purses?",
                    run: onResetDemo,
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-700 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset Auction
              </button>
            </div>
          </div>

          <div className="text-xs text-slate-500">
            Shortcuts:{" "}
            {[
              ["S", "Sold"],
              ["U", "Unsold"],
              ["N", "Next"],
              ["P", "Pause/Resume"],
              ["Z", "Undo"],
              [`1–${Math.min(9, teams.length)}`, "Team bid"],
            ].map(([k, lbl]) => (
              <span key={k} className="mr-2.5 inline-block">
                <kbd className="rounded border border-slate-300 border-b-2 bg-[#F3F5F9] px-1.5 py-0.5 text-[10px] font-semibold text-slate-800">
                  {k}
                </kbd>{" "}
                {lbl}
              </span>
            ))}
          </div>
        </div>

        {/* Right: Order of Play & Auction Log */}
        <div className="space-y-4">
          <div>
            <h4 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">
              Order of Play ({order_of_play.length})
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 max-h-56 overflow-y-auto pr-1">
              {order_of_play.map((p) => {
                const borderClass =
                  p.auction_status === "sold" || p.auction_status === "icon"
                    ? "border-l-[#0F8A5F]"
                    : p.auction_status === "unsold"
                    ? "border-l-[#C93A40] opacity-70"
                    : p.is_current
                    ? "border-l-[#e8a92c] font-bold bg-amber-50"
                    : "border-l-slate-300";
                const statusLabel =
                  p.auction_status === "icon"
                    ? `ICON ${p.team_short_code} ${formatRs(p.sold_price)}`
                    : p.auction_status === "sold"
                    ? `${p.team_short_code} ${formatRs(p.sold_price)}`
                    : p.auction_status === "unsold"
                    ? "Unsold"
                    : p.is_current
                    ? "LIVE"
                    : formatRs(p.base_price);
                return (
                  <div
                    key={p.id}
                    className={`flex items-center justify-between gap-2 bg-[#F3F5F9] px-2.5 py-1.5 text-xs border-l-[3px] ${borderClass}`}
                  >
                    <span className="truncate">
                      {p.player_number}. {p.full_name}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="font-semibold text-slate-700">{statusLabel}</span>
                      <button
                        type="button"
                        onClick={() => downloadPlayerResumePdf(p as unknown as Player)}
                        title={`Download ${p.full_name} Career Resume PDF`}
                        className="text-slate-500 hover:text-[#070F33] cursor-pointer"
                      >
                        <FileText className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div>
            <h4 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">
              Auction Log
            </h4>
            <div className="max-h-44 overflow-y-auto divide-y divide-[#D8DDE8] text-xs text-slate-600">
              {logs.length > 0 ? (
                logs.slice(0, 15).map((l) => (
                  <div key={l.id} className="py-1.5">
                    <b className="mr-1.5 text-[#070F33]">{l.event_type}</b>
                    <span>{l.message}</span>
                  </div>
                ))
              ) : (
                <div className="py-2 text-slate-400">No auction activity yet.</div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Confirmation Modal for Destructive/Hammer Actions */}
      {confirmAction && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/60 p-4">
          <div className="w-full max-w-sm rounded-xl border border-[#D8DDE8] bg-white p-5 shadow-xl">
            <h3 className="font-display text-2xl font-bold uppercase text-[#070F33]">
              Confirm Action
            </h3>
            <p className="mt-2 text-sm text-slate-600">{confirmAction.label}</p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                className="rounded-lg border border-[#D8DDE8] px-4 py-2 text-xs font-bold text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const fn = confirmAction.run;
                  setConfirmAction(null);
                  fn();
                }}
                className="rounded-lg bg-[#070F33] px-4 py-2 text-xs font-bold uppercase tracking-wider text-[#F2B84B] cursor-pointer"
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Icon Picker Modal */}
      {iconPickerTeam && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/60 p-4">
          <div className="w-full max-w-md rounded-xl border border-[#D8DDE8] bg-white p-5 shadow-xl">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <TeamShield
                  shortCode={iconPickerTeam.short_code}
                  color={iconPickerTeam.color}
                  size={34}
                />
                <div>
                  <h3 className="font-display text-2xl font-bold uppercase leading-none text-[#070F33]">
                    {iconPickerTeam.name} &middot; Icon Selection
                  </h3>
                  <p className="text-xs text-slate-500">
                    {iconPickerTeam.icon_count}/{league.icon_players_per_team} selected ·{" "}
                    {formatRs(league.min_icon_price)} minimum
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-4 max-h-72 overflow-y-auto divide-y divide-[#D8DDE8]">
              {(league.icon_selection_mode === "B"
                ? poolCandidates.map((p) => ({
                    id: p.id,
                    full_name: p.full_name,
                    playing_role: p.playing_role,
                    sold_price: league.min_icon_price,
                  }))
                : iconPickerTeam.squad.filter((p) => p.auction_status === "sold")
              ).map((cand) => (
                <div key={cand.id} className="flex items-center justify-between gap-2 py-2.5">
                  <div>
                    <b className="block text-sm text-slate-900">{cand.full_name}</b>
                    <span className="text-xs text-slate-500">{cand.playing_role}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onAssignIcon(iconPickerTeam.id, cand.id);
                      setIconPickerTeamId(null);
                    }}
                    className="rounded-lg bg-[#e8a92c] px-3 py-1.5 text-xs font-bold text-[#1a1405] cursor-pointer"
                  >
                    Assign Icon
                  </button>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setIconPickerTeamId(null)}
              className="mt-4 w-full rounded-lg border border-[#D8DDE8] py-2 text-xs font-bold text-slate-700 cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
