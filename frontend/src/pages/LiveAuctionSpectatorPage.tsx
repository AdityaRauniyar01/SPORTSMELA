import { useRef } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Maximize2, Radio, SlidersHorizontal, FileBarChart2 } from "lucide-react";
import { BroadcastStage } from "../components/BroadcastStage";
import { TeamShield } from "../components/TeamShield";
import { useAuth } from "../context/AuthContext";
import { useAuctionStream } from "../hooks/useAuctionStream";
import type { Player } from "../types";
import { formatRs } from "../utils/format";
import { downloadPlayerResumePdf } from "../utils/pdfExport";

export function LiveAuctionSpectatorPage() {
  const { leagueId } = useParams();
  const id = Number(leagueId || 1);
  const navigate = useNavigate();
  const { user } = useAuth();
  const stageRef = useRef<HTMLDivElement | null>(null);
  const { snapshot, loading, error, wsConnected } = useAuctionStream(id);

  const canControl =
    user && ["super_admin", "league_organiser", "auctioneer"].includes(user.role);

  const toggleFullscreen = () => {
    const el = stageRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else {
      el.requestFullscreen().catch(() => {});
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-12 text-center text-sm text-slate-600">
        Connecting to live auction feed...
      </div>
    );
  }

  if (error || !snapshot) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12">
        <div className="rounded-xl border border-red-200 bg-white p-6 text-center">
          <h2 className="font-display text-2xl font-bold text-slate-900">
            Unable to load live auction
          </h2>
          <p className="mt-1 text-sm text-red-600">{error || "League not found."}</p>
          <Link
            to="/auctions"
            className="mt-4 inline-block bg-[#070F33] px-4 py-2 text-xs font-bold uppercase text-[#F2B84B]"
          >
            Back to Live Auctions
          </Link>
        </div>
      </div>
    );
  }

  const soldList = snapshot.order_of_play.filter(
    (p) => p.auction_status === "sold" || p.auction_status === "icon"
  );

  return (
    <div className="mx-auto max-w-[1320px] px-3 sm:px-6 py-5 space-y-5">
      {/* Top Broadcast Utility Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span
            className={`inline-flex items-center gap-1.5 border px-2.5 py-1 text-xs font-bold uppercase tracking-wider ${
              wsConnected
                ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                : "border-amber-300 bg-amber-50 text-amber-800"
            }`}
          >
            <Radio className="h-3.5 w-3.5" />
            {wsConnected ? "Live Sync Connected" : "Reconnecting Feed..."}
          </span>
          <span className="text-xs font-medium text-slate-600">
            Public Spectator Broadcast &middot; {snapshot.league.location}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleFullscreen}
            className="inline-flex items-center gap-1.5 border border-[#D8DDE8] bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <Maximize2 className="h-3.5 w-3.5" />
            Fullscreen Stage
          </button>
          <Link
            to={`/leagues/${id}/reports`}
            className="inline-flex items-center gap-1.5 border border-[#D8DDE8] bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <FileBarChart2 className="h-3.5 w-3.5" />
            Results &amp; Report
          </Link>
          {canControl && (
            <Link
              to={`/auctions/${id}/control`}
              className="inline-flex items-center gap-1.5 bg-[#070F33] px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider text-[#F2B84B]"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Open Control Room
            </Link>
          )}
        </div>
      </div>

      {/* Main Broadcast Stage */}
      <BroadcastStage
        snapshot={snapshot}
        stageRef={stageRef}
        onOpenReport={() => navigate(`/leagues/${id}/reports`)}
      />

      {/* Spectator Lower Deck: Purchase History + Team Squads */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="rounded-xl border border-[#D8DDE8] bg-white p-5">
          <div className="flex items-center justify-between border-b border-[#D8DDE8] pb-3">
            <h2 className="font-display text-2xl font-bold uppercase tracking-wide text-[#070F33]">
              Player Purchase Feed ({soldList.length})
            </h2>
            <span className="text-xs font-semibold text-slate-500">
              Total Spend: {formatRs(snapshot.session.total_spent)}
            </span>
          </div>
          {soldList.length > 0 ? (
            <div className="mt-3 divide-y divide-[#D8DDE8] max-h-80 overflow-y-auto">
              {soldList.map((p) => (
                <div key={p.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-6 text-xs font-bold text-slate-400">#{p.player_number}</span>
                    <div className="min-w-0">
                      <b className="block truncate text-slate-900">{p.full_name}</b>
                      <span className="text-xs text-slate-500">{p.playing_role}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0">
                    {p.team_short_code && (
                      <TeamShield
                        shortCode={p.team_short_code}
                        color={p.team_color || "#f2b84b"}
                        size={24}
                      />
                    )}
                    {p.auction_status === "icon" && (
                      <span className="bg-[#F2B84B] px-1.5 py-0.5 text-[10px] font-extrabold text-[#1a1405]">
                        ICON
                      </span>
                    )}
                    <b className="font-display text-lg font-bold text-[#070F33]">
                      {formatRs(p.sold_price)}
                    </b>
                    <button
                      type="button"
                      onClick={() => downloadPlayerResumePdf(p as unknown as Player)}
                      className="border border-[#D8DDE8] px-1.5 py-0.5 text-[10px] font-bold text-[#0B1A55] hover:bg-slate-50 cursor-pointer"
                      title="Download Career Resume PDF"
                    >
                      PDF
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-4 text-sm text-slate-500">
              No players have been sold yet. Watch live updates here as the hammer falls.
            </p>
          )}
        </section>

        <section className="rounded-xl border border-[#D8DDE8] bg-white p-5">
          <div className="flex items-center justify-between border-b border-[#D8DDE8] pb-3">
            <h2 className="font-display text-2xl font-bold uppercase tracking-wide text-[#070F33]">
              Team Squads &amp; Purses
            </h2>
            <span className="text-xs text-slate-500">Click any team above for reserve details</span>
          </div>
          <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-80 overflow-y-auto">
            {snapshot.teams.map((t) => (
              <div
                key={t.id}
                className="rounded-lg border border-[#D8DDE8] border-l-4 bg-[#F3F5F9] p-3"
                style={{ borderLeftColor: t.color }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <TeamShield shortCode={t.short_code} color={t.color} size={26} />
                    <div className="min-w-0">
                      <b className="block truncate text-sm text-slate-900">{t.name}</b>
                      <span className="text-[11px] text-slate-500">
                        Squad {t.squad_count}/{t.max_squad_size}
                      </span>
                    </div>
                  </div>
                  <b className="font-display text-lg font-bold text-[#0F8A5F]">
                    {formatRs(t.remaining_purse)}
                  </b>
                </div>
                {t.squad.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1">
                    {t.squad.map((sp) => (
                      <span
                        key={sp.id}
                        className="border border-[#D8DDE8] bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700"
                      >
                        {sp.full_name} ({formatRs(sp.sold_price)})
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
