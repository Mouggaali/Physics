/** Small schematic illustration for each simulation card (pure SVG, theme-coloured). */
export function SimThumb({ id, color }: { id: string; color: string }) {
  const stroke = { stroke: color, strokeWidth: 2, fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  const faint = { stroke: '#273244', strokeWidth: 1, fill: 'none' };
  const spring = (x0: number, x1: number, y: number, n = 7) => {
    const w = (x1 - x0) / (n * 2);
    let d = `M${x0} ${y}`;
    for (let i = 0; i < n * 2; i++) d += ` L${x0 + w * (i + 0.5)} ${y + (i % 2 ? 6 : -6)}`;
    return d + ` L${x1} ${y}`;
  };
  let content: JSX.Element;
  switch (id) {
    case 'projectile-motion':
      content = (
        <>
          <path d="M20 92 L280 92" {...faint} />
          <path d="M30 92 Q120 -10 230 92" {...stroke} strokeDasharray="3 5" />
          <circle cx="104" cy="40" r="5" fill={color} />
          <path d="M104 40 L134 30" stroke="#f5b84b" strokeWidth="2" />
          <path d="M104 40 L104 62" stroke="#ff7a93" strokeWidth="2" />
        </>
      );
      break;
    case 'simple-pendulum':
      content = (
        <>
          <path d="M110 14 L190 14" {...faint} strokeWidth={2} />
          <path d="M150 14 L190 82" {...stroke} />
          <path d="M150 14 L110 82" stroke="#273244" strokeWidth="1.5" strokeDasharray="3 4" />
          <path d="M120 74 A70 70 0 0 0 180 74" stroke="#273244" strokeWidth="1" fill="none" />
          <circle cx="190" cy="82" r="9" fill={color} />
        </>
      );
      break;
    case 'sdof-system':
    case 'resonance-explorer':
      content =
        id === 'sdof-system' ? (
          <>
            <path d="M40 20 L40 96" {...faint} strokeWidth={3} />
            <path d={spring(40, 150, 46)} {...stroke} />
            <path d="M40 72 L90 72 M90 64 L90 80 M84 64 L110 64 M84 80 L110 80 M110 72 L150 72" stroke="#a993ff" strokeWidth="2" fill="none" />
            <rect x="150" y="34" width="44" height="50" rx="6" fill={`${color}22`} stroke={color} strokeWidth="2" />
            <path d="M194 59 C214 40 234 78 254 59 S274 40 284 59" stroke="#f5b84b" strokeWidth="1.5" fill="none" />
          </>
        ) : (
          <>
            <path d="M30 96 L280 96 M30 96 L30 12" {...faint} />
            <path d="M30 86 C100 84 120 70 140 20 C150 0 160 60 190 80 C220 92 250 94 280 94" {...stroke} />
            <path d="M30 90 C110 88 130 80 145 56 C160 40 175 78 200 86 C230 93 260 95 280 95" stroke="#a993ff" strokeWidth="1.5" fill="none" />
            <path d="M147 12 L147 96" stroke="#f5b84b" strokeWidth="1" strokeDasharray="3 4" />
          </>
        );
      break;
    case 'rlc-circuit':
      content = (
        <>
          <path d="M70 22 L230 22 L230 92 L70 92 Z" {...faint} strokeWidth={2} />
          <path d="M95 22 L102 14 L112 30 L122 14 L132 30 L142 14 L149 22" stroke="#ff7a93" strokeWidth="2" fill="none" />
          <path d="M165 22 a7 7 0 0 1 14 0 a7 7 0 0 1 14 0 a7 7 0 0 1 14 0" stroke="#a993ff" strokeWidth="2" fill="none" />
          <path d="M218 52 L242 52 M218 62 L242 62" stroke={color} strokeWidth="3" />
          <circle cx="70" cy="57" r="11" fill="#0d1117" stroke="#f5b84b" strokeWidth="2" />
          <path d="M63 57 Q66.5 51 70 57 T77 57" stroke="#f5b84b" strokeWidth="1.6" fill="none" />
        </>
      );
      break;
    case 'heat-conduction':
      content = (
        <>
          <defs>
            <linearGradient id="thumb-heat" x1="0" x2="1" y1="0" y2="0">
              <stop offset="0" stopColor="#f5b84b" />
              <stop offset="0.45" stopColor="#ff7a93" />
              <stop offset="1" stopColor="#5aa9ff" />
            </linearGradient>
          </defs>
          <rect x="52" y="64" width="200" height="22" rx="3" fill="url(#thumb-heat)" opacity="0.85" />
          <rect x="28" y="54" width="22" height="42" rx="3" fill="#f5b84b" opacity="0.9" />
          <path d="M52 22 C110 26 150 40 252 52" {...stroke} />
          <path d="M52 22 L252 22" stroke="#273244" strokeDasharray="3 4" />
          <path d="M70 46 L100 46 M94 41 L100 46 L94 51" stroke="#f5b84b" strokeWidth="2" fill="none" />
        </>
      );
      break;
    case 'diffraction':
      content = (
        <>
          <path d="M90 14 L90 50 M90 56 L90 62 M90 68 L90 104" stroke="#8b98a9" strokeWidth="3" />
          {[18, 34, 50].map((r) => (
            <g key={r}>
              <path d={`M90 ${53 - r} A${r} ${r} 0 0 1 90 ${53 + r}`} stroke={color} strokeWidth="1.2" fill="none" opacity={0.8 - r / 90} />
              <path d={`M90 ${65 - r} A${r} ${r} 0 0 1 90 ${65 + r}`} stroke={color} strokeWidth="1.2" fill="none" opacity={0.8 - r / 90} />
            </g>
          ))}
          {Array.from({ length: 9 }, (_, i) => (
            <rect key={i} x="236" y={10 + i * 11} width="10" height="7" rx="1" fill={color} opacity={[0.15, 0.35, 0.6, 0.85, 1, 0.85, 0.6, 0.35, 0.15][i]} />
          ))}
          <path d="M252 59 C262 59 262 40 268 40 C274 40 274 59 284 59" stroke={color} strokeWidth="1.5" fill="none" />
          <path d="M20 30 L20 90 M36 30 L36 90 M52 30 L52 90" stroke={color} strokeWidth="1.5" opacity="0.5" />
        </>
      );
      break;
    case 'mdof-system':
      content = (
        <>
          <path d="M24 20 L24 96" {...faint} strokeWidth={3} />
          {[0, 1, 2].map((i) => (
            <g key={i}>
              <path d={spring(24 + i * 88, 76 + i * 88, 58, 5)} {...stroke} />
              <rect x={76 + i * 88} y={40} width={36} height={36} rx={5} fill={`${color}22`} stroke={color} strokeWidth={2} />
            </g>
          ))}
        </>
      );
      break;
    case 'euler-bernoulli-beam':
      content = (
        <>
          <path d="M40 60 Q150 100 260 60" {...stroke} strokeWidth={4} />
          <path d="M40 60 L260 60" stroke="#273244" strokeDasharray="3 4" />
          <path d="M40 62 L32 76 L48 76 Z M260 62 L252 76 L268 76 Z" fill="#5b6778" />
        </>
      );
      break;
    default: {
      // waves & generic
      let d = 'M20 58';
      for (let x = 20; x <= 280; x += 4) d += ` L${x} ${58 + 22 * Math.sin((x - 20) / 18) * (id === 'standing-waves' ? Math.sin((x - 20) / 41.4) : 1)}`;
      content = (
        <>
          <path d="M20 58 L280 58" {...faint} />
          <path d={d} {...stroke} />
          {id === 'wave-interference' && (
            <path d={d.replace(/L(\d+) ([\d.-]+)/g, (_m, x, y) => `L${x} ${116 - Number(y)}`)} stroke="#a993ff" strokeWidth="1.5" fill="none" opacity="0.7" />
          )}
        </>
      );
    }
  }
  return (
    <svg viewBox="0 0 300 110" className="h-full w-full" preserveAspectRatio="xMidYMid meet" aria-hidden>
      {content}
    </svg>
  );
}
