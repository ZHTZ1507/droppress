interface ConfettiBurstProps {
  triggerKey: number | string | null;
}

const PARTICLES = [
  { tx: '-38px', ty: '-26px', color: '#22C55E', delay: '0ms' },
  { tx: '38px', ty: '-24px', color: '#06B6D4', delay: '30ms' },
  { tx: '-28px', ty: '-40px', color: '#F59E0B', delay: '50ms' },
  { tx: '26px', ty: '-38px', color: '#38BDF8', delay: '20ms' },
  { tx: '-46px', ty: '6px', color: '#4ADE80', delay: '40ms' },
  { tx: '46px', ty: '8px', color: '#D946EF', delay: '60ms' },
  { tx: '0px', ty: '-44px', color: '#22C55E', delay: '10ms' },
  { tx: '-16px', ty: '22px', color: '#FBBF24', delay: '35ms' },
  { tx: '18px', ty: '24px', color: '#67E8F9', delay: '45ms' },
];

export function ConfettiBurst({ triggerKey }: ConfettiBurstProps) {
  if (!triggerKey) return null;

  return (
    <div
      key={triggerKey}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-visible"
    >
      <span className="dp-celebrate-ring absolute left-1/2 top-1/2 h-10 w-10 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#22C55E]" />
      {PARTICLES.map((p, idx) => (
        <span
          key={idx}
          className="dp-confetti-dot absolute left-1/2 top-1/2 h-1.5 w-1.5 rounded-full"
          style={
            {
              backgroundColor: p.color,
              '--tx': p.tx,
              '--ty': p.ty,
              animationDelay: p.delay,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
}
