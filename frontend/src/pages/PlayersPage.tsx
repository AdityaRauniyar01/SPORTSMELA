import { useEffect, useState } from "react";
import { Plus, Search, Upload, Trash2, FileText, CheckCircle2, Eye, Pencil, Trophy } from "lucide-react";
import { apiFetch } from "../api/client";
import { PlayerPortrait } from "../components/TeamShield";
import { useAuth } from "../context/AuthContext";
import type { League, Player } from "../types";
import { formatRs } from "../utils/format";
import { downloadPlayerResumePdf } from "../utils/pdfExport";

const SPECIALTY_OPTIONS = ["Batsman", "Bowler", "Fielder", "Wicketkeeper", "All-Rounder"];

export function PlayersPage() {
  const { user } = useAuth();
  const [leagues, setLeagues] = useState<League[]>([]);
  const [players, setPlayers] = useState<Player[]>([]);
  const [leagueFilter, setLeagueFilter] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [regFilter, setRegFilter] = useState<string>("");
  const [search, setSearch] = useState("");
  const [formMode, setFormMode] = useState<null | "admin_add" | "self_apply" | "edit">(null);
  const [editingPlayerId, setEditingPlayerId] = useState<number | null>(null);
  const [selectedProfile, setSelectedProfile] = useState<Player | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Registration / Career Credentials Form State
  const [leagueId, setLeagueId] = useState<number>(1);
  const [fullName, setFullName] = useState("");
  const [age, setAge] = useState("23");
  const [city, setCity] = useState("");
  const [playingRole, setPlayingRole] = useState("All-Rounder");
  const [specialties, setSpecialties] = useState<string[]>(["All-Rounder"]);
  const [battingStyle, setBattingStyle] = useState("Right-hand Bat");
  const [bowlingStyle, setBowlingStyle] = useState("Right-arm Medium");
  const [previousTeams, setPreviousTeams] = useState("");
  const [experience, setExperience] = useState("3 Seasons");
  const [category, setCategory] = useState("All-Rounder");
  const [basePrice, setBasePrice] = useState("2000");

  // Career Stats & Achievements
  const [matchesPlayed, setMatchesPlayed] = useState("0");
  const [totalRuns, setTotalRuns] = useState("0");
  const [totalWickets, setTotalWickets] = useState("0");
  const [fieldingDismissals, setFieldingDismissals] = useState("0");
  const [highestScore, setHighestScore] = useState("");
  const [bestBowling, setBestBowling] = useState("");
  const [majorTournamentsWon, setMajorTournamentsWon] = useState("");
  const [careerAchievements, setCareerAchievements] = useState("");
  const [careerBio, setCareerBio] = useState("");
  const [photoFile, setPhotoFile] = useState<File | null>(null);

  const canManage = user && (user.role === "super_admin" || user.role === "league_organiser");

  const loadPlayers = () => {
    const params = new URLSearchParams();
    if (leagueFilter) params.set("league_id", leagueFilter);
    if (statusFilter) params.set("auction_status", statusFilter);
    if (regFilter) params.set("registration_status", regFilter);
    if (search.trim()) params.set("search", search.trim());
    const qs = params.toString() ? `?${params.toString()}` : "";
    apiFetch<Player[]>(`/players${qs}`).then(setPlayers);
  };

  useEffect(() => {
    apiFetch<League[]>("/leagues").then((lgs) => {
      setLeagues(lgs);
      if (lgs[0]) {
        setLeagueId(lgs[0].id);
        setBasePrice(String(lgs[0].base_price));
      }
    });
  }, []);

  useEffect(() => {
    loadPlayers();
  }, [leagueFilter, statusFilter, regFilter, search]);

  const resetForm = () => {
    setFullName("");
    setAge("23");
    setCity("");
    setPlayingRole("All-Rounder");
    setSpecialties(["All-Rounder"]);
    setBattingStyle("Right-hand Bat");
    setBowlingStyle("Right-arm Medium");
    setPreviousTeams("");
    setExperience("3 Seasons");
    setCategory("All-Rounder");
    setMatchesPlayed("0");
    setTotalRuns("0");
    setTotalWickets("0");
    setFieldingDismissals("0");
    setHighestScore("");
    setBestBowling("");
    setMajorTournamentsWon("");
    setCareerAchievements("");
    setCareerBio("");
    setPhotoFile(null);
    setEditingPlayerId(null);
  };

  const openEditForm = (p: Player) => {
    setLeagueId(p.league_id);
    setFullName(p.full_name);
    setAge(p.age ? String(p.age) : "");
    setCity(p.city);
    setPlayingRole(p.playing_role);
    setSpecialties(p.specialties?.length ? p.specialties : [p.playing_role]);
    setBattingStyle(p.batting_style);
    setBowlingStyle(p.bowling_style);
    setPreviousTeams(p.previous_teams);
    setExperience(p.experience);
    setCategory(p.category);
    setBasePrice(String(p.base_price));
    setMatchesPlayed(String(p.matches_played));
    setTotalRuns(String(p.total_runs));
    setTotalWickets(String(p.total_wickets));
    setFieldingDismissals(String(p.fielding_dismissals));
    setHighestScore(p.highest_score);
    setBestBowling(p.best_bowling);
    setMajorTournamentsWon(p.major_tournaments_won);
    setCareerAchievements(p.career_achievements);
    setCareerBio(p.career_bio);
    setPhotoFile(null);
    setEditingPlayerId(p.id);
    setFormMode("edit");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const toggleSpecialty = (spec: string) => {
    setSpecialties((prev) => {
      if (prev.includes(spec)) {
        const next = prev.filter((s) => s !== spec);
        return next.length ? next : [spec];
      }
      return [...prev, spec];
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    setError(null);
    try {
      const payload = {
        league_id: leagueId,
        full_name: fullName,
        age: age ? Number(age) : null,
        city,
        playing_role: playingRole,
        specialties,
        batting_style: battingStyle,
        bowling_style: bowlingStyle,
        previous_teams: previousTeams,
        experience,
        category,
        base_price: Number(basePrice) || 2000,
        matches_played: Math.max(0, Number(matchesPlayed) || 0),
        total_runs: Math.max(0, Number(totalRuns) || 0),
        total_wickets: Math.max(0, Number(totalWickets) || 0),
        fielding_dismissals: Math.max(0, Number(fieldingDismissals) || 0),
        highest_score: highestScore,
        best_bowling: bestBowling,
        major_tournaments_won: majorTournamentsWon,
        career_achievements: careerAchievements,
        career_bio: careerBio,
      };

      let saved: Player;
      if (formMode === "edit" && editingPlayerId) {
        saved = await apiFetch<Player>(`/players/${editingPlayerId}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        setNotice(`Updated career profile for ${saved.full_name}.`);
      } else if (formMode === "self_apply") {
        saved = await apiFetch<Player>("/players/apply", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        setNotice(
          `Registration submitted for ${saved.full_name} (#${saved.player_number}) — awaiting organiser approval.`
        );
      } else {
        saved = await apiFetch<Player>("/players", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        setNotice(`Registered ${saved.full_name} (#${saved.player_number}) in auction pool.`);
      }

      if (photoFile) {
        const fd = new FormData();
        fd.append("file", photoFile);
        await apiFetch(`/players/${saved.id}/photo`, { method: "POST", body: fd });
      }

      resetForm();
      setFormMode(null);
      loadPlayers();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save player registration");
    } finally {
      setBusy(false);
    }
  };

  const handlePhotoUpload = async (pid: number, file: File) => {
    const fd = new FormData();
    fd.append("file", file);
    await apiFetch(`/players/${pid}/photo`, { method: "POST", body: fd });
    loadPlayers();
  };

  const handleBulkImport = async (file: File) => {
    const targetLid = leagueFilter ? Number(leagueFilter) : leagueId;
    const fd = new FormData();
    fd.append("file", file);
    const res = await apiFetch<{ imported: number }>(`/players/import/${targetLid}`, {
      method: "POST",
      body: fd,
    });
    setNotice(`Imported ${res.imported} players into league.`);
    loadPlayers();
  };

  const handleApprove = async (pid: number) => {
    const updated = await apiFetch<Player>(`/players/${pid}/approve`, { method: "POST" });
    setNotice(`Approved ${updated.full_name} for auction pool.`);
    loadPlayers();
  };

  const handleDelete = async (pid: number) => {
    if (!confirm("Remove this player from the pool?")) return;
    await apiFetch(`/players/${pid}`, { method: "DELETE" });
    loadPlayers();
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#D8DDE8] pb-4">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#D99B26]">
            Player Registry &amp; Career Resumes
          </span>
          <h1 className="font-display text-4xl font-extrabold uppercase text-[#070F33]">
            Registered Auction Players ({players.length})
          </h1>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              resetForm();
              setFormMode(formMode === "self_apply" ? null : "self_apply");
            }}
            className="inline-flex items-center gap-1.5 border border-[#070F33] bg-white px-4 py-2 text-xs font-bold uppercase tracking-wider text-[#070F33] hover:bg-slate-50 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            {formMode === "self_apply" ? "Close Form" : "Register as Player"}
          </button>

          {canManage && (
            <>
              <label className="inline-flex items-center gap-1.5 border border-[#D8DDE8] bg-white px-3.5 py-2 text-xs font-bold text-slate-800 cursor-pointer">
                <Upload className="h-3.5 w-3.5" />
                Import CSV / Excel
                <input
                  type="file"
                  accept=".csv,.xlsx"
                  hidden
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleBulkImport(f);
                    e.target.value = "";
                  }}
                />
              </label>
              <button
                type="button"
                onClick={() => {
                  resetForm();
                  setFormMode(formMode === "admin_add" ? null : "admin_add");
                }}
                className="inline-flex items-center gap-1.5 bg-[#070F33] px-4 py-2 text-xs font-bold uppercase tracking-wider text-[#F2B84B] cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                {formMode === "admin_add" ? "Close Form" : "Add Approved Player"}
              </button>
            </>
          )}
        </div>
      </div>

      {notice && (
        <div className="border border-emerald-300 bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-800">
          {notice}
        </div>
      )}
      {error && (
        <div className="border border-red-300 bg-red-50 px-4 py-2 text-xs font-semibold text-red-800">
          {error}
        </div>
      )}

      {/* Comprehensive Player Registration + Career Credentials Form */}
      {formMode && (
        <form
          onSubmit={handleSubmit}
          className="rounded-xl border border-[#D8DDE8] bg-white p-6 space-y-5"
        >
          <div className="border-b border-[#D8DDE8] pb-3">
            <h2 className="font-display text-2xl font-extrabold uppercase text-[#070F33]">
              {formMode === "edit"
                ? "Edit Player Credentials & Career Stats"
                : formMode === "self_apply"
                ? "Player Auction Registration & Career Resume"
                : "Register Approved Player with Career Resume"}
            </h2>
            <p className="text-xs text-slate-500">
              Complete your cricket roles, career runs/wickets/matches, and major tournament wins to
              generate an official downloadable Career Resume PDF.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-[11px] font-semibold uppercase text-slate-600">League</label>
              <select
                value={leagueId}
                disabled={formMode === "edit"}
                onChange={(e) => setLeagueId(Number(e.target.value))}
                className="mt-1 w-full border border-[#D8DDE8] bg-white px-3 py-2 text-sm disabled:opacity-60"
              >
                {leagues.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.short_code} · {l.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase text-slate-600">Full Name</label>
              <input
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Rohit Kumar"
                className="mt-1 w-full border border-[#D8DDE8] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase text-slate-600">Age</label>
              <input
                type="number"
                value={age}
                onChange={(e) => setAge(e.target.value)}
                placeholder="23"
                className="mt-1 w-full border border-[#D8DDE8] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase text-slate-600">City</label>
              <input
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="Lucknow"
                className="mt-1 w-full border border-[#D8DDE8] px-3 py-2 text-sm"
              />
            </div>
          </div>

          {/* Cricket Specialties Multi-Select */}
          <div className="space-y-2">
            <label className="block text-[11px] font-semibold uppercase text-slate-600">
              Player Capabilities / Specialties (Select all that apply)
            </label>
            <div className="flex flex-wrap gap-2">
              {SPECIALTY_OPTIONS.map((spec) => {
                const active = specialties.includes(spec);
                return (
                  <button
                    key={spec}
                    type="button"
                    onClick={() => toggleSpecialty(spec)}
                    className={`border px-3 py-1.5 text-xs font-bold uppercase tracking-wider cursor-pointer ${
                      active
                        ? "border-[#070F33] bg-[#070F33] text-[#F2B84B]"
                        : "border-[#D8DDE8] bg-[#F3F5F9] text-slate-700"
                    }`}
                  >
                    {spec}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div>
              <label className="block text-[11px] font-semibold uppercase text-slate-600">Primary Role</label>
              <select
                value={playingRole}
                onChange={(e) => setPlayingRole(e.target.value)}
                className="mt-1 w-full border border-[#D8DDE8] bg-white px-3 py-2 text-sm"
              >
                <option value="All-Rounder">All-Rounder</option>
                <option value="Batsman">Batsman</option>
                <option value="Opening Batter">Opening Batter</option>
                <option value="Power Hitter">Power Hitter</option>
                <option value="Bowler">Bowler</option>
                <option value="Strike Bowler">Strike Bowler</option>
                <option value="Wicketkeeper">Wicketkeeper</option>
                <option value="Keeper-Batter">Keeper-Batter</option>
                <option value="Fielder">Fielder</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase text-slate-600">Batting Style</label>
              <input
                value={battingStyle}
                onChange={(e) => setBattingStyle(e.target.value)}
                className="mt-1 w-full border border-[#D8DDE8] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase text-slate-600">Bowling Style</label>
              <input
                value={bowlingStyle}
                onChange={(e) => setBowlingStyle(e.target.value)}
                className="mt-1 w-full border border-[#D8DDE8] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase text-slate-600">Experience</label>
              <input
                value={experience}
                onChange={(e) => setExperience(e.target.value)}
                placeholder="e.g. 5 Seasons"
                className="mt-1 w-full border border-[#D8DDE8] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase text-slate-600">Base Price (Rs)</label>
              <input
                type="number"
                value={basePrice}
                onChange={(e) => setBasePrice(e.target.value)}
                className="mt-1 w-full border border-[#D8DDE8] px-3 py-2 text-sm"
              />
            </div>
          </div>

          {/* Career Statistics */}
          <div className="border-t border-[#D8DDE8] pt-4">
            <h3 className="font-display mb-3 text-xl font-bold uppercase text-[#070F33]">
              Career Statistics &amp; Milestones
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              <div>
                <label className="block text-[11px] font-semibold uppercase text-slate-600">
                  Matches Played
                </label>
                <input
                  type="number"
                  min={0}
                  value={matchesPlayed}
                  onChange={(e) => setMatchesPlayed(e.target.value)}
                  className="mt-1 w-full border border-[#D8DDE8] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase text-slate-600">
                  Total Runs
                </label>
                <input
                  type="number"
                  min={0}
                  value={totalRuns}
                  onChange={(e) => setTotalRuns(e.target.value)}
                  className="mt-1 w-full border border-[#D8DDE8] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase text-slate-600">
                  Wickets Taken
                </label>
                <input
                  type="number"
                  min={0}
                  value={totalWickets}
                  onChange={(e) => setTotalWickets(e.target.value)}
                  className="mt-1 w-full border border-[#D8DDE8] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase text-slate-600">
                  Catches / Stumpings
                </label>
                <input
                  type="number"
                  min={0}
                  value={fieldingDismissals}
                  onChange={(e) => setFieldingDismissals(e.target.value)}
                  className="mt-1 w-full border border-[#D8DDE8] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase text-slate-600">
                  Highest Score
                </label>
                <input
                  value={highestScore}
                  onChange={(e) => setHighestScore(e.target.value)}
                  placeholder="e.g. 88*"
                  className="mt-1 w-full border border-[#D8DDE8] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase text-slate-600">
                  Best Bowling
                </label>
                <input
                  value={bestBowling}
                  onChange={(e) => setBestBowling(e.target.value)}
                  placeholder="e.g. 4/11"
                  className="mt-1 w-full border border-[#D8DDE8] px-3 py-2 text-sm"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] font-semibold uppercase text-slate-600">
                Major Tournaments Won (comma or line separated)
              </label>
              <textarea
                rows={2}
                value={majorTournamentsWon}
                onChange={(e) => setMajorTournamentsWon(e.target.value)}
                placeholder="e.g. TBCCL Season 2 Champion, Purvanchal Night Cup 2025"
                className="mt-1 w-full border border-[#D8DDE8] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase text-slate-600">
                Career Awards &amp; Highlights (MVP, Best Bowler, etc.)
              </label>
              <textarea
                rows={2}
                value={careerAchievements}
                onChange={(e) => setCareerAchievements(e.target.value)}
                placeholder="e.g. Player of the Tournament 2025, 3x Man of the Match in Finals"
                className="mt-1 w-full border border-[#D8DDE8] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase text-slate-600">
                Previous Teams &amp; Clubs
              </label>
              <input
                value={previousTeams}
                onChange={(e) => setPreviousTeams(e.target.value)}
                placeholder="e.g. Gorakhpur Strikers, Awadh Royals"
                className="mt-1 w-full border border-[#D8DDE8] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase text-slate-600">
                Player Photo (for Auction Stage &amp; Resume PDF)
              </label>
              <label className="mt-1 flex items-center gap-2 border border-dashed border-[#D8DDE8] px-3 py-2 text-xs font-semibold text-slate-700 cursor-pointer">
                <Upload className="h-3.5 w-3.5" />
                <span className="truncate">{photoFile ? photoFile.name : "Upload portrait image"}</span>
                <input
                  type="file"
                  accept="image/*"
                  hidden
                  onChange={(e) => setPhotoFile(e.target.files?.[0] || null)}
                />
              </label>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold uppercase text-slate-600">
              Career Summary / Scouting Bio
            </label>
            <textarea
              rows={2}
              value={careerBio}
              onChange={(e) => setCareerBio(e.target.value)}
              placeholder="Describe your playing style, strengths under floodlights, and key moments..."
              className="mt-1 w-full border border-[#D8DDE8] px-3 py-2 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                resetForm();
                setFormMode(null);
              }}
              className="border border-[#D8DDE8] px-4 py-2 text-xs font-bold text-slate-700 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="bg-[#070F33] px-5 py-2 text-xs font-extrabold uppercase tracking-wider text-[#F2B84B] disabled:opacity-50 cursor-pointer"
            >
              {busy
                ? "Saving..."
                : formMode === "edit"
                ? "Save Career Updates"
                : formMode === "self_apply"
                ? "Submit Registration & Resume"
                : "Register Player"}
            </button>
          </div>
        </form>
      )}

      {/* Search & Filters */}
      <div className="flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, city, role, specialty, or tournament won..."
            className="w-full border border-[#D8DDE8] bg-white pl-9 pr-3 py-2 text-sm"
          />
        </div>
        <select
          value={leagueFilter}
          onChange={(e) => setLeagueFilter(e.target.value)}
          className="border border-[#D8DDE8] bg-white px-3 py-2 text-xs font-semibold"
        >
          <option value="">All Leagues</option>
          {leagues.map((l) => (
            <option key={l.id} value={l.id}>
              {l.short_code} · {l.name}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="border border-[#D8DDE8] bg-white px-3 py-2 text-xs font-semibold"
        >
          <option value="">All Auction Status</option>
          <option value="pool">In Pool</option>
          <option value="sold">Sold</option>
          <option value="icon">Icon</option>
          <option value="unsold">Unsold</option>
        </select>
        <select
          value={regFilter}
          onChange={(e) => setRegFilter(e.target.value)}
          className="border border-[#D8DDE8] bg-white px-3 py-2 text-xs font-semibold"
        >
          <option value="">All Registrations</option>
          <option value="approved">Approved</option>
          <option value="pending">Pending Approval</option>
        </select>
      </div>

      {/* Cricket Auction Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {players.map((p) => (
          <div
            key={p.id}
            className="rounded-xl border border-[#D8DDE8] bg-white overflow-hidden flex flex-col"
          >
            <div className="flex items-end gap-3 bg-[#070F33] p-3.5 text-white">
              <PlayerPortrait
                photoUrl={p.photo_url}
                playerNumber={p.player_number}
                name={p.full_name}
                borderColor={p.team_color || "#f2b84b"}
                className="w-20"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10px] font-bold uppercase tracking-widest text-[#38BDF8]">
                    {p.category}
                  </span>
                  {p.registration_status === "pending" && (
                    <span className="bg-amber-400 px-1.5 py-0.5 text-[9px] font-extrabold uppercase text-slate-950">
                      Pending
                    </span>
                  )}
                </div>
                <h3 className="font-display truncate text-2xl font-extrabold uppercase leading-tight">
                  {p.full_name}
                </h3>
                <span className="text-xs text-slate-300">
                  {p.playing_role} · {p.city || "India"}
                </span>
              </div>
            </div>

            <div className="p-3.5 text-xs space-y-2.5 flex-1">
              {/* Specialties pills */}
              <div className="flex flex-wrap gap-1">
                {(p.specialties?.length ? p.specialties : [p.playing_role]).map((sp) => (
                  <span
                    key={sp}
                    className="border border-[#D8DDE8] bg-[#F3F5F9] px-1.5 py-0.5 text-[10px] font-bold uppercase text-[#070F33]"
                  >
                    {sp}
                  </span>
                ))}
              </div>

              {/* Career Stats Strip */}
              <div className="grid grid-cols-3 gap-1 border border-[#D8DDE8] bg-[#F3F5F9] p-2 text-center">
                <div>
                  <span className="block text-[9px] font-semibold uppercase text-slate-500">Matches</span>
                  <b className="font-display text-base text-[#070F33]">{p.matches_played}</b>
                </div>
                <div>
                  <span className="block text-[9px] font-semibold uppercase text-slate-500">Runs</span>
                  <b className="font-display text-base text-[#070F33]">{p.total_runs}</b>
                </div>
                <div>
                  <span className="block text-[9px] font-semibold uppercase text-slate-500">Wickets</span>
                  <b className="font-display text-base text-[#070F33]">{p.total_wickets}</b>
                </div>
              </div>

              {p.major_tournaments_won && (
                <div className="flex items-start gap-1.5 text-[11px] text-slate-600">
                  <Trophy className="h-3.5 w-3.5 shrink-0 text-[#D99B26] mt-0.5" />
                  <span className="line-clamp-2">{p.major_tournaments_won}</span>
                </div>
              )}

              <div className="flex justify-between text-slate-600 pt-1 border-t border-[#D8DDE8]">
                <span>Auction Status</span>
                <b
                  className={
                    p.auction_status === "sold" || p.auction_status === "icon"
                      ? "text-[#0F8A5F]"
                      : p.auction_status === "unsold"
                      ? "text-[#C93A40]"
                      : "text-[#070F33]"
                  }
                >
                  {p.auction_status === "sold" || p.auction_status === "icon"
                    ? `${p.auction_status.toUpperCase()} · ${p.team_short_code} ${formatRs(p.sold_price)}`
                    : p.auction_status.toUpperCase()}
                </b>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#D8DDE8] bg-[#F3F5F9] px-3.5 py-2 text-xs">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedProfile(p)}
                  className="inline-flex items-center gap-1 font-bold text-[#070F33] hover:underline cursor-pointer"
                >
                  <Eye className="h-3.5 w-3.5" />
                  Profile
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadPlayerResumePdf(p, leagues.find((l) => l.id === p.league_id) || null)
                  }
                  className="inline-flex items-center gap-1 font-bold text-[#0B1A55] hover:underline cursor-pointer"
                >
                  <FileText className="h-3.5 w-3.5" />
                  Resume PDF
                </button>
              </div>

              {canManage && (
                <div className="flex items-center gap-2">
                  {p.registration_status === "pending" && (
                    <button
                      type="button"
                      onClick={() => handleApprove(p.id)}
                      className="inline-flex items-center gap-1 font-bold text-[#0F8A5F] cursor-pointer"
                      title="Approve for auction"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Approve
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => openEditForm(p)}
                    className="text-slate-600 hover:text-[#070F33] cursor-pointer"
                    title="Edit credentials"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <label className="cursor-pointer font-semibold text-[#0B1A55] hover:underline">
                    Photo
                    <input
                      type="file"
                      accept="image/*"
                      hidden
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handlePhotoUpload(p.id, f);
                        e.target.value = "";
                      }}
                    />
                  </label>
                  {p.auction_status !== "sold" && p.auction_status !== "icon" && (
                    <button
                      type="button"
                      onClick={() => handleDelete(p.id)}
                      className="text-slate-400 hover:text-red-600 cursor-pointer"
                      aria-label="Delete player"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Player Career Profile Modal */}
      {selectedProfile && (
        <div
          onClick={() => setSelectedProfile(null)}
          className="fixed inset-0 z-50 grid place-items-center bg-slate-950/70 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-xl border border-[#1D2C6B] bg-white shadow-2xl"
          >
            <div className="flex items-end gap-4 bg-[#070F33] p-5 text-white">
              <PlayerPortrait
                photoUrl={selectedProfile.photo_url}
                playerNumber={selectedProfile.player_number}
                name={selectedProfile.full_name}
                borderColor={selectedProfile.team_color || "#f2b84b"}
                className="w-24"
              />
              <div className="min-w-0 flex-1">
                <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#F2B84B]">
                  Player #{selectedProfile.player_number} &middot; {selectedProfile.category}
                </span>
                <h2 className="font-display text-4xl font-extrabold uppercase leading-none">
                  {selectedProfile.full_name}
                </h2>
                <p className="mt-1 text-xs text-slate-300">
                  {selectedProfile.playing_role} &middot; {selectedProfile.city || "India"} &middot;{" "}
                  {selectedProfile.age ? `${selectedProfile.age} yrs` : ""} &middot;{" "}
                  {selectedProfile.experience}
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {selectedProfile.specialties.map((s) => (
                    <span
                      key={s}
                      className="bg-white/10 border-l-2 border-[#F2B84B] px-2 py-0.5 text-[10px] font-bold uppercase"
                    >
                      {s}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div className="p-5 space-y-4">
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-center">
                {[
                  ["Matches", selectedProfile.matches_played],
                  ["Runs", selectedProfile.total_runs],
                  ["Wickets", selectedProfile.total_wickets],
                  ["Catches/St", selectedProfile.fielding_dismissals],
                  ["High Score", selectedProfile.highest_score || "—"],
                  ["Best Bowl", selectedProfile.best_bowling || "—"],
                ].map(([k, v]) => (
                  <div key={String(k)} className="border border-[#D8DDE8] bg-[#F3F5F9] p-2.5">
                    <span className="block text-[9.5px] font-bold uppercase text-slate-500">{k}</span>
                    <b className="font-display text-xl text-[#070F33]">{v}</b>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="border border-[#D8DDE8] p-3">
                  <span className="block font-bold uppercase text-slate-500">Styles &amp; Base</span>
                  <p className="mt-1 text-slate-800">
                    Bat: <b>{selectedProfile.batting_style}</b>
                    <br />
                    Bowl: <b>{selectedProfile.bowling_style}</b>
                    <br />
                    Base Price: <b>{formatRs(selectedProfile.base_price)}</b>
                  </p>
                </div>
                <div className="border border-[#D8DDE8] p-3">
                  <span className="block font-bold uppercase text-slate-500">Previous Teams</span>
                  <p className="mt-1 text-slate-800">
                    {selectedProfile.previous_teams || "None listed"}
                  </p>
                </div>
              </div>

              <div>
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Major Tournaments Won
                </h4>
                <p className="mt-1 text-sm text-slate-800">
                  {selectedProfile.major_tournaments_won || "No major tournaments listed yet."}
                </p>
              </div>

              {(selectedProfile.career_achievements || selectedProfile.career_bio) && (
                <div className="space-y-2 border-t border-[#D8DDE8] pt-3">
                  {selectedProfile.career_achievements && (
                    <div>
                      <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        Career Awards &amp; Achievements
                      </h4>
                      <p className="mt-0.5 text-sm text-slate-800">
                        {selectedProfile.career_achievements}
                      </p>
                    </div>
                  )}
                  {selectedProfile.career_bio && (
                    <div>
                      <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        Player Bio
                      </h4>
                      <p className="mt-0.5 text-sm text-slate-700">{selectedProfile.career_bio}</p>
                    </div>
                  )}
                </div>
              )}

              <div className="flex flex-wrap justify-between gap-2 border-t border-[#D8DDE8] pt-4">
                <button
                  type="button"
                  onClick={() =>
                    downloadPlayerResumePdf(
                      selectedProfile,
                      leagues.find((l) => l.id === selectedProfile.league_id) || null
                    )
                  }
                  className="inline-flex items-center gap-2 bg-[#070F33] px-4 py-2 text-xs font-extrabold uppercase tracking-wider text-[#F2B84B] cursor-pointer"
                >
                  <FileText className="h-4 w-4" />
                  Download Career Resume PDF
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedProfile(null)}
                  className="border border-[#D8DDE8] px-4 py-2 text-xs font-bold text-slate-700 cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
