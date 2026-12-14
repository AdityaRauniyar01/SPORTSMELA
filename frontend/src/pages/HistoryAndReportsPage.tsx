import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Download, FileText } from "lucide-react";
import { apiFetch } from "../api/client";
import { TeamShield } from "../components/TeamShield";
import type { League } from "../types";
import { formatRs } from "../utils/format";
import {
  downloadLeagueReportCsv,
  downloadLeagueReportPdf,
  type AuctionReportPayload,
} from "../utils/pdfExport";

interface ReportData {
  league: {
    id: number;
    name: string;
    short_code: string;
    season: string;
    location: string;
    status: string;
    auction_date: string;
  };
  summary: {
    total_players: number;
    sold_count: number;
    unsold_count: number;
    pool_count: number;
    total_spending: number;
    average_price: number;
    highest_price: number;
    highest_player: string | null;
  };
  purchases: Array<{
    player_id: number;
    player_number: number;
    full_name: string;
    playing_role: string;
    city: string;
    base_price: number;
    sold_price: number;
    auction_status: string;
    team_name: string;
    team_short_code: string;
    team_color: string;
  }>;
  team_squads: Array<{
    team_id: number;
    name: string;
    short_code: string;
    color: string;
    owner_name: string;
    initial_purse: number;
    remaining_purse: number;
    total_spent: number;
    icon_count: number;
    squad_count: number;
    max_squad_size: number;
    players: Array<{
      id: number;
      full_name: string;
      playing_role: string;
      auction_status: string;
      sold_price: number;
    }>;
  }>;
  unsold_players: Array<{
    id: number;
    player_number: number;
    full_name: string;
    playing_role: string;
    base_price: number;
  }>;
  activity_log: Array<{
    id: number;
    event_type: string;
    message: string;
    created_at: string;
  }>;
}

export function AuctionHistoryPage() {
  const [leagues, setLeagues] = useState<League[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<League[]>("/leagues")
      .then(setLeagues)
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 space-y-6">
      <div className="border-b border-[#D8DDE8] pb-4">
        <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#D99B26]">
          Archive &amp; Analytics
        </span>
        <h1 className="font-display text-4xl font-extrabold uppercase text-[#070F33]">
          Auction History &amp; Official Reports
        </h1>
      </div>

      {loading ? (
        <div className="py-12 text-center text-sm text-slate-500">Loading auction records...</div>
      ) : (
        <div className="space-y-3">
          {leagues.map((lg) => (
            <div
              key={lg.id}
              className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#D8DDE8] bg-white p-5"
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="bg-[#070F33] px-2 py-0.5 font-display text-sm font-bold text-[#F2B84B]">
                    {lg.short_code}
                  </span>
                  <span className="text-xs font-bold uppercase text-slate-500">{lg.status}</span>
                </div>
                <h2 className="font-display mt-1 text-2xl font-extrabold uppercase text-[#070F33]">
                  {lg.name} &middot; {lg.season}
                </h2>
                <p className="text-xs text-slate-500">
                  {lg.location} · {lg.auction_date} · {lg.sold_count}/{lg.player_count} players placed
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    const rep = await apiFetch<AuctionReportPayload>(`/reports/${lg.id}`);
                    downloadLeagueReportCsv(rep);
                  }}
                  className="inline-flex items-center gap-1.5 border border-[#D8DDE8] bg-[#F3F5F9] px-3 py-2 text-xs font-bold text-slate-800 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  CSV
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const rep = await apiFetch<AuctionReportPayload>(`/reports/${lg.id}`);
                    downloadLeagueReportPdf(rep);
                  }}
                  className="inline-flex items-center gap-1.5 border border-[#D8DDE8] bg-[#F3F5F9] px-3 py-2 text-xs font-bold text-slate-800 cursor-pointer"
                >
                  <FileText className="h-3.5 w-3.5" />
                  PDF
                </button>
                <Link
                  to={`/leagues/${lg.id}/reports`}
                  className="bg-[#070F33] px-4 py-2 text-xs font-bold uppercase tracking-wider text-[#F2B84B]"
                >
                  Full Report →
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function LeagueReportPage() {
  const { id } = useParams();
  const leagueId = Number(id);
  const [report, setReport] = useState<ReportData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<ReportData>(`/reports/${leagueId}`)
      .then(setReport)
      .finally(() => setLoading(false));
  }, [leagueId]);

  if (loading || !report) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-12 text-center text-sm text-slate-500">
        {loading ? "Generating auction report..." : "Report not available."}
      </div>
    );
  }

  const { league, summary, purchases, team_squads, unsold_players, activity_log } = report;

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#1D2C6B] bg-[#070F33] p-6 text-white">
        <div>
          <span className="text-xs font-bold uppercase tracking-[0.2em] text-[#F2B84B]">
            Official Auction Report &middot; {league.short_code} {league.season}
          </span>
          <h1 className="font-display mt-1 text-4xl font-extrabold uppercase">{league.name}</h1>
          <p className="text-xs text-slate-300">
            {league.location} &middot; {league.auction_date}
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => downloadLeagueReportCsv(report)}
            className="inline-flex items-center gap-1.5 border border-white/25 bg-white/10 px-4 py-2 text-xs font-bold uppercase tracking-wider text-white cursor-pointer"
          >
            <Download className="h-4 w-4" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => downloadLeagueReportPdf(report)}
            className="inline-flex items-center gap-1.5 bg-[#F2B84B] px-4 py-2 text-xs font-extrabold uppercase tracking-wider text-[#1a1405] cursor-pointer"
          >
            <FileText className="h-4 w-4" />
            Export PDF
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {[
          ["Total Spend", formatRs(summary.total_spending)],
          ["Sold / Icon", String(summary.sold_count)],
          ["Unsold", String(summary.unsold_count)],
          ["Average Price", formatRs(summary.average_price)],
          [
            "Highest Buy",
            summary.highest_player
              ? `${summary.highest_player} (${formatRs(summary.highest_price)})`
              : "—",
          ],
        ].map(([k, v]) => (
          <div key={k} className="rounded-xl border border-[#D8DDE8] bg-white p-4">
            <span className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              {k}
            </span>
            <b className="font-display text-2xl font-extrabold text-[#070F33]">{v}</b>
          </div>
        ))}
      </div>

      {/* Team Squad Summary */}
      <section className="rounded-xl border border-[#D8DDE8] bg-white p-5">
        <h2 className="font-display text-2xl font-extrabold uppercase text-[#070F33]">
          Team-Wise Squads &amp; Purse Balances
        </h2>
        <div className="mt-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {team_squads.map((t) => (
            <div
              key={t.team_id}
              className="border border-[#D8DDE8] border-t-4 bg-[#F3F5F9] p-4"
              style={{ borderTopColor: t.color }}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <TeamShield shortCode={t.short_code} color={t.color} size={30} />
                  <div>
                    <b className="block text-sm text-slate-900">{t.name}</b>
                    <span className="text-[11px] text-slate-500">
                      Squad {t.squad_count}/{t.max_squad_size} · Icons {t.icon_count}
                    </span>
                  </div>
                </div>
                <div className="text-right text-xs">
                  <b className="font-display block text-lg text-[#0F8A5F]">
                    {formatRs(t.remaining_purse)}
                  </b>
                  <span className="text-slate-500">Spent {formatRs(t.total_spent)}</span>
                </div>
              </div>

              <div className="mt-3 divide-y divide-[#D8DDE8]">
                {t.players.length > 0 ? (
                  t.players.map((p) => (
                    <div key={p.id} className="flex items-center justify-between py-1.5 text-xs">
                      <span>
                        {p.full_name}{" "}
                        {p.auction_status === "icon" && (
                          <b className="ml-1 bg-[#F2B84B] px-1 text-[9px] text-[#1a1405]">ICON</b>
                        )}
                      </span>
                      <b className="font-semibold text-[#070F33]">{formatRs(p.sold_price)}</b>
                    </div>
                  ))
                ) : (
                  <p className="pt-2 text-xs text-slate-400">No players signed.</p>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Complete Purchase Table */}
      <section className="rounded-xl border border-[#D8DDE8] bg-white p-5">
        <h2 className="font-display text-2xl font-extrabold uppercase text-[#070F33]">
          Complete Player Purchase List ({purchases.length})
        </h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[#D8DDE8] text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="py-2 pr-4">#</th>
                <th className="py-2 pr-4">Player</th>
                <th className="py-2 pr-4">Role</th>
                <th className="py-2 pr-4">Team</th>
                <th className="py-2 pr-4">Type</th>
                <th className="py-2 pr-4">Base</th>
                <th className="py-2">Sold Price</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D8DDE8]">
              {purchases.map((p) => (
                <tr key={p.player_id}>
                  <td className="py-2.5 pr-4 text-slate-400">{p.player_number}</td>
                  <td className="py-2.5 pr-4 font-semibold text-slate-900">{p.full_name}</td>
                  <td className="py-2.5 pr-4 text-slate-600">{p.playing_role}</td>
                  <td className="py-2.5 pr-4">{p.team_name}</td>
                  <td className="py-2.5 pr-4 uppercase text-xs font-bold">{p.auction_status}</td>
                  <td className="py-2.5 pr-4 text-slate-500">{formatRs(p.base_price)}</td>
                  <td className="py-2.5 font-display text-lg font-bold text-[#070F33]">
                    {formatRs(p.sold_price)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Unsold + Activity Log */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-xl border border-[#D8DDE8] bg-white p-5">
          <h2 className="font-display text-2xl font-extrabold uppercase text-[#070F33]">
            Unsold Players ({unsold_players.length})
          </h2>
          <div className="mt-3 divide-y divide-[#D8DDE8]">
            {unsold_players.length > 0 ? (
              unsold_players.map((u) => (
                <div key={u.id} className="flex justify-between py-2 text-sm">
                  <span>
                    #{u.player_number} <b>{u.full_name}</b> ({u.playing_role})
                  </span>
                  <span className="text-slate-500">Base {formatRs(u.base_price)}</span>
                </div>
              ))
            ) : (
              <p className="text-sm text-slate-500">All players in this pool were placed.</p>
            )}
          </div>
        </section>

        <section className="rounded-xl border border-[#D8DDE8] bg-white p-5">
          <h2 className="font-display text-2xl font-extrabold uppercase text-[#070F33]">
            Auction Activity History
          </h2>
          <div className="mt-3 max-h-64 overflow-y-auto divide-y divide-[#D8DDE8] text-xs">
            {activity_log.map((l) => (
              <div key={l.id} className="py-2">
                <b className="mr-2 text-[#070F33]">{l.event_type}</b>
                <span className="text-slate-700">{l.message}</span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
