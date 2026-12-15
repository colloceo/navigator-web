/**
 * Flat illustration for the signed-out screens: a city map with a delivery route,
 * a van on its way and the drop-off pin. Solid theme colours only, no gradients,
 * so it follows light and dark mode.
 */
export function RouteArt({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 480 280" role="img" aria-label="A delivery van following its route across a city map" className={className}>
      <rect width="480" height="280" rx="20" className="fill-card" />
      {/* city blocks; the gaps between them are the streets */}
      <g className="fill-raised">
        <rect x="24" y="24" width="112" height="60" rx="8" />
        <rect x="160" y="24" width="88" height="40" rx="8" />
        <rect x="272" y="24" width="72" height="40" rx="8" />
        <rect x="368" y="24" width="88" height="40" rx="8" />
        <rect x="24" y="108" width="112" height="44" rx="8" />
        <rect x="160" y="88" width="88" height="64" rx="8" />
        <rect x="272" y="88" width="184" height="64" rx="8" />
        <rect x="24" y="176" width="72" height="80" rx="8" />
        <rect x="120" y="176" width="128" height="80" rx="8" />
        <rect x="272" y="176" width="96" height="80" rx="8" />
        <rect x="392" y="176" width="64" height="80" rx="8" />
      </g>
      {/* a park */}
      <rect x="120" y="176" width="56" height="80" rx="8" className="fill-ok/20" />
      <circle cx="148" cy="204" r="9" className="fill-ok/40" />
      <circle cx="140" cy="232" r="7" className="fill-ok/40" />

      {/* route: done part solid, remaining part dashed */}
      <path d="M48 164 H148 V76 H260" fill="none" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" className="stroke-accent" />
      <path d="M260 76 H356 V164 H380" fill="none" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="2 12" className="stroke-accent" />

      {/* pickup */}
      <circle cx="48" cy="164" r="11" className="fill-accent" />
      <circle cx="48" cy="164" r="4.5" className="fill-card" />
      {/* passed stop */}
      <circle cx="148" cy="76" r="7" className="fill-sheet stroke-accent" strokeWidth="4" />

      {/* van, heading right along the street */}
      <g transform="translate(222 47) scale(1.35)">
        <rect x="0" y="6" width="34" height="24" rx="4" className="fill-ink" />
        <path d="M34 12 H46 L54 21 V30 H34 Z" className="fill-ink" />
        <path d="M37 15 H45 L50 21 H37 Z" className="fill-accent" />
        <rect x="5" y="12" width="20" height="6" rx="2" className="fill-accent" />
        <circle cx="12" cy="31" r="5.5" className="fill-bg" />
        <circle cx="44" cy="31" r="5.5" className="fill-bg" />
        <circle cx="12" cy="31" r="2" className="fill-muted" />
        <circle cx="44" cy="31" r="2" className="fill-muted" />
      </g>

      {/* drop-off pin */}
      <g transform="translate(380 118)">
        <path d="M0 46 C-4 34 -18 26 -18 12 A18 18 0 0 1 18 12 C18 26 4 34 0 46 Z" className="fill-ok" />
        <circle cx="0" cy="12" r="7" className="fill-card" />
      </g>

      {/* ETA chip */}
      <g transform="translate(300 206)">
        <rect width="132" height="40" rx="12" className="fill-sheet stroke-line" strokeWidth="1.5" />
        <circle cx="22" cy="20" r="5" className="fill-ok" />
        <text x="36" y="25" className="fill-ink" style={{ font: '600 14px system-ui, sans-serif' }}>
          ETA 12 min
        </text>
      </g>
    </svg>
  );
}
