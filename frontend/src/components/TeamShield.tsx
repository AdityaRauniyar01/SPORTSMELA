export function TeamShield({
  shortCode,
  color,
  size = 34,
}: {
  shortCode: string;
  color: string;
  size?: number;
}) {
  return (
    <span
      className="clip-shield inline-grid place-items-center font-display font-extrabold tracking-wider text-slate-950 shrink-0 select-none"
      style={{
        backgroundColor: color || "#f2b84b",
        width: `${size}px`,
        height: `${Math.round(size * 1.08)}px`,
        fontSize: `${Math.max(10, Math.round(size * 0.36))}px`,
      }}
    >
      {shortCode}
    </span>
  );
}

export function PlayerPortrait({
  photoUrl,
  playerNumber,
  name,
  borderColor = "#f2b84b",
  className = "",
}: {
  photoUrl?: string | null;
  playerNumber?: number;
  name?: string;
  borderColor?: string;
  className?: string;
}) {
  return (
    <div
      className={`clip-portrait relative aspect-[4/5] overflow-hidden bg-gradient-to-br from-[#1c3a9a] to-[#0a1a55] border-b-4 shrink-0 ${className}`}
      style={{ borderBottomColor: borderColor }}
    >
      {photoUrl ? (
        <img
          src={photoUrl}
          alt={name || "Player"}
          className="absolute inset-0 h-full w-full object-cover"
        />
      ) : (
        <svg
          viewBox="0 0 100 125"
          preserveAspectRatio="xMidYMid slice"
          className="absolute inset-0 h-full w-full"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="smPortraitGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#2a4cc0" />
              <stop offset="1" stopColor="#0a1a55" />
            </linearGradient>
          </defs>
          <rect width="100" height="125" fill="url(#smPortraitGrad)" />
          <circle cx="50" cy="44" r="19" fill="#8fa6e8" opacity="0.55" />
          <path d="M10 125c2-33 19-48 40-48s38 15 40 48z" fill="#8fa6e8" opacity="0.55" />
        </svg>
      )}
      {playerNumber !== undefined && (
        <span className="font-display absolute right-2 top-0.5 text-5xl sm:text-6xl font-extrabold leading-none text-white/20 select-none">
          {playerNumber}
        </span>
      )}
    </div>
  );
}
