import { useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { Menu, X, Radio, LogOut, LayoutDashboard } from "lucide-react";
import { BrandLogo } from "./BrandLogo";
import { useAuth } from "../context/AuthContext";
import { roleLabel } from "../utils/format";

const NAV_ITEMS = [
  { to: "/", label: "Home" },
  { to: "/leagues", label: "Explore Leagues" },
  { to: "/auctions", label: "Live Auctions" },
  { to: "/teams", label: "Teams" },
  { to: "/players", label: "Players" },
  { to: "/history", label: "Auction History" },
  { to: "/about", label: "About Sportsmela" },
];

export function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-[#D8DDE8] bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-2.5 sm:px-6">
        <Link to="/" onClick={() => setMobileOpen(false)}>
          <BrandLogo />
        </Link>

        <nav className="hidden lg:flex items-center gap-1">
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === "/"}
              className={({ isActive }) =>
                `px-3 py-2 text-[13px] font-semibold tracking-tight transition-colors border-b-2 ${
                  isActive
                    ? "border-[#D99B26] text-[#070F33]"
                    : "border-transparent text-slate-600 hover:text-[#070F33]"
                }`
              }
            >
              {item.label === "Live Auctions" ? (
                <span className="inline-flex items-center gap-1.5">
                  <Radio className="h-3.5 w-3.5 text-[#E11D48]" />
                  {item.label}
                </span>
              ) : (
                item.label
              )}
            </NavLink>
          ))}
        </nav>

        <div className="hidden lg:flex items-center gap-2.5">
          {user ? (
            <>
              {(user.role === "super_admin" || user.role === "league_organiser") && (
                <Link
                  to="/admin"
                  className="bg-[#070F33] px-3 py-1.5 text-xs font-extrabold uppercase tracking-wider text-[#F2B84B] hover:bg-[#0B1A55]"
                >
                  Admin Panel
                </Link>
              )}
              <Link
                to="/dashboard"
                className="inline-flex items-center gap-2 border border-[#D8DDE8] bg-[#F3F5F9] px-3 py-1.5 text-xs font-semibold text-[#0F172A] hover:border-slate-400"
              >
                <LayoutDashboard className="h-3.5 w-3.5 text-[#0B1A55]" />
                <span>{user.full_name}</span>
                <span className="bg-[#070F33] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#F2B84B]">
                  {roleLabel(user.role)}
                </span>
              </Link>
              <button
                type="button"
                onClick={() => {
                  logout();
                  navigate("/");
                }}
                className="inline-flex items-center gap-1.5 border border-[#D8DDE8] px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign out
              </button>
            </>
          ) : (
            <>
              <Link
                to="/login"
                className="px-3.5 py-2 text-xs font-semibold text-slate-700 hover:text-[#070F33]"
              >
                Login
              </Link>
              <Link
                to="/register"
                className="bg-[#070F33] px-4 py-2 text-xs font-bold uppercase tracking-wider text-[#F2B84B] hover:bg-[#0B1A55]"
              >
                Register
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          className="lg:hidden border border-[#D8DDE8] p-2 text-[#070F33]"
          onClick={() => setMobileOpen((v) => !v)}
          aria-label="Toggle navigation"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="lg:hidden border-t border-[#D8DDE8] bg-white px-4 py-3 space-y-1">
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === "/"}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `block px-3 py-2 text-sm font-semibold ${
                  isActive ? "bg-[#F3F5F9] text-[#070F33] border-l-4 border-[#F2B84B]" : "text-slate-600"
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}
          <div className="pt-2 border-t border-[#D8DDE8] flex flex-wrap gap-2">
            {user ? (
              <>
                {(user.role === "super_admin" || user.role === "league_organiser") && (
                  <Link
                    to="/admin"
                    onClick={() => setMobileOpen(false)}
                    className="flex-1 bg-[#F2B84B] px-3 py-2 text-center text-xs font-extrabold uppercase tracking-wider text-[#1a1405]"
                  >
                    Admin Panel
                  </Link>
                )}
                <Link
                  to="/dashboard"
                  onClick={() => setMobileOpen(false)}
                  className="flex-1 bg-[#070F33] px-3 py-2 text-center text-xs font-bold uppercase tracking-wider text-[#F2B84B]"
                >
                  Dashboard ({roleLabel(user.role)})
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    logout();
                    setMobileOpen(false);
                    navigate("/");
                  }}
                  className="border border-[#D8DDE8] px-3 py-2 text-xs font-semibold text-slate-700"
                >
                  Sign out
                </button>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  onClick={() => setMobileOpen(false)}
                  className="flex-1 border border-[#D8DDE8] px-3 py-2 text-center text-xs font-semibold text-slate-800"
                >
                  Login
                </Link>
                <Link
                  to="/register"
                  onClick={() => setMobileOpen(false)}
                  className="flex-1 bg-[#070F33] px-3 py-2 text-center text-xs font-bold uppercase tracking-wider text-[#F2B84B]"
                >
                  Register
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
