import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { apiFetch } from "../api/client";
import { PlayerPortrait, TeamShield } from "../components/TeamShield";
import type { Team } from "../types";
import { formatRs } from "../utils/format";

interface TeamDashboardPayload {
  team: Team;
  league: {
    id: number;
    name: string;
    short_code: string;
    season: string;
    status: string;
    icon_players_per_team: number;
    min_icon_price: number;
  };
  squad: Array<{
    id: number;
    player_number: number;
    full_name: string;
    photo_url: string | null;
    city: string;
    playing_role: string;
    batting_style: string;
    bowling_style: string;
    base_price: number;
    sold_price: number;
    auction_status: string;
    auction_round: number;
  }>;
  role_breakdown: Record<string, number>;
}

export function TeamDashboardPage() {
  const { id } = useParams();
  const teamId = Number(id);
  const [data, setData] = useState<TeamDashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<TeamDashboardPayload>(`/teams/${teamId}`)
      .then(setData)
      .finally(() => setLoading(false));
  }, [teamId]);

  if (loading || !data) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-12 text-center text-sm text-slate-500">
        {loading ? "Loading team dashboard..." : "Team not found."}
      </div>
    );
  }

  const { team, league, squad, role_breakdown } = data;

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 space-y-6">
      <div
        className="rounded-xl border border-[#1D2C6B] bg-[#070F33] p-6 text-white border-t-[6px]"
        style={{ borderTopColor: team.color }}
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <TeamShield shortCode={team.short_code} color={team.color} size={58} />
            <div>
              <span className="text-xs font-bold uppercase tracking-[0.18em] text-[#F2B84B]">
                {league.short_code} &middot; {league.season} &middot; Paddle {team.paddle_number}
              </span>
              <h1 className="font-display text-4xl sm:text-5xl font-extrabold uppercase leading-none">
                {team.name}
              </h1>
              <p className="mt-1 text-xs text-slate-300">Owner: {team.owner_name || "Franchise Group"}</p>
            </div>
          </div>

          <div className="flex gap-2">
            <Link
              to={`/auctions/${league.id}/live`}
              className="bg-[#F2B84B] px-4 py-2 text-xs font-extrabold uppercase tracking-wider text-[#1a1405]"
            >
              Live Auction Feed
            </Link>
            <Link
              to={`/leagues/${league.id}`}
              className="border border-white/25 px-4 py-2 text-xs font-bold uppercase tracking-wider text-white"
            >
              League Home
            </Link>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-2 sm:grid-cols-5 gap-px bg-white/15">
          {[
            ["Remaining Purse", formatRs(team.remaining_purse)],
            ["Total Spent", formatRs(team.total_spent)],
            ["Players Purchased", `${team.squad_count} / ${team.max_squad_size}`],
            ["Icon Players", `${team.icon_count} / ${league.icon_players_per_team}`],
            ["Max Bid Cap", formatRs(team.max_bid_allowed)],
          ].map(([k, v]) => (
            <div key={k} className="bg-[#050A22]/85 p-3">
              <span className="block text-[10px] uppercase tracking-wider text-[#9FB0DD]">{k}</span>
              <b className="font-display text-2xl font-bold text-[#F2B84B]">{v}</b>
            </div>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_2fr] gap-6">
        <section className="rounded-xl border border-[#D8DDE8] bg-white p-5 space-y-3">
          <h2 className="font-display text-2xl font-extrabold uppercase text-[#070F33]">
            Squad Composition
          </h2>
          {Object.keys(role_breakdown).length > 0 ? (
            <div className="space-y-2">
              {Object.entries(role_breakdown).map(([role, count]) => (
                <div
                  key={role}
                  className="flex items-center justify-between border border-[#D8DDE8] bg-[#F3F5F9] px-3 py-2 text-sm"
                >
                  <span className="font-medium text-slate-800">{role}</span>
                  <b className="font-display text-xl text-[#070F33]">{count}</b>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-slate-500">No players acquired yet.</p>
          )}
        </section>

        <section className="rounded-xl border border-[#D8DDE8] bg-white p-5 space-y-3">
          <h2 className="font-display text-2xl font-extrabold uppercase text-[#070F33]">
            Player Purchase History ({squad.length})
          </h2>
          {squad.length > 0 ? (
            <div className="divide-y divide-[#D8DDE8]">
              {squad.map((p) => (
                <div key={p.id} className="flex items-center gap-3 py-3">
                  <PlayerPortrait
                    photoUrl={p.photo_url}
                    playerNumber={p.player_number}
                    name={p.full_name}
                    borderColor={team.color}
                    className="w-12"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <b className="text-sm text-slate-900">{p.full_name}</b>
                      {p.auction_status === "icon" && (
                        <span className="bg-[#F2B84B] px-1.5 py-0.5 text-[10px] font-extrabold text-[#1a1405]">
                          ICON
                        </span>
                      )}
                    </div>
                    <span className="text-xs text-slate-500">
                      {p.playing_role} · {p.city || "India"} · Round {p.auction_round}
                    </span>
                  </div>
                  <div className="text-right">
                    <b className="font-display block text-xl font-bold text-[#070F33]">
                      {formatRs(p.sold_price)}
                    </b>
                    <span className="text-[11px] text-slate-400">
                      Base {formatRs(p.base_price)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-slate-500">Squad purchases will appear here during the auction.</p>
          )}
        </section>
      </div>
    </div>
  );
}
