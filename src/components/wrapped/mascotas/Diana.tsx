/** Diana con cara que recibe un dardo justo en el centro: podio "El Técnico". */
export function Diana({ size = 180 }: { size?: number }) {
  return (
    <svg
      viewBox="0 0 200 200"
      width={size}
      height={size}
      role="img"
      aria-label="Diana sonriente con un dardo en el centro"
      style={{ overflow: 'visible', display: 'block' }}
    >
      <style>{`
        .mdiana-tablero { transform-box: fill-box; transform-origin: 50% 50%; animation: mdianaTablero 2s ease-in-out infinite; }
        .mdiana-dardo { transform-box: fill-box; transform-origin: 0% 50%; animation: mdianaDardo 2s cubic-bezier(.5,0,.9,.5) infinite; }
        .mdiana-ojo { transform-box: fill-box; transform-origin: 50% 50%; animation: mdianaOjo 2s ease-in-out infinite; }
        .mdiana-onda { transform-box: fill-box; transform-origin: 50% 50%; animation: mdianaOnda 2s ease-out infinite; }
        @keyframes mdianaTablero {
          0%, 38%, 100% { transform: scale(1) rotate(0deg); }
          44% { transform: scale(0.94) rotate(-4deg); }
          54% { transform: scale(1.04) rotate(3deg); }
          64% { transform: scale(1) rotate(0deg); }
        }
        @keyframes mdianaDardo {
          0% { transform: translate(90px, -70px); opacity: 0; }
          10% { opacity: 1; }
          40%, 85% { transform: translate(0, 0); opacity: 1; }
          100% { transform: translate(0, 0); opacity: 0; }
        }
        @keyframes mdianaOjo {
          0%, 38% { transform: scale(1); }
          44%, 60% { transform: scale(1.35, 0.7); }
          70%, 100% { transform: scale(1); }
        }
        @keyframes mdianaOnda {
          0%, 38% { transform: scale(0.4); opacity: 0; }
          44% { transform: scale(0.8); opacity: 0.9; }
          80%, 100% { transform: scale(1.3); opacity: 0; }
        }
        @media (prefers-reduced-motion: reduce) { .mdiana-anim, .mdiana-anim * { animation: none !important; } }
      `}</style>
      <g className="mdiana-anim">
        <circle className="mdiana-onda" cx={96} cy={104} r={86} fill="none" stroke="#fde047" strokeWidth={5} />
        <g className="mdiana-tablero">
          <circle cx={96} cy={104} r={76} fill="#ef4444" stroke="#1a1a1a" strokeWidth={6} />
          <circle cx={96} cy={104} r={58} fill="#fff" stroke="#1a1a1a" strokeWidth={3} />
          <circle cx={96} cy={104} r={40} fill="#ef4444" stroke="#1a1a1a" strokeWidth={3} />
          <circle cx={96} cy={104} r={20} fill="#fff" stroke="#1a1a1a" strokeWidth={3} />
          {/* Cara en el anillo blanco de arriba */}
          <g className="mdiana-ojo">
            <ellipse cx={70} cy={60} rx={5} ry={6.5} fill="#1a1a1a" />
            <ellipse cx={122} cy={60} rx={5} ry={6.5} fill="#1a1a1a" />
          </g>
          <path d="M80,150 Q96,162 112,150" fill="none" stroke="#1a1a1a" strokeWidth={5} strokeLinecap="round" />
        </g>
        {/* Dardo: la punta queda en el centro */}
        <g transform="translate(96 104) rotate(-38)">
          <g className="mdiana-dardo">
            <path d="M0,0 L18,-4 L18,4 Z" fill="#1a1a1a" />
            <rect x={16} y={-5} width={40} height={10} rx={4} fill="#facc15" stroke="#1a1a1a" strokeWidth={3} />
            <path d="M54,0 L78,-16 L72,0 L78,16 Z" fill="#22c55e" stroke="#1a1a1a" strokeWidth={3} strokeLinejoin="round" />
          </g>
        </g>
      </g>
    </svg>
  )
}
