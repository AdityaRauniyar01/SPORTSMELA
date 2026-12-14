import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { apiFetch } from "../api/client";
import { PlayerPortrait, TeamShield } from "../components/TeamShield";
import { useAuth } from "../context/AuthContext";
import type { League, Player, Team } from "../types";
import { formatRs } from "../utils/format";
import { downloadPlayerResumePdf } from "../utils/pdfExport";

export function LeagueDetailPage() {
  const { id } = useParams();
  const leagueId = Number(id);
  const { user } = useAuth();
  const [league, setLeague] = useState<League | null>(null);
  const [teams, setTeams] = useState<Team[]>([]);
  const [players, setPlayers] = useState<Player[]>([]);
  const [loading, setLoading] = useState(true);

  const canControl =
    user && ["super_admin", "league_organiser", "auctioneer"].includes(user.role);

  useEffect(() => {
    Promise.all([
      apiFetch<League>(`/leagues/${leagueId}`),
      apiFetch<Team[]>(`/teams?league_id=${leagueId}`),
      apiFetch<Player[]>(`/players?league_id=${leagueId}`),
    ])
      .then(([lg, tms, pls]) => {
        setLeague(lg);
        setTeams(tms);
        setPlayers(pls);
      })
      .finally(() => setLoading(false));
  }, [leagueId]);

  if (loading || !league) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-12 text-center text-sm text-slate-500">
        {loading ? "Loading league profile..." : "League not found."}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 space-y-6">
      <div className="rounded-xl border border-[#1D2C6B] bg-[#070F33] p-6 text-white">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-[0.2em] text-[#F2B84B]">
              {league.short_code} &middot; {league.season} &middot; {league.location}
            </span>
            <h1 className="font-display mt-1 text-4xl sm:text-5xl font-extrabold uppercase">
              {league.name}
            </h1>
            <p className="mt-2 max-w-2xl text-sm text-slate-300">{league.description}</p>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <Link
              to={`/auctions/${league.id}/live`}
              className="bg-[#F2B84B] px-4 py-2.5 text-xs font-extrabold uppercase tracking-wider text-[#1a1405]"
            >
              Spectator Live Screen
            </Link>
            {canControl && (
              <Link
                to={`/auctions/${league.id}/control`}
                className="border border-white/25 bg-white/10 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-white"
              >
                Auctioneer Control Room
              </Link>
            )}
            <Link
              to={`/leagues/${league.id}/reports`}
              className="border border-white/25 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-white"
            >
              Auction Report
            </Link>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-px bg-white/15">
          {[
            ["Team Purse", formatRs(league.team_purse)],
            ["Base Price", formatRs(league.base_price)],
            ["Squad Size", `${league.min_squad_size} – ${league.max_squad_size}`],
            ["Icon Rule", `${league.icon_players_per_team} @ ${formatRs(league.min_icon_price)}`],
            ["Timer", `${league.countdown_seconds}s / ${league.accelerated_countdown_seconds}s`],
            ["Auction Date", `${league.auction_date} ${league.auction_time}`],
          ].map(([k, v]) => (
            <div key={k} className="bg-[#050A22]/85 p-3">
              <span className="block text-[10px] uppercase tracking-wider text-[#9FB0DD]">{k}</span>
              <b className="font-display text-lg font-bold text-[#F2B84B]">{v}</b>
            </div>
          ))}
        </div>
      </div>

      {/* Teams */}
      <section className="rounded-xl border border-[#D8DDE8] bg-white p-5">
        <div className="flex items-center justify-between border-b border-[#D8DDE8] pb-3">
          <h2 className="font-display text-2xl font-extrabold uppercase text-[#070F33]">
            Participating Teams ({teams.length})
          </h2>
          <Link to="/teams" className="text-xs font-bold text-[#0B1A55] hover:underline">
            Manage Teams →
          </Link>
        </div>
        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {teams.map((t) => (
            <Link
              key={t.id}
              to={`/teams/${t.id}`}
              className="border border-[#D8DDE8] border-t-4 bg-[#F3F5F9] p-3 hover:border-slate-400"
              style={{ borderTopColor: t.color }}
            >
              <div className="flex items-center gap-2.5">
                <TeamShield shortCode={t.short_code} color={t.color} size={32} />
                <div className="min-w-0">
                  <b className="block truncate text-sm text-slate-900">{t.name}</b>
                  <span className="text-[11px] text-slate-500">Paddle {t.paddle_number}</span>
                </div>
              </div>
              <div className="mt-3 text-xs text-slate-600">
                Purse left:{" "}
                <b className="font-display text-base text-[#0F8A5F]">
                  {formatRs(t.remaining_purse)}
                </b>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Player Pool */}
      <section className="rounded-xl border border-[#D8DDE8] bg-white p-5">
        <div className="flex items-center justify-between border-b border-[#D8DDE8] pb-3">
          <h2 className="font-display text-2xl font-extrabold uppercase text-[#070F33]">
            Registered Player Pool ({players.length})
          </h2>
          <Link to="/players" className="text-xs font-bold text-[#0B1A55] hover:underline">
            Manage Players / Import CSV →
          </Link>
        </div>
        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {players.map((p) => (
            <div
              key={p.id}
              className="flex items-center gap-3 border border-[#D8DDE8] bg-[#F3F5F9] p-2.5"
            >
              <PlayerPortrait
                photoUrl={p.photo_url}
                playerNumber={p.player_number}
                name={p.full_name}
                className="w-14"
              />
              <div className="min-w-0 flex-1">
                <b className="block truncate text-sm text-slate-900">{p.full_name}</b>
                <span className="block text-[11px] text-slate-500">
                  {p.playing_role} · {p.city || "India"} · {p.matches_played}M {p.total_runs}R {p.total_wickets}W
                </span>
                <div className="mt-1 flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#070F33]">
                    {p.auction_status === "sold" || p.auction_status === "icon"
                      ? `${p.auction_status.toUpperCase()} · ${p.team_short_code} ${formatRs(
                          p.sold_price
                        )}`
                      : p.auction_status === "unsold"
                      ? "UNSOLD"
                      : `Base ${formatRs(p.base_price)}`}
                  </span>
                  <button
                    type="button"
                    onClick={() => downloadPlayerResumePdf(p, league)}
                    className="text-[11px] font-bold text-[#0B1A55] hover:underline cursor-pointer"
                  >
                    Resume PDF
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
