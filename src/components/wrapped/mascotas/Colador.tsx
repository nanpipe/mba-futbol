/** Colador asustado por el que se cuelan balones sin parar: premio "Aizaga del Partido". */
export function Colador({ size = 180 }: { size?: number }) {
  const bolas = [
    { x: 74, d: '0s' },
    { x: 126, d: '-0.45s' },
    { x: 100, d: '-0.9s' },
  ]
  const huecos = [
    [82, 146], [100, 149], [118, 146],
    [56, 128], [144, 128],
    [44, 108], [156, 108],
    [68, 140], [132, 140],
  ]
  return (
    <svg
      viewBox="0 0 200 200"
      width={size}
      height={size}
      role="img"
      aria-label="Colador asustado por el que se cuelan los balones"
      style={{ overflow: 'visible', display: 'block' }}
    >
      <style>{`
        .mcolador-bola { animation: mcoladorCae 1.35s cubic-bezier(0.4, 0, 0.75, 0.45) infinite; }
        .mcolador-giro { transform-box: fill-box; transform-origin: 50% 50%; animation: mcoladorGira 0.6s linear infinite; }
        .mcolador-tiembla { transform-box: fill-box; transform-origin: 50% 100%; animation: mcoladorTiembla 0.6s linear infinite; }
        .mcolador-ojo { transform-box: fill-box; transform-origin: 50% 50%; animation: mcoladorOjo 0.6s steps(2, end) infinite; }
        .mcolador-boca { transform-box: fill-box; transform-origin: 50% 50%; animation: mcoladorBoca 0.9s ease-in-out infinite; }
        .mcolador-sudor { animation: mcoladorSudor 1.2s ease-in infinite; }
        @keyframes mcoladorCae {
          0% { transform: translateY(-20px); opacity: 0; }
          10% { opacity: 1; }
          88% { opacity: 1; }
          100% { transform: translateY(214px); opacity: 0; }
        }
        @keyframes mcoladorGira {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        @keyframes mcoladorTiembla {
          0%, 100% { transform: translate(0, 0) rotate(0deg); }
          12% { transform: translate(-3px, 1px) rotate(-2deg); }
          25% { transform: translate(3px, -1px) rotate(2deg); }
          37% { transform: translate(-2px, 0) rotate(-1.5deg); }
          50% { transform: translate(2px, 1px) rotate(1.5deg); }
          62% { transform: translate(-3px, -1px) rotate(-2deg); }
          75% { transform: translate(3px, 0) rotate(2deg); }
          87% { transform: translate(-1px, 1px) rotate(-1deg); }
        }
        @keyframes mcoladorOjo {
          0% { transform: translate(-1.5px, 0); }
          100% { transform: translate(1.5px, 1px); }
        }
        @keyframes mcoladorBoca {
          0%, 100% { transform: scale(1, 1); }
          50% { transform: scale(0.8, 1.3); }
        }
        @keyframes mcoladorSudor {
          0% { transform: translateY(0); opacity: 0; }
          20% { opacity: 1; }
          100% { transform: translateY(22px); opacity: 0; }
        }
        @media (prefers-reduced-motion: reduce) { .mcolador-anim, .mcolador-anim * { animation: none !important; } }
      `}</style>
      <g className="mcolador-anim">
        {/* Balones detrás del colador: entran por arriba y salen por debajo como si nada */}
        {bolas.map((b, i) => (
          <g key={i} className="mcolador-bola" style={{ animationDelay: b.d }}>
            <g className="mcolador-giro">
              <circle cx={b.x} cy={0} r={14} fill="#ffffff" stroke="#1a1a1a" strokeWidth={4} />
              <path
                d={`M${b.x},-6.5 L${b.x + 6.2},-2 L${b.x + 3.8},5.2 L${b.x - 3.8},5.2 L${b.x - 6.2},-2 Z`}
                fill="#1a1a1a"
              />
            </g>
          </g>
        ))}
        <g transform="translate(100 114) scale(1.12) translate(-100 -122)">
        <g className="mcolador-tiembla">
          {/* Asas */}
          <path d="M34,84 C14,80 10,100 30,100" fill="none" stroke="#1a1a1a" strokeWidth={13} strokeLinecap="round" />
          <path d="M34,84 C14,80 10,100 30,100" fill="none" stroke="#0ea5e9" strokeWidth={5} strokeLinecap="round" />
          <path d="M166,84 C186,80 190,100 170,100" fill="none" stroke="#1a1a1a" strokeWidth={13} strokeLinecap="round" />
          <path d="M166,84 C186,80 190,100 170,100" fill="none" stroke="#0ea5e9" strokeWidth={5} strokeLinecap="round" />
          {/* Patita */}
          <path d="M78,150 L72,166 L128,166 L122,150 Z" fill="#0284c7" stroke="#1a1a1a" strokeWidth={5} strokeLinejoin="round" />
          {/* Tazón */}
          <path d="M34,88 L166,88 A66,66 0 0 1 34,88 Z" fill="#38bdf8" stroke="#1a1a1a" strokeWidth={5} strokeLinejoin="round" />
          <path d="M46,100 A54,54 0 0 0 62,130" fill="none" stroke="#bae6fd" strokeWidth={5} strokeLinecap="round" />
          {huecos.map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r={5.5} fill="#0c4a6e" stroke="#1a1a1a" strokeWidth={1.5} />
          ))}
          <rect x={26} y={78} width={148} height={16} rx={8} fill="#0ea5e9" stroke="#1a1a1a" strokeWidth={5} />
          {/* Cara de susto */}
          <path d="M66,98 Q76,90 88,96" fill="none" stroke="#1a1a1a" strokeWidth={4.5} strokeLinecap="round" />
          <path d="M134,98 Q124,90 112,96" fill="none" stroke="#1a1a1a" strokeWidth={4.5} strokeLinecap="round" />
          <circle cx={80} cy={112} r={12} fill="#ffffff" stroke="#1a1a1a" strokeWidth={4} />
          <circle cx={120} cy={112} r={12} fill="#ffffff" stroke="#1a1a1a" strokeWidth={4} />
          <g className="mcolador-ojo">
            <circle cx={80} cy={114} r={4} fill="#1a1a1a" />
            <circle cx={120} cy={114} r={4} fill="#1a1a1a" />
          </g>
          <ellipse className="mcolador-boca" cx={100} cy={136} rx={9} ry={8} fill="#7f1d1d" stroke="#1a1a1a" strokeWidth={4} />
          <path
            className="mcolador-sudor"
            d="M150,96 q-6,9 0,13 q6,-4 0,-13 Z"
            fill="#a5f3fc"
            stroke="#1a1a1a"
            strokeWidth={2.5}
          />
        </g>
        </g>
      </g>
    </svg>
  )
}
