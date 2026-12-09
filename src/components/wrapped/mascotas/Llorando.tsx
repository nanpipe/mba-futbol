/** Carita con guantes de arquero llorando a chorros sobre un charco: historia "El día que más te golearon". */
export function Llorando({ size = 180 }: { size?: number }) {
  const chorroIzq = 'M66 84 Q22 34 14 174'
  const chorroDer = 'M134 84 Q178 34 186 174'
  return (
    <svg viewBox="0 0 200 200" width={size} height={size} role="img" aria-label="Arquero llorando a chorros" style={{ overflow: 'visible', display: 'block' }}>
      <style>{`
        .mllorando-sollozo { animation: mllorandoSollozo 0.6s ease-in-out infinite; }
        .mllorando-chorro { stroke-dasharray: 16 12; animation: mllorandoChorro 0.6s linear infinite; }
        .mllorando-boca { transform-box: fill-box; transform-origin: 50% 30%; animation: mllorandoBoca 0.6s linear infinite; }
        .mllorando-ceja { animation: mllorandoCeja 1.2s ease-in-out infinite; }
        .mllorando-guante-izq { transform-box: fill-box; transform-origin: 50% 100%; animation: mllorandoGuanteIzq 0.8s ease-in-out infinite; }
        .mllorando-guante-der { transform-box: fill-box; transform-origin: 50% 100%; animation: mllorandoGuanteDer 0.8s ease-in-out infinite; }
        .mllorando-charco { transform-box: fill-box; transform-origin: 50% 50%; animation: mllorandoCharco 3s ease-out infinite; }
        .mllorando-gota { transform-box: fill-box; transform-origin: 50% 100%; animation: mllorandoGota 0.6s ease-out infinite; }
        @keyframes mllorandoSollozo {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(4px); }
        }
        /* El trazo punteado avanza del ojo hacia el piso */
        @keyframes mllorandoChorro { from { stroke-dashoffset: 28; } to { stroke-dashoffset: 0; } }
        @keyframes mllorandoBoca {
          0%, 100% { transform: translateX(0) scale(1, 1); }
          20% { transform: translateX(-2px) scale(1.06, 0.88); }
          40% { transform: translateX(2px) scale(0.95, 1.1); }
          60% { transform: translateX(-2px) scale(1.05, 0.9); }
          80% { transform: translateX(2px) scale(0.96, 1.08); }
        }
        @keyframes mllorandoCeja {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(-5px); }
        }
        @keyframes mllorandoGuanteIzq {
          0%, 100% { transform: rotate(-14deg); }
          50% { transform: rotate(10deg); }
        }
        @keyframes mllorandoGuanteDer {
          0%, 100% { transform: rotate(14deg); }
          50% { transform: rotate(-10deg); }
        }
        @keyframes mllorandoCharco {
          0% { transform: scale(0.3, 0.5); opacity: 0.6; }
          85% { transform: scale(1, 1); opacity: 1; }
          100% { transform: scale(1.05, 1); opacity: 0.6; }
        }
        @keyframes mllorandoGota {
          0% { transform: translateY(0) scale(0.4); opacity: 1; }
          50% { transform: translateY(-14px) scale(1); opacity: 1; }
          100% { transform: translateY(0) scale(0.6); opacity: 0; }
        }
        @media (prefers-reduced-motion: reduce) { .mllorando-anim, .mllorando-anim * { animation: none !important; } }
      `}</style>
      <g className="mllorando-anim">
        <ellipse className="mllorando-charco" cx="100" cy="182" rx="94" ry="11" fill="#38bdf8" stroke="#1a1a1a" strokeWidth="4" />
        <circle className="mllorando-gota" cx="14" cy="170" r="5" fill="#7dd3fc" stroke="#1a1a1a" strokeWidth="2.5" />
        <circle className="mllorando-gota" cx="186" cy="170" r="5" fill="#7dd3fc" stroke="#1a1a1a" strokeWidth="2.5" style={{ animationDelay: '-0.3s' }} />

        <g className="mllorando-sollozo">
          {/* Cabeza */}
          <circle cx="100" cy="92" r="48" fill="#facc15" stroke="#1a1a1a" strokeWidth="5" />
          <ellipse cx="72" cy="104" rx="8" ry="5" fill="#fb7185" opacity="0.8" />
          <ellipse cx="128" cy="104" rx="8" ry="5" fill="#fb7185" opacity="0.8" />

          {/* Cejas tristes */}
          <g className="mllorando-ceja">
            <path d="M64 66 L88 58" stroke="#1a1a1a" strokeWidth="6" strokeLinecap="round" />
            <path d="M136 66 L112 58" stroke="#1a1a1a" strokeWidth="6" strokeLinecap="round" />
          </g>
          {/* Ojos apretados > < */}
          <path d="M66 74 L84 82 L66 90" fill="none" stroke="#1a1a1a" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M134 74 L116 82 L134 90" fill="none" stroke="#1a1a1a" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />

          {/* Boca berreando */}
          <g className="mllorando-boca">
            <path d="M78 112 Q100 96 122 112 Q126 136 100 138 Q74 136 78 112 Z" fill="#7f1d1d" stroke="#1a1a1a" strokeWidth="5" strokeLinejoin="round" />
            <ellipse cx="100" cy="130" rx="12" ry="5" fill="#fb7185" />
          </g>

          {/* Chorros de lágrimas: contorno oscuro + agua, mismo punteado para que fluyan juntos */}
          <path className="mllorando-chorro" d={chorroIzq} fill="none" stroke="#1a1a1a" strokeWidth="15" strokeLinecap="round" />
          <path className="mllorando-chorro" d={chorroIzq} fill="none" stroke="#7dd3fc" strokeWidth="8" strokeLinecap="round" />
          <path className="mllorando-chorro" d={chorroDer} fill="none" stroke="#1a1a1a" strokeWidth="15" strokeLinecap="round" />
          <path className="mllorando-chorro" d={chorroDer} fill="none" stroke="#7dd3fc" strokeWidth="8" strokeLinecap="round" />
        </g>

        {/* Guantes de arquero */}
        <g transform="translate(52 128)">
          <g className="mllorando-guante-izq">
            <rect x="-17" y="-26" width="9" height="24" rx="4.5" fill="#a3e635" stroke="#1a1a1a" strokeWidth="4" />
            <rect x="-8" y="-30" width="9" height="28" rx="4.5" fill="#a3e635" stroke="#1a1a1a" strokeWidth="4" />
            <rect x="1" y="-28" width="9" height="26" rx="4.5" fill="#a3e635" stroke="#1a1a1a" strokeWidth="4" />
            <ellipse cx="18" cy="-2" rx="6" ry="11" transform="rotate(35 18 -2)" fill="#a3e635" stroke="#1a1a1a" strokeWidth="4" />
            <rect x="-18" y="-10" width="32" height="24" rx="8" fill="#a3e635" stroke="#1a1a1a" strokeWidth="4" />
            <rect x="-15" y="12" width="26" height="12" rx="3" fill="#7c3aed" stroke="#1a1a1a" strokeWidth="4" />
          </g>
        </g>
        <g transform="translate(148 128)">
          <g className="mllorando-guante-der">
            <rect x="8" y="-26" width="9" height="24" rx="4.5" fill="#a3e635" stroke="#1a1a1a" strokeWidth="4" />
            <rect x="-1" y="-30" width="9" height="28" rx="4.5" fill="#a3e635" stroke="#1a1a1a" strokeWidth="4" />
            <rect x="-10" y="-28" width="9" height="26" rx="4.5" fill="#a3e635" stroke="#1a1a1a" strokeWidth="4" />
            <ellipse cx="-18" cy="-2" rx="6" ry="11" transform="rotate(-35 -18 -2)" fill="#a3e635" stroke="#1a1a1a" strokeWidth="4" />
            <rect x="-14" y="-10" width="32" height="24" rx="8" fill="#a3e635" stroke="#1a1a1a" strokeWidth="4" />
            <rect x="-11" y="12" width="26" height="12" rx="3" fill="#7c3aed" stroke="#1a1a1a" strokeWidth="4" />
          </g>
        </g>
      </g>
    </svg>
  )
}
