import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Radio, SlidersHorizontal, Eye, Calendar, MapPin } from "lucide-react";
import { apiFetch } from "../api/client";
import { useAuth } from "../context/AuthContext";
import type { League } from "../types";
import { formatRs } from "../utils/format";

export function LiveAuctionsHubPage() {
  const { user } = useAuth();
  const [leagues, setLeagues] = useState<League[]>([]);
  const [loading, setLoading] = useState(true);

  const canControl =
    user && ["super_admin", "league_organiser", "auctioneer"].includes(user.role);

  useEffect(() => {
    apiFetch<League[]>("/leagues")
      .then(setLeagues)
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#D8DDE8] pb-4">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#C93A40]">
            Broadcast &amp; Control Center
          </span>
          <h1 className="font-display text-4xl font-extrabold uppercase text-[#070F33]">
            Live &amp; Upcoming Player Auctions
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Select a league to watch the real-time spectator broadcast or enter the auctioneer control room.
          </p>
        </div>
        {canControl && (
          <Link
            to="/leagues"
            className="bg-[#070F33] px-4 py-2 text-xs font-bold uppercase tracking-wider text-[#F2B84B]"
          >
            Create New League Auction
          </Link>
        )}
      </div>

      {loading ? (
        <div className="py-12 text-center text-sm text-slate-500">Loading auction rooms...</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {leagues.map((lg) => (
            <div
              key={lg.id}
              className="flex flex-col justify-between rounded-xl border border-[#D8DDE8] bg-white overflow-hidden"
            >
              <div>
                <div className="flex items-center justify-between bg-[#070F33] px-4 py-3 text-white">
                  <div>
                    <span className="font-display text-lg font-extrabold tracking-wider text-[#F2B84B]">
                      {lg.short_code}
                    </span>
                    <span className="ml-2 text-xs text-slate-300">{lg.season}</span>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                      lg.status === "live"
                        ? "bg-[#E11D48] text-white"
                        : lg.status === "completed"
                        ? "bg-emerald-600 text-white"
                        : "bg-white/15 text-[#F2B84B]"
                    }`}
                  >
                    {lg.status === "live" && <Radio className="h-3 w-3" />}
                    {lg.status}
                  </span>
                </div>

                <div className="p-4 space-y-3">
                  <div>
                    <h2 className="font-display text-2xl font-bold uppercase leading-tight text-[#070F33]">
                      {lg.name}
                    </h2>
                    <div className="mt-1 flex flex-wrap gap-3 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5" /> {lg.location || "India"}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5" /> {lg.auction_date} · {lg.auction_time}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 border-y border-[#D8DDE8] py-2.5 text-center">
                    <div>
                      <span className="block text-[10px] font-semibold uppercase text-slate-500">
                        Purse
                      </span>
                      <b className="font-display text-lg font-bold text-[#070F33]">
                        {formatRs(lg.team_purse)}
                      </b>
                    </div>
                    <div>
                      <span className="block text-[10px] font-semibold uppercase text-slate-500">
                        Teams
                      </span>
                      <b className="font-display text-lg font-bold text-[#070F33]">
                        {lg.team_count}
                      </b>
                    </div>
                    <div>
                      <span className="block text-[10px] font-semibold uppercase text-slate-500">
                        Players
                      </span>
                      <b className="font-display text-lg font-bold text-[#070F33]">
                        {lg.player_count}
                      </b>
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex gap-2 border-t border-[#D8DDE8] bg-[#F3F5F9] p-3">
                <Link
                  to={`/auctions/${lg.id}/live`}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 border border-[#D8DDE8] bg-white px-3 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50"
                >
                  <Eye className="h-3.5 w-3.5" />
                  Spectator Screen
                </Link>
                {canControl && (
                  <Link
                    to={`/auctions/${lg.id}/control`}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 bg-[#070F33] px-3 py-2 text-xs font-bold uppercase tracking-wider text-[#F2B84B]"
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                    Control Room
                  </Link>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
