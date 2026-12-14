import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Plus, MapPin, Calendar, Upload } from "lucide-react";
import { apiFetch } from "../api/client";
import { useAuth } from "../context/AuthContext";
import type { BidIncrementRule, League, User } from "../types";
import { formatRs } from "../utils/format";

export function LeaguesPage() {
  const { user } = useAuth();
  const [leagues, setLeagues] = useState<League[]>([]);
  const [auctioneers, setAuctioneers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const canManage = user && (user.role === "super_admin" || user.role === "league_organiser");

  // Creation form state
  const [name, setName] = useState("");
  const [shortCode, setShortCode] = useState("");
  const [season, setSeason] = useState("Season 1");
  const [location, setLocation] = useState("");
  const [description, setDescription] = useState("");
  const [numTeams, setNumTeams] = useState(5);
  const [numPlayers, setNumPlayers] = useState(15);
  const [auctionDate, setAuctionDate] = useState("2026-12-25");
  const [auctionTime, setAuctionTime] = useState("19:00");
  const [teamPurse, setTeamPurse] = useState(50000);
  const [basePrice, setBasePrice] = useState(2000);
  const [maxSquad, setMaxSquad] = useState(5);
  const [minSquad, setMinSquad] = useState(4);
  const [iconCount, setIconCount] = useState(2);
  const [minIconPrice, setMinIconPrice] = useState(10000);
  const [reserveIcon, setReserveIcon] = useState(true);
  const [iconMode, setIconMode] = useState<"A" | "B">("A");
  const [countdown, setCountdown] = useState(20);
  const [accCountdown, setAccCountdown] = useState(10);
  const [auctionFormat, setAuctionFormat] = useState("Open Ascending Bid");
  const [auctioneerId, setAuctioneerId] = useState<string>("");
  const [increments, setIncrements] = useState<BidIncrementRule[]>([
    { up_to: 5000, increment: 500 },
    { up_to: 10000, increment: 1000 },
    { up_to: null, increment: 2000 },
  ]);
  const [logoFile, setLogoFile] = useState<File | null>(null);

  const load = () => {
    apiFetch<League[]>("/leagues")
      .then(setLeagues)
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
    if (canManage) {
      apiFetch<User[]>("/admin/users?role=auctioneer")
        .then(setAuctioneers)
        .catch(() => {});
    }
  }, [canManage]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const created = await apiFetch<League>("/leagues", {
        method: "POST",
        body: JSON.stringify({
          name,
          short_code: shortCode,
          season,
          location,
          description,
          num_teams: numTeams,
          num_players: numPlayers,
          auction_date: auctionDate,
          auction_time: auctionTime,
          team_purse: teamPurse,
          base_price: basePrice,
          max_squad_size: maxSquad,
          min_squad_size: minSquad,
          icon_players_per_team: iconCount,
          min_icon_price: minIconPrice,
          reserve_icon_purse: reserveIcon,
          icon_selection_mode: iconMode,
          bid_increments: increments,
          countdown_seconds: countdown,
          accelerated_countdown_seconds: accCountdown,
          auction_format: auctionFormat,
          auctioneer_id: auctioneerId ? Number(auctioneerId) : null,
        }),
      });
      if (logoFile) {
        const fd = new FormData();
        fd.append("file", logoFile);
        await apiFetch(`/leagues/${created.id}/logo`, { method: "POST", body: fd });
      }
      setShowCreate(false);
      setName("");
      setShortCode("");
      setLogoFile(null);
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create league");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#D8DDE8] pb-4">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#D99B26]">
            Tournament Directory
          </span>
          <h1 className="font-display text-4xl font-extrabold uppercase text-[#070F33]">
            Explore Cricket Leagues
          </h1>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={() => setShowCreate((v) => !v)}
            className="inline-flex items-center gap-1.5 bg-[#070F33] px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-[#F2B84B] cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            {showCreate ? "Close League Builder" : "Create New League"}
          </button>
        )}
      </div>

      {showCreate && canManage && (
        <form
          onSubmit={handleCreate}
          className="rounded-xl border border-[#D8DDE8] bg-white p-6 space-y-5"
        >
          <div className="border-b border-[#D8DDE8] pb-3">
            <h2 className="font-display text-2xl font-extrabold uppercase text-[#070F33]">
              League Creation &amp; Auction Rule Configuration
            </h2>
            <p className="text-xs text-slate-500">
              Every league runs with independent purse, squad, icon, and increment rules.
            </p>
          </div>

          {error && (
            <div className="border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700">League Name</label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Awadh Tennis Premier League"
                className="mt-1 w-full border border-[#D8DDE8] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Short Code</label>
              <input
                required
                value={shortCode}
                onChange={(e) => setShortCode(e.target.value.toUpperCase())}
                placeholder="ATPL"
                maxLength={10}
                className="mt-1 w-full border border-[#D8DDE8] px-3 py-2 text-sm uppercase"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Season</label>
              <input
                required
                value={season}
                onChange={(e) => setSeason(e.target.value)}
                className="mt-1 w-full border border-[#D8DDE8] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Location</label>
              <input
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Lucknow, UP"
                className="mt-1 w-full border border-[#D8DDE8] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Auction Date</label>
              <input
                type="date"
                value={auctionDate}
                onChange={(e) => setAuctionDate(e.target.value)}
                className="mt-1 w-full border border-[#D8DDE8] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Auction Time</label>
              <input
                type="time"
                value={auctionTime}
                onChange={(e) => setAuctionTime(e.target.value)}
                className="mt-1 w-full border border-[#D8DDE8] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">League Logo</label>
              <label className="mt-1 flex items-center gap-2 border border-dashed border-[#D8DDE8] px-3 py-2 text-xs font-semibold text-slate-600 cursor-pointer">
                <Upload className="h-3.5 w-3.5" />
                <span className="truncate">{logoFile ? logoFile.name : "Upload logo image"}</span>
                <input
                  type="file"
                  accept="image/*"
                  hidden
                  onChange={(e) => setLogoFile(e.target.files?.[0] || null)}
                />
              </label>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">Tournament Description</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="League format, ground rules, and championship overview..."
              className="mt-1 w-full border border-[#D8DDE8] px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Teams Target</label>
              <input
                type="number"
                min={2}
                max={16}
                value={numTeams}
                onChange={(e) => setNumTeams(Number(e.target.value))}
                className="mt-1 w-full border border-[#D8DDE8] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Players Target</label>
              <input
                type="number"
                min={2}
                value={numPlayers}
                onChange={(e) => setNumPlayers(Number(e.target.value))}
                className="mt-1 w-full border border-[#D8DDE8] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Team Purse (Rs)</label>
              <input
                type="number"
                min={1000}
                step={500}
                value={teamPurse}
                onChange={(e) => setTeamPurse(Number(e.target.value))}
                className="mt-1 w-full border border-[#D8DDE8] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Base Price (Rs)</label>
              <input
                type="number"
                min={100}
                step={500}
                value={basePrice}
                onChange={(e) => setBasePrice(Number(e.target.value))}
                className="mt-1 w-full border border-[#D8DDE8] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Min Squad Size</label>
              <input
                type="number"
                min={1}
                value={minSquad}
                onChange={(e) => setMinSquad(Number(e.target.value))}
                className="mt-1 w-full border border-[#D8DDE8] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Max Squad Size</label>
              <input
                type="number"
                min={1}
                value={maxSquad}
                onChange={(e) => setMaxSquad(Number(e.target.value))}
                className="mt-1 w-full border border-[#D8DDE8] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Icon Players / Team</label>
              <input
                type="number"
                min={0}
                max={10}
                value={iconCount}
                onChange={(e) => setIconCount(Number(e.target.value))}
                className="mt-1 w-full border border-[#D8DDE8] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Min Icon Price</label>
              <input
                type="number"
                min={0}
                step={500}
                value={minIconPrice}
                onChange={(e) => setMinIconPrice(Number(e.target.value))}
                className="mt-1 w-full border border-[#D8DDE8] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Icon Selection Mode</label>
              <select
                value={iconMode}
                onChange={(e) => setIconMode(e.target.value as "A" | "B")}
                className="mt-1 w-full border border-[#D8DDE8] bg-white px-2.5 py-2 text-sm"
              >
                <option value="A">After Auction</option>
                <option value="B">Before Auction</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Countdown (sec)</label>
              <input
                type="number"
                min={5}
                max={120}
                value={countdown}
                onChange={(e) => setCountdown(Number(e.target.value))}
                className="mt-1 w-full border border-[#D8DDE8] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Accelerated (sec)</label>
              <input
                type="number"
                min={4}
                max={60}
                value={accCountdown}
                onChange={(e) => setAccCountdown(Number(e.target.value))}
                className="mt-1 w-full border border-[#D8DDE8] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Assign Auctioneer</label>
              <select
                value={auctioneerId}
                onChange={(e) => setAuctioneerId(e.target.value)}
                className="mt-1 w-full border border-[#D8DDE8] bg-white px-2.5 py-2 text-sm"
              >
                <option value="">Any Auctioneer</option>
                {auctioneers.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.full_name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Bid Increment Tiers</label>
              <div className="mt-1.5 space-y-2">
                {increments.map((tier, idx) => (
                  <div key={idx} className="flex items-center gap-2 text-xs">
                    <span className="w-20 text-slate-500">
                      {tier.up_to ? `Up to ${tier.up_to}` : "Above max"}
                    </span>
                    <input
                      type="number"
                      placeholder="Up to (blank = open)"
                      value={tier.up_to ?? ""}
                      onChange={(e) => {
                        const val = e.target.value ? Number(e.target.value) : null;
                        setIncrements((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, up_to: val } : r))
                        );
                      }}
                      className="w-36 border border-[#D8DDE8] px-2.5 py-1.5"
                    />
                    <span className="text-slate-500">step +</span>
                    <input
                      type="number"
                      min={100}
                      value={tier.increment}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setIncrements((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, increment: val } : r))
                        );
                      }}
                      className="w-28 border border-[#D8DDE8] px-2.5 py-1.5"
                    />
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700">Auction Format</label>
                <input
                  value={auctionFormat}
                  onChange={(e) => setAuctionFormat(e.target.value)}
                  className="mt-1 w-full border border-[#D8DDE8] px-3 py-2 text-sm"
                />
              </div>
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={reserveIcon}
                  onChange={(e) => setReserveIcon(e.target.checked)}
                />
                Reserve minimum icon player purse automatically from team balance
              </label>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="border border-[#D8DDE8] px-4 py-2 text-xs font-bold text-slate-700 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="bg-[#070F33] px-5 py-2 text-xs font-extrabold uppercase tracking-wider text-[#F2B84B] cursor-pointer"
            >
              {busy ? "Creating League..." : "Create League"}
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="py-12 text-center text-sm text-slate-500">Loading leagues...</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {leagues.map((lg) => (
            <div
              key={lg.id}
              className="flex flex-col justify-between rounded-xl border border-[#D8DDE8] bg-white overflow-hidden"
            >
              <div className="p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    {lg.logo_url ? (
                      <img
                        src={lg.logo_url}
                        alt={lg.short_code}
                        className="h-10 w-10 object-cover border border-[#D8DDE8]"
                      />
                    ) : (
                      <div className="font-display grid h-10 w-10 place-items-center bg-[#070F33] text-sm font-extrabold text-[#F2B84B]">
                        {lg.short_code}
                      </div>
                    )}
                    <div>
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        {lg.season}
                      </span>
                      <h2 className="font-display text-2xl font-bold uppercase leading-none text-[#070F33]">
                        {lg.name}
                      </h2>
                    </div>
                  </div>
                  <span className="bg-[#F3F5F9] px-2 py-1 text-[10px] font-bold uppercase text-slate-700">
                    {lg.status}
                  </span>
                </div>

                <p className="text-xs leading-relaxed text-slate-600 line-clamp-2">
                  {lg.description || "Independent tennis-ball cricket league."}
                </p>

                <div className="flex flex-wrap gap-3 text-xs text-slate-500">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5" /> {lg.location || "India"}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="h-3.5 w-3.5" /> {lg.auction_date}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2 border-t border-[#D8DDE8] pt-3 text-xs">
                  <div>
                    <span className="block text-slate-400">Purse</span>
                    <b className="font-display text-base text-[#070F33]">{formatRs(lg.team_purse)}</b>
                  </div>
                  <div>
                    <span className="block text-slate-400">Base</span>
                    <b className="font-display text-base text-[#070F33]">{formatRs(lg.base_price)}</b>
                  </div>
                  <div>
                    <span className="block text-slate-400">Roster</span>
                    <b className="font-display text-base text-[#070F33]">
                      {lg.team_count}T / {lg.player_count}P
                    </b>
                  </div>
                </div>
              </div>

              <div className="flex gap-2 border-t border-[#D8DDE8] bg-[#F3F5F9] p-3">
                <Link
                  to={`/leagues/${lg.id}`}
                  className="flex-1 border border-[#D8DDE8] bg-white py-2 text-center text-xs font-bold text-slate-800"
                >
                  League &amp; Rules
                </Link>
                <Link
                  to={`/auctions/${lg.id}/live`}
                  className="flex-1 bg-[#070F33] py-2 text-center text-xs font-bold uppercase tracking-wider text-[#F2B84B]"
                >
                  Auction Stage
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
