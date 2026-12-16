// Livery-friendly backgrounds, each readable with the letter colour beside it.
const PALETTE: [string, string][] = [
  ['#F5B800', '#000000'],
  ['#000000', '#F5B800'],
  ['#0B6B47', '#FFFFFF'],
  ['#5B6168', '#FFFFFF'],
  ['#C0262D', '#FFFFFF'],
  ['#1F4E8C', '#FFFFFF'],
];

function colourFor(seed: string) {
  let h = 0;
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return PALETTE[h % PALETTE.length];
}

/** The child's photo, so the driver knows who to hand over; their initials when there is none. */
export function Avatar({ name, photoUrl, size = 44 }: { name?: string | null; photoUrl?: string | null; size?: number }) {
  const style = { width: size, height: size };
  if (photoUrl) return <img src={photoUrl} alt="" className="shrink-0 rounded-full object-cover" style={style} />;
  const parts = (name ?? '').trim().split(/\s+/);
  const initials = `${parts[0]?.[0] ?? ''}${parts.length > 1 ? parts[parts.length - 1][0] : ''}`.toUpperCase() || '?';
  const [bg, fg] = colourFor(name ?? '');
  return (
    <span aria-hidden="true" className="inline-flex shrink-0 items-center justify-center rounded-full font-bold" style={{ ...style, background: bg, color: fg, fontSize: Math.round(size * 0.38) }}>
      {initials}
    </span>
  );
}
