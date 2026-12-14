import { Link } from "react-router-dom";

export function AboutPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 space-y-8">
      <div className="rounded-xl border border-[#1D2C6B] bg-[#070F33] p-8 text-white">
        <span className="text-xs font-bold uppercase tracking-[0.2em] text-[#F2B84B]">
          About Sportsmela
        </span>
        <h1 className="font-display mt-2 text-4xl sm:text-5xl font-extrabold uppercase leading-tight">
          Built Specifically For Tennis-Ball Cricket Auctions
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-300">
          Grassroots and city tennis-ball cricket leagues across India have grown into high-stakes
          franchise tournaments with packed auction halls, icon player rules, and live audiences.
          Sportsmela replaces spreadsheets and manual whiteboards with a reliable broadcast auction
          engine.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {[
          {
            title: "Deterministic Purse Engine",
            body: "Every bid is validated server-side under transaction locks. Icon player purse reserves, max squad caps, and bid increment tiers are enforced automatically.",
          },
          {
            title: "Dual-Screen Architecture",
            body: "Auctioneers operate from a keyboard-accelerated control room while spectators and franchise owners watch a synchronized public broadcast stage.",
          },
          {
            title: "Multi-League Ready",
            body: "Every tournament maintains isolated rules, teams, player registries, and official PDF/CSV post-auction reports.",
          },
        ].map((item) => (
          <div key={item.title} className="rounded-xl border border-[#D8DDE8] bg-white p-5">
            <h2 className="font-display text-2xl font-extrabold uppercase text-[#070F33]">
              {item.title}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">{item.body}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-3">
        <Link
          to="/auctions"
          className="bg-[#070F33] px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-[#F2B84B]"
        >
          Explore Live Auctions
        </Link>
        <Link
          to="/leagues"
          className="border border-[#D8DDE8] bg-white px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-slate-800"
        >
          Browse Leagues
        </Link>
      </div>
    </div>
  );
}
