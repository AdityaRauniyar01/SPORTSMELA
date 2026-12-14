import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

const DEMO_ACCOUNTS = [
  { role: "Super Admin", email: "admin@sportsmela.in", pass: "Admin@123" },
  { role: "League Organiser", email: "organiser@sportsmela.in", pass: "Organiser@123" },
  { role: "Auctioneer", email: "auctioneer@sportsmela.in", pass: "Auctioneer@123" },
  { role: "Team Owner (GKP)", email: "owner@sportsmela.in", pass: "Owner@123" },
  { role: "Spectator", email: "spectator@sportsmela.in", pass: "Spectator@123" },
];

export function LoginPage() {
  const { login, loginWithGoogle } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await login(email, password);
      navigate("/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setBusy(false);
    }
  };

  const handleGoogle = async () => {
    setBusy(true);
    setError(null);
    try {
      await loginWithGoogle("league_organiser");
      navigate("/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Google sign-in failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <form
          onSubmit={handleSubmit}
          className="rounded-xl border border-[#D8DDE8] bg-white p-6 space-y-4"
        >
          <div>
            <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#D99B26]">
              Sportsmela Account
            </span>
            <h1 className="font-display text-3xl font-extrabold uppercase text-[#070F33]">
              Sign In
            </h1>
          </div>

          {error && (
            <div className="border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="organiser@sportsmela.in"
              className="mt-1 w-full border border-[#D8DDE8] px-3 py-2 text-sm focus:border-[#070F33] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">Password</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="mt-1 w-full border border-[#D8DDE8] px-3 py-2 text-sm focus:border-[#070F33] focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={busy}
            className="w-full bg-[#070F33] py-2.5 text-xs font-extrabold uppercase tracking-wider text-[#F2B84B] disabled:opacity-50 cursor-pointer"
          >
            {busy ? "Signing in..." : "Sign In"}
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={handleGoogle}
            className="w-full border border-[#D8DDE8] bg-[#F3F5F9] py-2.5 text-xs font-bold uppercase tracking-wider text-[#070F33] hover:bg-slate-200 disabled:opacity-50 cursor-pointer"
          >
            Continue with Google (Firebase Auth)
          </button>

          <p className="text-xs text-slate-600">
            New to Sportsmela?{" "}
            <Link to="/register" className="font-bold text-[#070F33] underline">
              Create an account
            </Link>
          </p>
        </form>

        <div className="rounded-xl border border-[#D8DDE8] bg-white p-6 space-y-3">
          <h2 className="font-display text-2xl font-extrabold uppercase text-[#070F33]">
            Quick Demo Role Access
          </h2>
          <p className="text-xs text-slate-600">
            Select any seeded role account below to inspect role-based permissions and test the TBCCL
            Season 3 live auction.
          </p>
          <div className="space-y-2 pt-1">
            {DEMO_ACCOUNTS.map((acc) => (
              <button
                key={acc.email}
                type="button"
                onClick={() => {
                  setEmail(acc.email);
                  setPassword(acc.pass);
                }}
                className="flex w-full items-center justify-between border border-[#D8DDE8] bg-[#F3F5F9] px-3 py-2 text-left text-xs hover:border-[#070F33] cursor-pointer"
              >
                <div>
                  <b className="block text-slate-900">{acc.role}</b>
                  <span className="text-slate-500">{acc.email}</span>
                </div>
                <span className="font-bold text-[#0B1A55]">Fill</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("league_organiser");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await register(fullName, email, password, role);
      navigate("/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Registration failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-12 sm:px-6">
      <form
        onSubmit={handleSubmit}
        className="rounded-xl border border-[#D8DDE8] bg-white p-6 space-y-4"
      >
        <div>
          <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#D99B26]">
            Join Sportsmela
          </span>
          <h1 className="font-display text-3xl font-extrabold uppercase text-[#070F33]">
            Create Account
          </h1>
        </div>

        {error && (
          <div className="border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
            {error}
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold text-slate-700">Full Name</label>
          <input
            type="text"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Aditya Rauniyar"
            className="mt-1 w-full border border-[#D8DDE8] px-3 py-2 text-sm"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700">Email</label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="mt-1 w-full border border-[#D8DDE8] px-3 py-2 text-sm"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700">Password</label>
          <input
            type="password"
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Minimum 6 characters"
            className="mt-1 w-full border border-[#D8DDE8] px-3 py-2 text-sm"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700">Account Role</label>
          <select
            value={role}
            onChange={(e) => setRole(e.target.value)}
            className="mt-1 w-full border border-[#D8DDE8] bg-white px-3 py-2 text-sm"
          >
            <option value="league_organiser">League Organiser</option>
            <option value="auctioneer">Auctioneer</option>
            <option value="team_owner">Team Owner</option>
            <option value="spectator">Spectator</option>
          </select>
        </div>

        <button
          type="submit"
          disabled={busy}
          className="w-full bg-[#070F33] py-2.5 text-xs font-extrabold uppercase tracking-wider text-[#F2B84B] disabled:opacity-50 cursor-pointer"
        >
          {busy ? "Creating account..." : "Create Account"}
        </button>

        <p className="text-xs text-slate-600">
          Already registered?{" "}
          <Link to="/login" className="font-bold text-[#070F33] underline">
            Sign in
          </Link>
        </p>
      </form>
    </div>
  );
}
