import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Plus, Trash2 } from "lucide-react";
import { apiFetch } from "../api/client";
import { TeamShield } from "../components/TeamShield";
import { useAuth } from "../context/AuthContext";
import type { League, Team } from "../types";
import { formatRs } from "../utils/format";

export function TeamsPage() {
  const { user } = useAuth();
  const [leagues, setLeagues] = useState<League[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [leagueFilter, setLeagueFilter] = useState<string>("");
  const [showForm, setShowForm] = useState(false);

  const [leagueId, setLeagueId] = useState<number>(1);
  const [name, setName] = useState("");
  const [shortCode, setShortCode] = useState("");
  const [color, setColor] = useState("#f2b84b");
  const [ownerName, setOwnerName] = useState("");
  const [error, setError] = useState<string | null>(null);

  const canManage = user && (user.role === "super_admin" || user.role === "league_organiser");

  const load = () => {
    const q = leagueFilter ? `?league_id=${leagueFilter}` : "";
    apiFetch<Team[]>(`/teams${q}`).then(setTeams);
  };

  useEffect(() => {
    apiFetch<League[]>("/leagues").then((lgs) => {
      setLeagues(lgs);
      if (lgs[0]) setLeagueId(lgs[0].id);
    });
  }, []);

  useEffect(() => {
    load();
  }, [leagueFilter]);

  const handleAddTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch<Team>("/teams", {
        method: "POST",
        body: JSON.stringify({
          league_id: leagueId,
          name,
          short_code: shortCode,
          color,
          owner_name: ownerName,
        }),
      });
      setName("");
      setShortCode("");
      setOwnerName("");
      setShowForm(false);
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create team");
    }
  };

  const handleDelete = async (tid: number) => {
    if (!confirm("Delete this team?")) return;
    await apiFetch(`/teams/${tid}`, { method: "DELETE" });
    load();
  };

  const leagueMap = Object.fromEntries(leagues.map((l) => [l.id, l]));

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#D8DDE8] pb-4">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#D99B26]">
            Franchises &amp; Purses
          </span>
          <h1 className="font-display text-4xl font-extrabold uppercase text-[#070F33]">
            Registered Teams
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={leagueFilter}
            onChange={(e) => setLeagueFilter(e.target.value)}
            className="border border-[#D8DDE8] bg-white px-3 py-2 text-xs font-semibold text-slate-800"
          >
            <option value="">All Leagues</option>
            {leagues.map((l) => (
              <option key={l.id} value={l.id}>
                {l.short_code} · {l.name}
              </option>
            ))}
          </select>

          {canManage && (
            <button
              type="button"
              onClick={() => setShowForm((v) => !v)}
              className="inline-flex items-center gap-1.5 bg-[#070F33] px-4 py-2 text-xs font-bold uppercase tracking-wider text-[#F2B84B] cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Add Team
            </button>
          )}
        </div>
      </div>

      {showForm && canManage && (
        <form
          onSubmit={handleAddTeam}
          className="rounded-xl border border-[#D8DDE8] bg-white p-5 space-y-4"
        >
          <h2 className="font-display text-2xl font-extrabold uppercase text-[#070F33]">
            Register Franchise Team
          </h2>
          {error && <p className="text-xs font-semibold text-red-600">{error}</p>}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <select
              value={leagueId}
              onChange={(e) => setLeagueId(Number(e.target.value))}
              className="border border-[#D8DDE8] bg-white px-3 py-2 text-sm"
            >
              {leagues.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.short_code} · {l.name}
                </option>
              ))}
            </select>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Team Name (e.g. Varanasi)"
              className="border border-[#D8DDE8] px-3 py-2 text-sm"
            />
            <input
              required
              value={shortCode}
              onChange={(e) => setShortCode(e.target.value.toUpperCase())}
              placeholder="Code (e.g. VNS)"
              maxLength={6}
              className="border border-[#D8DDE8] px-3 py-2 text-sm uppercase"
            />
            <input
              value={ownerName}
              onChange={(e) => setOwnerName(e.target.value)}
              placeholder="Team Owner Name"
              className="border border-[#D8DDE8] px-3 py-2 text-sm"
            />
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={color}
                onChange={(e) => setColor(e.target.value)}
                className="h-9 w-12 border border-[#D8DDE8] p-0.5"
              />
              <button
                type="submit"
                className="flex-1 bg-[#070F33] py-2 text-xs font-bold uppercase text-[#F2B84B] cursor-pointer"
              >
                Save Team
              </button>
            </div>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {teams.map((t) => (
          <div
            key={t.id}
            className="rounded-xl border border-[#D8DDE8] border-t-4 bg-white p-5 space-y-4"
            style={{ borderTopColor: t.color }}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <TeamShield shortCode={t.short_code} color={t.color} size={40} />
                <div className="min-w-0">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    {leagueMap[t.league_id]?.short_code || "LEAGUE"} &middot; Paddle {t.paddle_number}
                  </span>
                  <h2 className="font-display truncate text-2xl font-extrabold uppercase leading-none text-[#070F33]">
                    {t.name}
                  </h2>
                  <span className="text-xs text-slate-500">{t.owner_name || "Franchise Owner"}</span>
                </div>
              </div>
              {canManage && (
                <button
                  type="button"
                  onClick={() => handleDelete(t.id)}
                  className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                  aria-label="Delete team"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>

            <div className="grid grid-cols-3 gap-2 border-y border-[#D8DDE8] py-2.5 text-xs">
              <div>
                <span className="block text-slate-400">Remaining</span>
                <b className="font-display text-lg text-[#0F8A5F]">{formatRs(t.remaining_purse)}</b>
              </div>
              <div>
                <span className="block text-slate-400">Spent</span>
                <b className="font-display text-lg text-[#070F33]">{formatRs(t.total_spent)}</b>
              </div>
              <div>
                <span className="block text-slate-400">Squad</span>
                <b className="font-display text-lg text-[#070F33]">
                  {t.squad_count}/{t.max_squad_size}
                </b>
              </div>
            </div>

            <Link
              to={`/teams/${t.id}`}
              className="block w-full border border-[#D8DDE8] bg-[#F3F5F9] py-2 text-center text-xs font-bold uppercase tracking-wider text-[#070F33] hover:bg-slate-100"
            >
              Open Team Dashboard →
            </Link>
          </div>
        ))}
      </div>
    </div>
  );
}
