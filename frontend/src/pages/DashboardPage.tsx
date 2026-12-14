import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { apiFetch } from "../api/client";
import { TeamShield } from "../components/TeamShield";
import { useAuth } from "../context/AuthContext";
import type { League, Team, User } from "../types";
import { formatRs, roleLabel } from "../utils/format";

export function DashboardPage() {
  const { user, loading: authLoading } = useAuth();
  const [leagues, setLeagues] = useState<League[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [overview, setOverview] = useState<Record<string, number> | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    apiFetch<League[]>("/leagues").then(setLeagues);
    apiFetch<Team[]>("/teams").then(setTeams);
    if (user.role === "super_admin" || user.role === "league_organiser") {
      apiFetch<Record<string, number>>("/admin/overview").then(setOverview).catch(() => {});
      apiFetch<User[]>("/admin/users").then(setUsers).catch(() => {});
    }
  }, [user]);

  if (authLoading) {
    return <div className="mx-auto max-w-7xl px-4 py-12 text-sm text-slate-500">Loading workspace...</div>;
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-14 text-center">
        <div className="rounded-xl border border-[#D8DDE8] bg-white p-7">
          <h1 className="font-display text-3xl font-extrabold uppercase text-[#070F33]">
            Sign In Required
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            Access your role-specific workspace (Super Admin, Organiser, Auctioneer, Team Owner, or Spectator).
          </p>
          <Link
            to="/login"
            className="mt-5 inline-block bg-[#070F33] px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-[#F2B84B]"
          >
            Go to Sign In
          </Link>
        </div>
      </div>
    );
  }

  const updateRole = async (uid: number, role: string) => {
    try {
      const updated = await apiFetch<User>(`/admin/users/${uid}`, {
        method: "PATCH",
        body: JSON.stringify({ role }),
      });
      setUsers((prev) => prev.map((u) => (u.id === uid ? updated : u)));
      setStatusMsg(`Updated ${updated.full_name} to ${roleLabel(updated.role)}.`);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Failed to update role");
    }
  };

  const myTeams =
    user.role === "team_owner"
      ? teams.filter((t) => t.owner_user_id === user.id || t.owner_name === user.full_name)
      : teams;

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#D8DDE8] pb-4">
        <div>
          <span className="inline-block bg-[#070F33] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-widest text-[#F2B84B]">
            {roleLabel(user.role)} Workspace
          </span>
          <h1 className="font-display mt-1 text-4xl font-extrabold uppercase text-[#070F33]">
            Welcome, {user.full_name}
          </h1>
          <p className="text-sm text-slate-600">{user.email}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {(user.role === "super_admin" || user.role === "league_organiser") && (
            <Link
              to="/leagues"
              className="bg-[#070F33] px-4 py-2 text-xs font-bold uppercase tracking-wider text-[#F2B84B]"
            >
              Manage Leagues &amp; Rules
            </Link>
          )}
          <Link
            to="/auctions"
            className="border border-[#D8DDE8] bg-white px-4 py-2 text-xs font-bold text-slate-800"
          >
            Auction Hub
          </Link>
        </div>
      </div>

      {statusMsg && (
        <div className="border border-emerald-300 bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-800">
          {statusMsg}
        </div>
      )}

      {/* Platform KPI Strip for Admin / Organiser */}
      {overview && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {[
            ["Leagues", overview.total_leagues],
            ["Live Now", overview.live_leagues],
            ["Teams", overview.total_teams],
            ["Players", overview.total_players],
            ["Sold / Icon", overview.sold_players],
            ["Users", overview.total_users],
          ].map(([label, val]) => (
            <div key={String(label)} className="rounded-xl border border-[#D8DDE8] bg-white p-4">
              <span className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                {label}
              </span>
              <b className="font-display text-3xl font-extrabold text-[#070F33]">{val}</b>
            </div>
          ))}
        </div>
      )}

      {/* Team Owner / Franchise Quick Panel */}
      {user.role === "team_owner" && (
        <section className="rounded-xl border border-[#D8DDE8] bg-white p-5 space-y-3">
          <h2 className="font-display text-2xl font-extrabold uppercase text-[#070F33]">
            My Franchise Purse &amp; Squad
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {myTeams.map((t) => (
              <Link
                key={t.id}
                to={`/teams/${t.id}`}
                className="border border-[#D8DDE8] border-l-4 bg-[#F3F5F9] p-4 hover:border-slate-400"
                style={{ borderLeftColor: t.color }}
              >
                <div className="flex items-center gap-3">
                  <TeamShield shortCode={t.short_code} color={t.color} size={34} />
                  <div>
                    <b className="font-display block text-xl font-bold uppercase text-[#070F33]">
                      {t.name}
                    </b>
                    <span className="text-xs text-slate-500">
                      Squad {t.squad_count}/{t.max_squad_size} · Icons {t.icon_count}
                    </span>
                  </div>
                </div>
                <div className="mt-3 flex justify-between border-t border-[#D8DDE8] pt-2 text-xs">
                  <span>Remaining Purse</span>
                  <b className="font-display text-lg text-[#0F8A5F]">{formatRs(t.remaining_purse)}</b>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Leagues & Auction Control Access */}
      <section className="rounded-xl border border-[#D8DDE8] bg-white p-5">
        <h2 className="font-display text-2xl font-extrabold uppercase text-[#070F33]">
          Leagues &amp; Auction Operations
        </h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[#D8DDE8] text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="py-2 pr-4">League</th>
                <th className="py-2 pr-4">Status</th>
                <th className="py-2 pr-4">Purse</th>
                <th className="py-2 pr-4">Teams / Players</th>
                <th className="py-2">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D8DDE8]">
              {leagues.map((lg) => (
                <tr key={lg.id}>
                  <td className="py-3 pr-4">
                    <b className="text-slate-900">{lg.name}</b>
                    <span className="block text-xs text-slate-500">
                      {lg.short_code} · {lg.season}
                    </span>
                  </td>
                  <td className="py-3 pr-4 uppercase text-xs font-bold">{lg.status}</td>
                  <td className="py-3 pr-4 font-semibold">{formatRs(lg.team_purse)}</td>
                  <td className="py-3 pr-4 text-xs text-slate-600">
                    {lg.team_count} teams · {lg.player_count} players
                  </td>
                  <td className="py-3">
                    <div className="flex flex-wrap gap-2">
                      <Link
                        to={`/auctions/${lg.id}/live`}
                        className="border border-[#D8DDE8] px-2.5 py-1 text-xs font-semibold text-slate-800"
                      >
                        Spectator
                      </Link>
                      {["super_admin", "league_organiser", "auctioneer"].includes(user.role) && (
                        <Link
                          to={`/auctions/${lg.id}/control`}
                          className="bg-[#070F33] px-2.5 py-1 text-xs font-bold text-[#F2B84B]"
                        >
                          Control Room
                        </Link>
                      )}
                      <Link
                        to={`/leagues/${lg.id}/reports`}
                        className="border border-[#D8DDE8] px-2.5 py-1 text-xs font-semibold text-slate-800"
                      >
                        Report
                      </Link>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Super Admin User Role Management */}
      {user.role === "super_admin" && users.length > 0 && (
        <section className="rounded-xl border border-[#D8DDE8] bg-white p-5">
          <h2 className="font-display text-2xl font-extrabold uppercase text-[#070F33]">
            Platform Users &amp; Roles
          </h2>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#D8DDE8] text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-2 pr-4">Name</th>
                  <th className="py-2 pr-4">Email</th>
                  <th className="py-2">Role</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D8DDE8]">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="py-2.5 pr-4 font-semibold text-slate-900">{u.full_name}</td>
                    <td className="py-2.5 pr-4 text-slate-600">{u.email}</td>
                    <td className="py-2.5">
                      <select
                        value={u.role}
                        onChange={(e) => updateRole(u.id, e.target.value)}
                        className="border border-[#D8DDE8] bg-[#F3F5F9] px-2.5 py-1 text-xs font-semibold"
                      >
                        <option value="super_admin">Super Admin</option>
                        <option value="league_organiser">League Organiser</option>
                        <option value="auctioneer">Auctioneer</option>
                        <option value="team_owner">Team Owner</option>
                        <option value="spectator">Spectator</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
