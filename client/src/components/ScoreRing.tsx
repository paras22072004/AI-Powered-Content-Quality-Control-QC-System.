export function ScoreRing({ score, size = 100 }: { score: number; size?: number }) {
  const safe = Math.max(0, Math.min(100, Math.round(score)));
  const stroke = 8;
  const radius = (size - stroke) / 2;
  const circ = 2 * Math.PI * radius;
  const offset = circ - (safe / 100) * circ;

  const palette =
    safe >= 85
      ? { stroke: '#34d399', glow: 'rgba(52,211,153,0.28)', label: 'Healthy', text: 'text-emerald-300' }
      : safe >= 60
      ? { stroke: '#fbbf24', glow: 'rgba(251,191,36,0.28)', label: 'Review', text: 'text-amber-300' }
      : { stroke: '#fb7185', glow: 'rgba(251,113,133,0.32)', label: 'At Risk', text: 'text-rose-300' };

  return (
    <div
      className="relative inline-flex items-center justify-center shrink-0"
      style={{ width: size, height: size, filter: `drop-shadow(0 0 14px ${palette.glow})` }}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="rgba(255,255,255,0.07)"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={palette.stroke}
          strokeWidth={stroke}
          strokeDasharray={circ}
          strokeDashoffset={offset}
          strokeLinecap="round"
          className="transition-all duration-700 ease-out"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-[26px] leading-none font-bold tabular-nums text-white">{safe}</span>
        <span className={`text-[9px] font-semibold uppercase tracking-widest mt-1 ${palette.text}`}>
          {palette.label}
        </span>
      </div>
    </div>
  );
}
