import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Radio, Calendar, CheckCircle2, Trophy, Users, ShieldCheck } from "lucide-react";
import { apiFetch } from "../api/client";
import { PlayerPortrait, TeamShield } from "../components/TeamShield";
import type { League, Player, Team } from "../types";
import { formatRs } from "../utils/format";

export function HomePage() {
  const [leagues, setLeagues] = useState<League[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [players, setPlayers] = useState<Player[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      apiFetch<League[]>("/leagues"),
      apiFetch<Team[]>("/teams"),
      apiFetch<Player[]>("/players"),
    ])
      .then(([lgs, tms, pls]) => {
        setLeagues(lgs);
        setTeams(tms);
        setPlayers(pls);
      })
      .finally(() => setLoading(false));
  }, []);

  const liveLeagues = leagues.filter((l) => l.status === "live");
  const upcomingLeagues = leagues.filter((l) => l.status === "upcoming");
  const completedLeagues = leagues.filter((l) => l.status === "completed");
  const spotlightLeague = liveLeagues[0] || leagues[0];

  return (
    <div>
      {/* Hero Section: Broadcast Desk Introduction */}
      <section className="border-b border-[#1D2C6B] bg-[#050A22] text-white">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-[1.2fr_1fr] gap-10 items-center">
            <div className="space-y-5">
              <div className="inline-flex items-center gap-2 border border-[#F2B84B]/40 bg-[#F2B84B]/10 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.18em] text-[#F2B84B]">
                <Radio className="h-3.5 w-3.5" />
                Tennis-Ball Cricket Auction Platform
              </div>

              <h1 className="font-display text-5xl sm:text-6xl lg:text-7xl font-extrabold uppercase leading-[0.94] tracking-tight">
                Run Broadcast-Grade <span className="text-[#F2B84B]">Player Auctions</span> For Your League.
              </h1>

              <p className="max-w-xl text-base leading-relaxed text-slate-300">
                Sportsmela equips tennis-ball cricket organisers with real-time WebSocket auction stages,
                automated purse and icon-reserve enforcement, auctioneer keyboard controls, and instant
                squad reports.
              </p>

              <div className="flex flex-wrap gap-3 pt-1">
                {spotlightLeague ? (
                  <Link
                    to={`/auctions/${spotlightLeague.id}/live`}
                    className="inline-flex items-center gap-2 bg-[#F2B84B] px-5 py-3 text-xs font-extrabold uppercase tracking-wider text-[#1a1405] hover:bg-[#e5aa3b]"
                  >
                    Watch {spotlightLeague.short_code} Live Stage
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                ) : (
                  <Link
                    to="/auctions"
                    className="inline-flex items-center gap-2 bg-[#F2B84B] px-5 py-3 text-xs font-extrabold uppercase tracking-wider text-[#1a1405]"
                  >
                    Explore Live Auctions
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                )}

                <Link
                  to="/leagues"
                  className="inline-flex items-center gap-2 border border-white/25 bg-white/5 px-5 py-3 text-xs font-bold uppercase tracking-wider text-white hover:bg-white/10"
                >
                  Explore Leagues
                </Link>
                <Link
                  to="/login"
                  className="inline-flex items-center gap-2 border border-[#38BDF8]/40 px-5 py-3 text-xs font-bold uppercase tracking-wider text-[#38BDF8] hover:bg-[#38BDF8]/10"
                >
                  Auctioneer Desk
                </Link>
              </div>
            </div>

            {/* Right: Crisp Live Match / Auction Slate Card */}
            <div className="broadcast-stage p-5 sm:p-6">
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <span className="font-display text-sm font-bold uppercase tracking-[0.16em] text-[#F2B84B]">
                  Featured Auction Slate
                </span>
                <span className="clip-live-pill bg-[#E11D48] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-widest text-white">
                  {spotlightLeague ? spotlightLeague.status : "READY"}
                </span>
              </div>

              {spotlightLeague ? (
                <div className="mt-4 space-y-4">
                  <div>
                    <div className="text-xs uppercase tracking-[0.16em] text-[#9FB0DD]">
                      {spotlightLeague.short_code} &middot; {spotlightLeague.season}
                    </div>
                    <h2 className="font-display text-3xl font-extrabold uppercase leading-tight text-white">
                      {spotlightLeague.name}
                    </h2>
                    <p className="mt-1 text-xs text-slate-300">{spotlightLeague.location}</p>
                  </div>

                  <div className="grid grid-cols-3 gap-px bg-white/15">
                    <div className="bg-[#050A22]/85 p-3">
                      <span className="block text-[10px] uppercase tracking-wider text-[#9FB0DD]">
                        Team Purse
                      </span>
                      <b className="font-display text-2xl font-bold text-[#F2B84B]">
                        {formatRs(spotlightLeague.team_purse)}
                      </b>
                    </div>
                    <div className="bg-[#050A22]/85 p-3">
                      <span className="block text-[10px] uppercase tracking-wider text-[#9FB0DD]">
                        Base Price
                      </span>
                      <b className="font-display text-2xl font-bold text-white">
                        {formatRs(spotlightLeague.base_price)}
                      </b>
                    </div>
                    <div className="bg-[#050A22]/85 p-3">
                      <span className="block text-[10px] uppercase tracking-wider text-[#9FB0DD]">
                        Icon Reserve
                      </span>
                      <b className="font-display text-2xl font-bold text-[#38BDF8]">
                        {spotlightLeague.icon_players_per_team} &times;{" "}
                        {formatRs(spotlightLeague.min_icon_price)}
                      </b>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {teams
                      .filter((t) => t.league_id === spotlightLeague.id)
                      .slice(0, 5)
                      .map((t) => (
                        <div
                          key={t.id}
                          className="flex items-center gap-1.5 border border-white/15 bg-white/5 px-2.5 py-1 text-xs"
                        >
                          <TeamShield shortCode={t.short_code} color={t.color} size={20} />
                          <span className="font-semibold">{t.name}</span>
                        </div>
                      ))}
                  </div>

                  <div className="flex gap-2 pt-1">
                    <Link
                      to={`/auctions/${spotlightLeague.id}/live`}
                      className="flex-1 bg-[#F2B84B] py-2.5 text-center text-xs font-extrabold uppercase tracking-wider text-[#1a1405]"
                    >
                      Open Spectator Screen
                    </Link>
                    <Link
                      to={`/auctions/${spotlightLeague.id}/control`}
                      className="flex-1 border border-white/25 py-2.5 text-center text-xs font-bold uppercase tracking-wider text-white hover:bg-white/10"
                    >
                      Control Room
                    </Link>
                  </div>
                </div>
              ) : (
                <div className="py-8 text-center text-sm text-slate-300 space-y-3">
                  <p>
                    {loading
                      ? "Loading Firebase Firestore telemetry..."
                      : "Firebase Firestore is connected! Sign in as Organiser or Admin to initialize the TBCCL Season 3 demo league."}
                  </p>
                  {!loading && (
                    <Link
                      to="/login"
                      className="inline-block bg-[#F2B84B] px-4 py-2 text-xs font-extrabold uppercase tracking-wider text-[#1a1405]"
                    >
                      Sign In to Initialize Data
                    </Link>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 space-y-12">
        {/* Featured Live Auctions + Upcoming + Completed */}
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Live */}
          <div className="rounded-xl border border-[#D8DDE8] bg-white p-5">
            <div className="flex items-center justify-between border-b border-[#D8DDE8] pb-3">
              <h2 className="font-display text-2xl font-extrabold uppercase text-[#070F33]">
                Live Auctions
              </h2>
              <span className="inline-flex items-center gap-1 bg-[#E11D48] px-2 py-0.5 text-[10px] font-bold uppercase text-white">
                <Radio className="h-3 w-3" /> {liveLeagues.length} Active
              </span>
            </div>
            <div className="mt-4 space-y-3">
              {liveLeagues.length > 0 ? (
                liveLeagues.map((lg) => (
                  <div key={lg.id} className="border border-[#D8DDE8] bg-[#F3F5F9] p-3.5">
                    <div className="flex items-center justify-between">
                      <span className="font-display text-lg font-bold text-[#070F33]">
                        {lg.short_code} &middot; {lg.season}
                      </span>
                      <span className="text-xs font-semibold text-[#0F8A5F]">
                        {lg.sold_count}/{lg.player_count} placed
                      </span>
                    </div>
                    <p className="text-sm font-medium text-slate-800">{lg.name}</p>
                    <div className="mt-3 flex gap-2">
                      <Link
                        to={`/auctions/${lg.id}/live`}
                        className="flex-1 bg-[#070F33] py-1.5 text-center text-xs font-bold uppercase tracking-wider text-[#F2B84B]"
                      >
                        Watch Live
                      </Link>
                      <Link
                        to={`/leagues/${lg.id}`}
                        className="border border-[#D8DDE8] bg-white px-3 py-1.5 text-xs font-semibold text-slate-700"
                      >
                        Details
                      </Link>
                    </div>
                  </div>
                ))
              ) : (
                <p className="text-sm text-slate-500">No auction currently live.</p>
              )}
            </div>
          </div>

          {/* Upcoming */}
          <div className="rounded-xl border border-[#D8DDE8] bg-white p-5">
            <div className="flex items-center justify-between border-b border-[#D8DDE8] pb-3">
              <h2 className="font-display text-2xl font-extrabold uppercase text-[#070F33]">
                Upcoming Auctions
              </h2>
              <Calendar className="h-4 w-4 text-slate-500" />
            </div>
            <div className="mt-4 space-y-3">
              {upcomingLeagues.length > 0 ? (
                upcomingLeagues.map((lg) => (
                  <div key={lg.id} className="border border-[#D8DDE8] bg-[#F3F5F9] p-3.5">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span className="font-bold text-[#070F33]">{lg.short_code}</span>
                      <span>
                        {lg.auction_date} · {lg.auction_time}
                      </span>
                    </div>
                    <p className="mt-0.5 text-sm font-semibold text-slate-900">{lg.name}</p>
                    <p className="text-xs text-slate-500">
                      {lg.location} · Purse {formatRs(lg.team_purse)}
                    </p>
                    <Link
                      to={`/leagues/${lg.id}`}
                      className="mt-2.5 inline-block text-xs font-bold text-[#0B1A55] hover:underline"
                    >
                      Inspect Rules &amp; Pool →
                    </Link>
                  </div>
                ))
              ) : (
                <p className="text-sm text-slate-500">No upcoming auctions scheduled.</p>
              )}
            </div>
          </div>

          {/* Recently Completed */}
          <div className="rounded-xl border border-[#D8DDE8] bg-white p-5">
            <div className="flex items-center justify-between border-b border-[#D8DDE8] pb-3">
              <h2 className="font-display text-2xl font-extrabold uppercase text-[#070F33]">
                Completed Auctions
              </h2>
              <CheckCircle2 className="h-4 w-4 text-[#0F8A5F]" />
            </div>
            <div className="mt-4 space-y-3">
              {completedLeagues.length > 0 ? (
                completedLeagues.map((lg) => (
                  <div key={lg.id} className="border border-[#D8DDE8] bg-[#F3F5F9] p-3.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-[#070F33]">
                        {lg.short_code} · {lg.season}
                      </span>
                      <span className="font-semibold text-[#0F8A5F]">
                        {lg.sold_count} Sold
                      </span>
                    </div>
                    <p className="mt-0.5 text-sm font-semibold text-slate-900">{lg.name}</p>
                    <div className="mt-2.5 flex gap-2">
                      <Link
                        to={`/leagues/${lg.id}/reports`}
                        className="flex-1 border border-[#D8DDE8] bg-white py-1.5 text-center text-xs font-bold text-[#070F33] hover:bg-slate-50"
                      >
                        Results &amp; PDF Report
                      </Link>
                    </div>
                  </div>
                ))
              ) : (
                <p className="text-sm text-slate-500">No completed auctions recorded yet.</p>
              )}
            </div>
          </div>
        </section>

        {/* Registered Teams & Players Spotlight */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-xl border border-[#D8DDE8] bg-white p-5">
            <div className="flex items-center justify-between border-b border-[#D8DDE8] pb-3">
              <h2 className="font-display text-2xl font-extrabold uppercase text-[#070F33]">
                Registered Franchises ({teams.length})
              </h2>
              <Link to="/teams" className="text-xs font-bold text-[#0B1A55] hover:underline">
                View All Teams →
              </Link>
            </div>
            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {teams.slice(0, 6).map((t) => (
                <Link
                  key={t.id}
                  to={`/teams/${t.id}`}
                  className="flex items-center justify-between gap-2.5 border border-[#D8DDE8] border-l-4 bg-[#F3F5F9] p-3 hover:border-slate-400"
                  style={{ borderLeftColor: t.color }}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <TeamShield shortCode={t.short_code} color={t.color} size={30} />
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
                </Link>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-[#D8DDE8] bg-white p-5">
            <div className="flex items-center justify-between border-b border-[#D8DDE8] pb-3">
              <h2 className="font-display text-2xl font-extrabold uppercase text-[#070F33]">
                Registered Players ({players.length})
              </h2>
              <Link to="/players" className="text-xs font-bold text-[#0B1A55] hover:underline">
                Browse Player Pool →
              </Link>
            </div>
            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {players.slice(0, 6).map((p) => (
                <div
                  key={p.id}
                  className="flex items-center gap-3 border border-[#D8DDE8] bg-[#F3F5F9] p-2.5"
                >
                  <PlayerPortrait
                    photoUrl={p.photo_url}
                    playerNumber={p.player_number}
                    name={p.full_name}
                    className="w-12"
                  />
                  <div className="min-w-0 flex-1">
                    <b className="block truncate text-sm text-slate-900">{p.full_name}</b>
                    <span className="block text-[11px] text-slate-500">
                      {p.playing_role} · {p.city || "India"}
                    </span>
                    <span className="text-[11px] font-bold text-[#070F33]">
                      {p.auction_status === "sold" || p.auction_status === "icon"
                        ? `${p.team_short_code} · ${formatRs(p.sold_price)}`
                        : `Base ${formatRs(p.base_price)}`}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* How Sportsmela Works */}
        <section className="rounded-xl border border-[#D8DDE8] bg-white p-6">
          <div className="border-b border-[#D8DDE8] pb-3">
            <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#D99B26]">
              Platform Workflow
            </span>
            <h2 className="font-display text-3xl font-extrabold uppercase text-[#070F33]">
              How Sportsmela Runs Your Auction
            </h2>
          </div>

          <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              {
                step: "01",
                icon: Trophy,
                title: "Configure League Rules",
                desc: "Set purse limits, base prices, bid increment tiers, squad sizes, countdown clocks, and icon player reserves.",
              },
              {
                step: "02",
                icon: Users,
                title: "Onboard Teams & Players",
                desc: "Register city franchises with custom colors and bulk-import players via CSV or Excel with photos and roles.",
              },
              {
                step: "03",
                icon: Radio,
                title: "Broadcast Live Auction",
                desc: "Auctioneers drive bids with paddles or hotkeys while spectators watch real-time WebSocket updates.",
              },
              {
                step: "04",
                icon: ShieldCheck,
                title: "Publish Squads & Reports",
                desc: "Generate verified purchase sheets, team purse balances, unsold lists, and one-click PDF and CSV exports.",
              },
            ].map((item) => (
              <div key={item.step} className="border border-[#D8DDE8] bg-[#F3F5F9] p-4">
                <div className="flex items-center justify-between">
                  <span className="font-display text-3xl font-extrabold text-[#D99B26]">
                    {item.step}
                  </span>
                  <item.icon className="h-5 w-5 text-[#070F33]" />
                </div>
                <h3 className="font-display mt-2 text-xl font-bold uppercase text-[#070F33]">
                  {item.title}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">{item.desc}</p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
