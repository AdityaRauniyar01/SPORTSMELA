import { Link } from "react-router-dom";
import { BrandLogo } from "./BrandLogo";

export function Footer() {
  return (
    <footer className="mt-16 border-t border-[#1D2C6B] bg-[#050A22] text-slate-300">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <div className="grid gap-10 md:grid-cols-4">
          <div className="md:col-span-2 space-y-3">
            <BrandLogo dark />
            <p className="max-w-md text-sm leading-relaxed text-slate-400">
              Dedicated tennis-ball cricket auction and league operations platform. Built for tournament
              organisers, auctioneers, franchise owners, and live spectator halls.
            </p>
          </div>

          <div>
            <h4 className="font-display text-sm font-bold uppercase tracking-[0.16em] text-[#F2B84B]">
              Platform
            </h4>
            <ul className="mt-3 space-y-2 text-sm">
              <li>
                <Link to="/leagues" className="hover:text-white">
                  Explore Leagues
                </Link>
              </li>
              <li>
                <Link to="/auctions" className="hover:text-white">
                  Live Auctions
                </Link>
              </li>
              <li>
                <Link to="/teams" className="hover:text-white">
                  Franchise Teams
                </Link>
              </li>
              <li>
                <Link to="/players" className="hover:text-white">
                  Registered Players
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="font-display text-sm font-bold uppercase tracking-[0.16em] text-[#F2B84B]">
              Operations
            </h4>
            <ul className="mt-3 space-y-2 text-sm">
              <li>
                <Link to="/history" className="hover:text-white">
                  Auction History &amp; Reports
                </Link>
              </li>
              <li>
                <Link to="/about" className="hover:text-white">
                  About Sportsmela
                </Link>
              </li>
              <li>
                <Link to="/login" className="hover:text-white">
                  Control Room Sign In
                </Link>
              </li>
              <li>
                <Link to="/register" className="hover:text-white">
                  Create Organiser Account
                </Link>
              </li>
              <li>
                <a href="/api/export/project.zip" className="text-[#F2B84B] hover:underline">
                  Download Full Project (.zip)
                </a>
              </li>
              <li>
                <a href="/api/export/standalone.html" className="text-[#F2B84B] hover:underline">
                  Download Standalone (.html)
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-white/10 pt-6 text-xs text-slate-400">
          <span>© 2026 Sportsmela Sports Technologies. All rights reserved.</span>
          <span>Tennis-Ball Cricket Auction Engine · Real-Time WebSocket Broadcast</span>
        </div>
      </div>
    </footer>
  );
}
