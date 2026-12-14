export function BrandLogo({ dark = false }: { dark?: boolean }) {
  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <svg
        width="34"
        height="34"
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <path
          d="M20 2L37 8.5V22.5C37 30.2 29.6 35.8 20 38.5C10.4 35.8 3 30.2 3 22.5V8.5L20 2Z"
          fill={dark ? "#F2B84B" : "#070F33"}
          stroke={dark ? "#070F33" : "#F2B84B"}
          strokeWidth="2"
        />
        <circle
          cx="20"
          cy="19"
          r="9"
          stroke={dark ? "#070F33" : "#F2B84B"}
          strokeWidth="2.2"
        />
        <path
          d="M14.5 13.5C17.5 16.5 17.5 21.5 14.5 24.5M25.5 13.5C22.5 16.5 22.5 21.5 25.5 24.5"
          stroke={dark ? "#070F33" : "#FFFFFF"}
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <path
          d="M16 30H24"
          stroke={dark ? "#070F33" : "#F2B84B"}
          strokeWidth="2.2"
          strokeLinecap="square"
        />
      </svg>
      <div className="leading-none">
        <div
          className={`font-display text-2xl font-extrabold tracking-wider uppercase ${
            dark ? "text-white" : "text-[#070F33]"
          }`}
        >
          SPORTS<span className="text-[#D99B26]">MELA</span>
        </div>
        <div
          className={`text-[9.5px] font-semibold tracking-[0.2em] uppercase ${
            dark ? "text-slate-300" : "text-slate-500"
          }`}
        >
          Cricket Auction Desk
        </div>
      </div>
    </div>
  );
}
