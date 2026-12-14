import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ShieldAlert,
  UserPlus,
  Trash2,
  CheckCircle2,
  XCircle,
  FileText,
  Radio,
  RotateCcw,
} from "lucide-react";
import { apiFetch } from "../api/client";
import { TeamShield } from "../components/TeamShield";
import { useAuth } from "../context/AuthContext";
import type { League, Player, Team, User } from "../types";
import { formatRs, roleLabel } from "../utils/format";
import { downloadPlayerResumePdf } from "../utils/pdfExport";

interface AdminOverview {
  total_users: number;
  active_users: number;
  total_leagues: number;
  live_leagues: number;
  total_teams: number;
  total_players: number;
  pending_players: number;
  sold_players: number;
  total_bids: number;
  total_auction_volume: number;
}

interface PendingPlayer {
  id: number;
  league_id: number;
  league_name: string;
  league_short_code: string;
  player_number: number;
  full_name: string;
  city: string;
  playing_role: string;
  specialties: string[];
  matches_played: number;
  total_runs: number;
  total_wickets: number;
  major_tournaments_won: string;
  base_price: number;
  registration_status: string;
  created_at: string;
}

interface PlatformLog {
  id: number;
  league_id: number;
  league_short_code: string;
  event_type: string;
  message: string;
  created_at: string;
}

type AdminTab = "overview" | "users" | "leagues" | "approvals" | "teams" | "logs";

export function AdminPanelPage() {
  const { user, loading: authLoading } = useAuth();
  const [tab, setTab] = useState<AdminTab>("overview");
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [leagues, setLeagues] = useState<League[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [pendingPlayers, setPendingPlayers] = useState<PendingPlayer[]>([]);
  const [logs, setLogs] = useState<PlatformLog[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // User creation form
  const [newName, setNewName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newPass, setNewPass] = useState("");
  const [newRole, setNewRole] = useState("league_organiser");
  const [userSearch, setUserSearch] = useState("");

  const isSuperAdmin = user?.role === "super_admin";
  const isStaff = user && (user.role === "super_admin" || user.role === "league_organiser");

  const loadAll = useCallback(async () => {
    if (!isStaff) return;
    try {
      const [ov, us, lgs, tms, pend, lgsFeed] = await Promise.all([
        apiFetch<AdminOverview>("/admin/overview"),
        apiFetch<User[]>("/admin/users"),
        apiFetch<League[]>("/leagues"),
        apiFetch<Team[]>("/teams"),
        apiFetch<PendingPlayer[]>("/admin/players/pending"),
        apiFetch<PlatformLog[]>("/admin/logs"),
      ]);
      setOverview(ov);
      setUsers(us);
      setLeagues(lgs);
      setTeams(tms);
      setPendingPlayers(pend);
      setLogs(lgsFeed);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load admin console");
    }
  }, [isStaff]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      const created = await apiFetch<User>("/admin/users", {
        method: "POST",
        body: JSON.stringify({
          full_name: newName,
          email: newEmail,
          password: newPass,
          role: newRole,
        }),
      });
      setNotice(`Created ${created.full_name} (${roleLabel(created.role)}).`);
      setNewName("");
      setNewEmail("");
      setNewPass("");
      loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create user");
    }
  };

  const handleUpdateUser = async (uid: number, patch: { role?: string; is_active?: boolean }) => {
    setError(null);
    try {
      const updated = await apiFetch<User>(`/admin/users/${uid}`, {
        method: "PATCH",
        body: JSON.stringify(patch),
      });
      setUsers((prev) => prev.map((u) => (u.id === uid ? updated : u)));
      setNotice(`Updated user ${updated.full_name}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update user");
    }
  };

  const handleDeleteUser = async (uid: number, name: string) => {
    if (!confirm(`Permanently delete user ${name}?`)) return;
    setError(null);
    try {
      await apiFetch(`/admin/users/${uid}`, { method: "DELETE" });
      setNotice(`Deleted user ${name}.`);
      loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete user");
    }
  };

  const handleLeagueGovernance = async (
    lid: number,
    patch: { status?: string; organiser_id?: number | null; auctioneer_id?: number | null }
  ) => {
    setError(null);
    try {
      await apiFetch(`/admin/leagues/${lid}/governance`, {
        method: "PATCH",
        body: JSON.stringify(patch),
      });
      setNotice("League governance settings updated.");
      loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update league");
    }
  };

  const handleResetAuction = async (lid: number, name: string) => {
    if (!confirm(`Reset ${name} auction back to initial pool & full team purses?`)) return;
    await apiFetch(`/auction/${lid}/reset`, { method: "POST" });
    setNotice(`Reset auction state for ${name}.`);
    loadAll();
  };

  const handleDeleteLeague = async (lid: number, name: string) => {
    if (!confirm(`Delete league "${name}" and all its teams/players/bids?`)) return;
    await apiFetch(`/leagues/${lid}`, { method: "DELETE" });
    setNotice(`Deleted league ${name}.`);
    loadAll();
  };

  const handleModeratePlayer = async (pid: number, decision: "approved" | "rejected") => {
    await apiFetch(`/admin/players/${pid}/moderate`, {
      method: "POST",
      body: JSON.stringify({ decision }),
    });
    setNotice(`Player registration ${decision}.`);
    loadAll();
  };

  const handleAssignTeamOwner = async (tid: number, ownerUserId: string) => {
    await apiFetch(`/admin/teams/${tid}/assign-owner`, {
      method: "PATCH",
      body: JSON.stringify({ owner_user_id: ownerUserId ? Number(ownerUserId) : null }),
    });
    setNotice("Updated franchise owner assignment.");
    loadAll();
  };

  if (authLoading) {
    return <div className="mx-auto max-w-7xl px-4 py-12 text-sm text-slate-500">Loading Admin Panel...</div>;
  }

  if (!isStaff) {
    return (
      <div className="mx-auto max-w-xl px-4 py-14 text-center">
        <div className="rounded-xl border border-[#D8DDE8] bg-white p-7">
          <ShieldAlert className="mx-auto h-10 w-10 text-[#C93A40]" />
          <h1 className="font-display mt-3 text-3xl font-extrabold uppercase text-[#070F33]">
            Admin Access Required
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            Sign in as Super Admin (<code>admin@sportsmela.in</code>) or League Organiser to open the
            Sportsmela Admin Panel.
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

  const organisers = users.filter((u) => u.role === "league_organiser" || u.role === "super_admin");
  const auctioneers = users.filter((u) => u.role === "auctioneer");
  const teamOwners = users.filter((u) => u.role === "team_owner");
  const filteredUsers = users.filter(
    (u) =>
      !userSearch.trim() ||
      u.full_name.toLowerCase().includes(userSearch.toLowerCase()) ||
      u.email.toLowerCase().includes(userSearch.toLowerCase())
  );

  const tabs: Array<{ id: AdminTab; label: string; badge?: number }> = [
    { id: "overview", label: "Overview" },
    { id: "users", label: "Users & Roles", badge: users.length },
    { id: "leagues", label: "Leagues & Governance", badge: leagues.length },
    { id: "approvals", label: "Player Approvals", badge: pendingPlayers.length },
    { id: "teams", label: "Team Owners", badge: teams.length },
    { id: "logs", label: "Audit Logs" },
  ];

  return (
    <div className="mx-auto max-w-7xl px-4 py-7 sm:px-6 space-y-6">
      {/* Header */}
      <div className="rounded-xl border border-[#1D2C6B] bg-[#070F33] p-6 text-white">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="inline-block bg-[#F2B84B] px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-[0.2em] text-[#1a1405]">
              {isSuperAdmin ? "Super Admin Command Center" : "Organiser Operations Console"}
            </span>
            <h1 className="font-display mt-1.5 text-4xl font-extrabold uppercase leading-none">
              Sportsmela Admin Panel
            </h1>
            <p className="mt-1 text-xs text-slate-300">
              Manage users, roles, league governance, player registration approvals, franchise owners,
              and live auctions.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={async () => {
                const res = await apiFetch<{ seeded: boolean }>("/admin/seed", { method: "POST" });
                setNotice(
                  res.seeded
                    ? "Seeded TBCCL Season 3, PPTL & NNTC demo data into Cloud Firestore."
                    : "Cloud Firestore already contains league data."
                );
                loadAll();
              }}
              className="border border-white/25 bg-white/10 px-4 py-2 text-xs font-bold uppercase tracking-wider text-white cursor-pointer"
            >
              Seed Demo Data
            </button>
            <Link
              to="/leagues"
              className="bg-[#F2B84B] px-4 py-2 text-xs font-extrabold uppercase tracking-wider text-[#1a1405]"
            >
              + New League
            </Link>
            <Link
              to="/auctions"
              className="border border-white/25 px-4 py-2 text-xs font-bold uppercase tracking-wider text-white"
            >
              Auction Hub
            </Link>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="mt-5 flex flex-wrap gap-1.5 border-t border-white/10 pt-4">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold uppercase tracking-wider cursor-pointer ${
                tab === t.id
                  ? "bg-[#F2B84B] text-[#1a1405]"
                  : "bg-white/10 text-slate-200 hover:bg-white/15"
              }`}
            >
              {t.label}
              {t.badge !== undefined && (
                <span
                  className={`px-1.5 py-0.5 text-[10px] ${
                    tab === t.id ? "bg-[#070F33] text-[#F2B84B]" : "bg-white/15 text-white"
                  }`}
                >
                  {t.badge}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      {notice && (
        <div className="border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800">
          {notice}
        </div>
      )}
      {error && (
        <div className="border border-red-300 bg-red-50 px-4 py-2.5 text-xs font-semibold text-red-800">
          {error}
        </div>
      )}

      {/* TAB: OVERVIEW */}
      {tab === "overview" && overview && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-3">
            {[
              ["Auction Volume", formatRs(overview.total_auction_volume)],
              ["Total Leagues", `${overview.total_leagues} (${overview.live_leagues} Live)`],
              ["Teams / Players", `${overview.total_teams}T / ${overview.total_players}P`],
              ["Pending Approvals", String(overview.pending_players)],
              ["Users / Bids", `${overview.active_users}/${overview.total_users} · ${overview.total_bids} bids`],
            ].map(([k, v]) => (
              <div key={String(k)} className="rounded-xl border border-[#D8DDE8] bg-white p-4">
                <span className="block text-[10.5px] font-bold uppercase tracking-wider text-slate-500">
                  {k}
                </span>
                <b className="font-display mt-1 block text-2xl font-extrabold text-[#070F33]">{v}</b>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="rounded-xl border border-[#D8DDE8] bg-white p-5">
              <div className="flex items-center justify-between border-b border-[#D8DDE8] pb-3">
                <h2 className="font-display text-2xl font-extrabold uppercase text-[#070F33]">
                  Active &amp; Scheduled Auctions
                </h2>
                <button
                  type="button"
                  onClick={() => setTab("leagues")}
                  className="text-xs font-bold text-[#0B1A55] hover:underline cursor-pointer"
                >
                  Manage All →
                </button>
              </div>
              <div className="mt-3 divide-y divide-[#D8DDE8]">
                {leagues.map((lg) => (
                  <div key={lg.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <b className="font-display text-lg text-[#070F33]">
                          {lg.short_code} · {lg.name}
                        </b>
                        <span className="inline-flex items-center gap-1 bg-[#F3F5F9] px-2 py-0.5 text-[10px] font-bold uppercase text-slate-700">
                          {lg.status === "live" && <Radio className="h-3 w-3 text-[#E11D48]" />}
                          {lg.status}
                        </span>
                      </div>
                      <span className="text-xs text-slate-500">
                        {lg.team_count} teams · {lg.sold_count}/{lg.player_count} placed
                      </span>
                    </div>
                    <div className="flex gap-2">
                      <Link
                        to={`/auctions/${lg.id}/control`}
                        className="bg-[#070F33] px-3 py-1.5 text-xs font-bold text-[#F2B84B]"
                      >
                        Control Room
                      </Link>
                      <Link
                        to={`/auctions/${lg.id}/live`}
                        className="border border-[#D8DDE8] px-3 py-1.5 text-xs font-semibold text-slate-800"
                      >
                        Spectator
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section className="rounded-xl border border-[#D8DDE8] bg-white p-5">
              <div className="flex items-center justify-between border-b border-[#D8DDE8] pb-3">
                <h2 className="font-display text-2xl font-extrabold uppercase text-[#070F33]">
                  Pending Player Registrations ({pendingPlayers.length})
                </h2>
                <button
                  type="button"
                  onClick={() => setTab("approvals")}
                  className="text-xs font-bold text-[#0B1A55] hover:underline cursor-pointer"
                >
                  Review Queue →
                </button>
              </div>
              {pendingPlayers.length > 0 ? (
                <div className="mt-3 divide-y divide-[#D8DDE8]">
                  {pendingPlayers.slice(0, 5).map((p) => (
                    <div key={p.id} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                      <div>
                        <b className="text-sm text-slate-900">{p.full_name}</b>
                        <span className="block text-slate-500">
                          {p.league_short_code} · {p.playing_role} · {p.matches_played}M {p.total_runs}R{" "}
                          {p.total_wickets}W
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleModeratePlayer(p.id, "approved")}
                          className="bg-[#0F8A5F] px-2.5 py-1 font-bold text-white cursor-pointer"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => handleModeratePlayer(p.id, "rejected")}
                          className="bg-[#C93A40] px-2.5 py-1 font-bold text-white cursor-pointer"
                        >
                          Reject
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-4 text-sm text-slate-500">No pending player registrations right now.</p>
              )}
            </section>
          </div>
        </div>
      )}

      {/* TAB: USERS & ROLES */}
      {tab === "users" && (
        <div className="space-y-6">
          {isSuperAdmin && (
            <form
              onSubmit={handleCreateUser}
              className="rounded-xl border border-[#D8DDE8] bg-white p-5 space-y-3"
            >
              <h2 className="font-display flex items-center gap-2 text-2xl font-extrabold uppercase text-[#070F33]">
                <UserPlus className="h-5 w-5" />
                Create Platform User
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                <input
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Full Name"
                  className="border border-[#D8DDE8] px-3 py-2 text-sm"
                />
                <input
                  required
                  type="email"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="Email Address"
                  className="border border-[#D8DDE8] px-3 py-2 text-sm"
                />
                <input
                  required
                  type="password"
                  minLength={6}
                  value={newPass}
                  onChange={(e) => setNewPass(e.target.value)}
                  placeholder="Password (min 6)"
                  className="border border-[#D8DDE8] px-3 py-2 text-sm"
                />
                <select
                  value={newRole}
                  onChange={(e) => setNewRole(e.target.value)}
                  className="border border-[#D8DDE8] bg-white px-3 py-2 text-sm"
                >
                  <option value="super_admin">Super Admin</option>
                  <option value="league_organiser">League Organiser</option>
                  <option value="auctioneer">Auctioneer</option>
                  <option value="team_owner">Team Owner</option>
                  <option value="spectator">Spectator</option>
                </select>
                <button
                  type="submit"
                  className="bg-[#070F33] py-2 text-xs font-extrabold uppercase tracking-wider text-[#F2B84B] cursor-pointer"
                >
                  Create Account
                </button>
              </div>
            </form>
          )}

          <section className="rounded-xl border border-[#D8DDE8] bg-white p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-2xl font-extrabold uppercase text-[#070F33]">
                User Directory ({filteredUsers.length})
              </h2>
              <input
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Filter by name or email..."
                className="border border-[#D8DDE8] px-3 py-1.5 text-sm w-64"
              />
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-[#D8DDE8] text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="py-2 pr-4">Name</th>
                    <th className="py-2 pr-4">Email</th>
                    <th className="py-2 pr-4">Role</th>
                    <th className="py-2 pr-4">Status</th>
                    {isSuperAdmin && <th className="py-2">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D8DDE8]">
                  {filteredUsers.map((u) => (
                    <tr key={u.id}>
                      <td className="py-2.5 pr-4 font-semibold text-slate-900">{u.full_name}</td>
                      <td className="py-2.5 pr-4 text-slate-600">{u.email}</td>
                      <td className="py-2.5 pr-4">
                        {isSuperAdmin ? (
                          <select
                            value={u.role}
                            onChange={(e) => handleUpdateUser(u.id, { role: e.target.value })}
                            className="border border-[#D8DDE8] bg-[#F3F5F9] px-2 py-1 text-xs font-semibold"
                          >
                            <option value="super_admin">Super Admin</option>
                            <option value="league_organiser">League Organiser</option>
                            <option value="auctioneer">Auctioneer</option>
                            <option value="team_owner">Team Owner</option>
                            <option value="spectator">Spectator</option>
                          </select>
                        ) : (
                          <span className="text-xs font-bold">{roleLabel(u.role)}</span>
                        )}
                      </td>
                      <td className="py-2.5 pr-4">
                        <span
                          className={`px-2 py-0.5 text-[10px] font-bold uppercase ${
                            u.is_active
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-red-50 text-red-700"
                          }`}
                        >
                          {u.is_active ? "Active" : "Suspended"}
                        </span>
                      </td>
                      {isSuperAdmin && (
                        <td className="py-2.5">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleUpdateUser(u.id, { is_active: !u.is_active })}
                              className="border border-[#D8DDE8] px-2.5 py-1 text-xs font-semibold text-slate-700 cursor-pointer"
                            >
                              {u.is_active ? "Suspend" : "Activate"}
                            </button>
                            {u.id !== user?.id && (
                              <button
                                type="button"
                                onClick={() => handleDeleteUser(u.id, u.full_name)}
                                className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                                title="Delete user"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* TAB: LEAGUES & GOVERNANCE */}
      {tab === "leagues" && (
        <section className="rounded-xl border border-[#D8DDE8] bg-white p-5">
          <h2 className="font-display text-2xl font-extrabold uppercase text-[#070F33]">
            League &amp; Auction Governance
          </h2>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#D8DDE8] text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-2 pr-4">League</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2 pr-4">Organiser</th>
                  <th className="py-2 pr-4">Auctioneer</th>
                  <th className="py-2">Operations</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D8DDE8]">
                {leagues.map((lg) => (
                  <tr key={lg.id}>
                    <td className="py-3 pr-4">
                      <b className="text-slate-900">{lg.name}</b>
                      <span className="block text-xs text-slate-500">
                        {lg.short_code} · {lg.season} · Purse {formatRs(lg.team_purse)}
                      </span>
                    </td>
                    <td className="py-3 pr-4">
                      <select
                        disabled={!isSuperAdmin}
                        value={lg.status}
                        onChange={(e) => handleLeagueGovernance(lg.id, { status: e.target.value })}
                        className="border border-[#D8DDE8] bg-[#F3F5F9] px-2 py-1 text-xs font-bold uppercase"
                      >
                        <option value="draft">Draft</option>
                        <option value="upcoming">Upcoming</option>
                        <option value="live">Live</option>
                        <option value="completed">Completed</option>
                      </select>
                    </td>
                    <td className="py-3 pr-4">
                      <select
                        disabled={!isSuperAdmin}
                        value={lg.organiser_id ?? ""}
                        onChange={(e) =>
                          handleLeagueGovernance(lg.id, {
                            organiser_id: e.target.value ? Number(e.target.value) : null,
                          })
                        }
                        className="border border-[#D8DDE8] bg-white px-2 py-1 text-xs"
                      >
                        <option value="">Unassigned</option>
                        {organisers.map((o) => (
                          <option key={o.id} value={o.id}>
                            {o.full_name}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-3 pr-4">
                      <select
                        disabled={!isSuperAdmin}
                        value={lg.auctioneer_id ?? ""}
                        onChange={(e) =>
                          handleLeagueGovernance(lg.id, {
                            auctioneer_id: e.target.value ? Number(e.target.value) : null,
                          })
                        }
                        className="border border-[#D8DDE8] bg-white px-2 py-1 text-xs"
                      >
                        <option value="">Any Auctioneer</option>
                        {auctioneers.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.full_name}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          to={`/auctions/${lg.id}/control`}
                          className="bg-[#070F33] px-2.5 py-1 text-xs font-bold text-[#F2B84B]"
                        >
                          Control
                        </Link>
                        <Link
                          to={`/leagues/${lg.id}/reports`}
                          className="border border-[#D8DDE8] px-2.5 py-1 text-xs font-semibold text-slate-800"
                        >
                          Report
                        </Link>
                        <button
                          type="button"
                          onClick={() => handleResetAuction(lg.id, lg.name)}
                          className="inline-flex items-center gap-1 border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800 cursor-pointer"
                        >
                          <RotateCcw className="h-3 w-3" />
                          Reset
                        </button>
                        {isSuperAdmin && (
                          <button
                            type="button"
                            onClick={() => handleDeleteLeague(lg.id, lg.name)}
                            className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                            title="Delete league"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB: PLAYER APPROVAL QUEUE */}
      {tab === "approvals" && (
        <section className="rounded-xl border border-[#D8DDE8] bg-white p-5 space-y-3">
          <h2 className="font-display text-2xl font-extrabold uppercase text-[#070F33]">
            Player Registration Moderation Queue ({pendingPlayers.length})
          </h2>
          {pendingPlayers.length > 0 ? (
            <div className="divide-y divide-[#D8DDE8]">
              {pendingPlayers.map((p) => (
                <div key={p.id} className="flex flex-wrap items-center justify-between gap-4 py-3.5">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="bg-[#070F33] px-2 py-0.5 font-display text-xs font-bold text-[#F2B84B]">
                        {p.league_short_code}
                      </span>
                      <b className="text-base text-slate-900">{p.full_name}</b>
                      <span className="text-xs text-slate-500">
                        {p.playing_role} · {p.city || "India"}
                      </span>
                    </div>
                    <div className="text-xs text-slate-600">
                      Career: <b>{p.matches_played}</b> Matches · <b>{p.total_runs}</b> Runs ·{" "}
                      <b>{p.total_wickets}</b> Wickets
                      {p.major_tournaments_won ? ` · Titles: ${p.major_tournaments_won}` : ""}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => downloadPlayerResumePdf(p as unknown as Player)}
                      className="inline-flex items-center gap-1 border border-[#D8DDE8] px-3 py-1.5 text-xs font-bold text-[#0B1A55] cursor-pointer"
                    >
                      <FileText className="h-3.5 w-3.5" />
                      Resume PDF
                    </button>
                    <button
                      type="button"
                      onClick={() => handleModeratePlayer(p.id, "approved")}
                      className="inline-flex items-center gap-1 bg-[#0F8A5F] px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => handleModeratePlayer(p.id, "rejected")}
                      className="inline-flex items-center gap-1 bg-[#C93A40] px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      Reject
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-slate-500">All player registrations have been reviewed.</p>
          )}
        </section>
      )}

      {/* TAB: TEAM OWNER ASSIGNMENT */}
      {tab === "teams" && (
        <section className="rounded-xl border border-[#D8DDE8] bg-white p-5">
          <h2 className="font-display text-2xl font-extrabold uppercase text-[#070F33]">
            Franchise Teams &amp; Owner Accounts
          </h2>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#D8DDE8] text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-2 pr-4">Team</th>
                  <th className="py-2 pr-4">Remaining Purse</th>
                  <th className="py-2 pr-4">Squad</th>
                  <th className="py-2">Assigned Owner Account</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D8DDE8]">
                {teams.map((t) => (
                  <tr key={t.id}>
                    <td className="py-2.5 pr-4">
                      <div className="flex items-center gap-2.5">
                        <TeamShield shortCode={t.short_code} color={t.color} size={26} />
                        <div>
                          <b className="text-slate-900">{t.name}</b>
                          <span className="block text-[11px] text-slate-500">
                            Paddle {t.paddle_number} · {t.owner_name}
                          </span>
                        </div>
                      </div>
                    </td>
                    <td className="py-2.5 pr-4 font-display text-lg font-bold text-[#0F8A5F]">
                      {formatRs(t.remaining_purse)}
                    </td>
                    <td className="py-2.5 pr-4 text-xs">
                      {t.squad_count}/{t.max_squad_size} (Icons {t.icon_count})
                    </td>
                    <td className="py-2.5">
                      <select
                        value={t.owner_user_id ?? ""}
                        onChange={(e) => handleAssignTeamOwner(t.id, e.target.value)}
                        className="border border-[#D8DDE8] bg-white px-2.5 py-1 text-xs"
                      >
                        <option value="">Unlinked</option>
                        {teamOwners.map((ow) => (
                          <option key={ow.id} value={ow.id}>
                            {ow.full_name} ({ow.email})
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB: AUDIT LOGS */}
      {tab === "logs" && (
        <section className="rounded-xl border border-[#D8DDE8] bg-white p-5">
          <h2 className="font-display text-2xl font-extrabold uppercase text-[#070F33]">
            Cross-League Auction Audit Log
          </h2>
          <div className="mt-3 max-h-[520px] overflow-y-auto divide-y divide-[#D8DDE8] text-xs">
            {logs.map((l) => (
              <div key={l.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <div>
                  <span className="mr-2 bg-[#070F33] px-1.5 py-0.5 font-display font-bold text-[#F2B84B]">
                    {l.league_short_code}
                  </span>
                  <b className="mr-2 text-slate-900">{l.event_type}</b>
                  <span className="text-slate-700">{l.message}</span>
                </div>
                <span className="text-slate-400">{new Date(l.created_at).toLocaleString()}</span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
