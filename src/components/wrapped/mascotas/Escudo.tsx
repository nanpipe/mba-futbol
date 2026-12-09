/** Escudo con cara de pocos amigos que rebota balones: podio "Mejor Defensa". */
export function Escudo({ size = 180 }: { size?: number }) {
  return (
    <svg
      viewBox="0 0 200 200"
      width={size}
      height={size}
      role="img"
      aria-label="Escudo sonriente que rebota un balón"
      style={{ overflow: 'visible', display: 'block' }}
    >
      <style>{`
        .mescudo-cuerpo { transform-box: fill-box; transform-origin: 50% 100%; animation: mescudoCuerpo 1.6s ease-in-out infinite; }
        .mescudo-balon { transform-box: fill-box; transform-origin: 50% 50%; animation: mescudoBalon 1.6s linear infinite; }
        .mescudo-ceja { transform-box: fill-box; transform-origin: 50% 50%; animation: mescudoCeja 1.6s ease-in-out infinite; }
        .mescudo-brillo { animation: mescudoBrillo 1.6s ease-in-out infinite; }
        @keyframes mescudoCuerpo {
          0%, 40%, 100% { transform: translateX(0) rotate(0deg); }
          50% { transform: translateX(-8px) rotate(-5deg) scale(0.97, 1.03); }
          62% { transform: translateX(3px) rotate(2deg); }
        }
        @keyframes mescudoBalon {
          0% { transform: translate(110px, -20px) rotate(0deg); opacity: 0; }
          8% { opacity: 1; }
          48% { transform: translate(14px, 0) rotate(-200deg); }
          100% { transform: translate(140px, -90px) rotate(-420deg); opacity: 0; }
        }
        @keyframes mescudoCeja {
          0%, 40%, 70%, 100% { transform: translateY(0); }
          50% { transform: translateY(5px); }
        }
        @keyframes mescudoBrillo {
          0%, 100% { opacity: 0.25; }
          50% { opacity: 0.8; }
        }
        @media (prefers-reduced-motion: reduce) { .mescudo-anim, .mescudo-anim * { animation: none !important; } }
      `}</style>
      <g className="mescudo-anim">
        <g className="mescudo-cuerpo">
          <path d="M100,18 L166,40 Q168,128 100,184 Q32,128 34,40 Z" fill="#2563eb" stroke="#1a1a1a" strokeWidth={6} strokeLinejoin="round" />
          <path d="M100,34 L152,52 Q152,120 100,166 Q48,120 48,52 Z" fill="#3b82f6" stroke="#1e3a8a" strokeWidth={3} strokeLinejoin="round" />
          <path d="M100,34 L100,166" stroke="#1e3a8a" strokeWidth={3} />
          <path className="mescudo-brillo" d="M60,58 Q62,90 74,112" fill="none" stroke="#dbeafe" strokeWidth={6} strokeLinecap="round" />
          {/* Cejas serias */}
          <g className="mescudo-ceja">
            <path d="M70,76 L92,84" stroke="#1a1a1a" strokeWidth={6} strokeLinecap="round" />
            <path d="M130,76 L108,84" stroke="#1a1a1a" strokeWidth={6} strokeLinecap="round" />
          </g>
          <ellipse cx={84} cy={98} rx={6} ry={8} fill="#1a1a1a" />
          <ellipse cx={116} cy={98} rx={6} ry={8} fill="#1a1a1a" />
          <circle cx={86} cy={95} r={2.2} fill="#fff" />
          <circle cx={118} cy={95} r={2.2} fill="#fff" />
          {/* Sonrisa de "por aquí no pasa nadie" */}
          <path d="M84,124 Q100,134 116,122" fill="none" stroke="#1a1a1a" strokeWidth={5} strokeLinecap="round" />
        </g>
        <g className="mescudo-balon">
          <circle cx={150} cy={96} r={18} fill="#fff" stroke="#1a1a1a" strokeWidth={4.5} />
          <path d="M150,88 L157,94 L154,103 L146,103 L143,94 Z" fill="#1a1a1a" />
        </g>
      </g>
    </svg>
  )
}
