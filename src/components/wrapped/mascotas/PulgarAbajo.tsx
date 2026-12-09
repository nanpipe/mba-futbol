/** Mano cartoon con pulgar abajo que abuchea: historia de "los más… comentados 👎". */
export function PulgarAbajo({ size = 180 }: { size?: number }) {
  return (
    <svg viewBox="0 0 200 200" width={size} height={size} role="img" aria-label="Mano con el pulgar hacia abajo abucheando" style={{ overflow: 'visible', display: 'block' }}>
      <style>{`
        .mpulgar-mano { transform-box: fill-box; transform-origin: 50% 20%; animation: mpulgarSacude 0.7s cubic-bezier(.5,0,.5,1) infinite; }
        @keyframes mpulgarSacude {
          0%, 100% { transform: translateY(-10px) rotate(-6deg) scale(1, 1); }
          45% { transform: translateY(12px) rotate(4deg) scale(1.04, 0.94); }
          55% { transform: translateY(10px) rotate(3deg) scale(0.97, 1.05); }
        }
        .mpulgar-linea { animation: mpulgarLinea 0.7s ease-out infinite; }
        @keyframes mpulgarLinea {
          0%, 30% { opacity: 0; transform: translateY(-8px); }
          50% { opacity: 1; transform: translateY(0); }
          100% { opacity: 0; transform: translateY(10px); }
        }
        .mpulgar-ojo { transform-box: fill-box; transform-origin: 50% 50%; animation: mpulgarParpadeo 2s ease-in-out infinite; }
        @keyframes mpulgarParpadeo {
          0%, 60%, 70%, 100% { transform: scaleY(1); }
          65% { transform: scaleY(0.1); }
        }
        .mpulgar-nube { transform-box: fill-box; transform-origin: 0% 100%; animation: mpulgarNube 1.4s ease-in-out infinite; }
        @keyframes mpulgarNube {
          0%, 100% { transform: scale(0.92) rotate(-4deg); }
          20% { transform: scale(1.12) rotate(5deg); }
          35% { transform: scale(1) rotate(-2deg); }
          60% { transform: scale(1.05) rotate(3deg); }
        }
        .mpulgar-boca { transform-box: fill-box; transform-origin: 50% 50%; animation: mpulgarBoca 0.35s ease-in-out infinite alternate; }
        @keyframes mpulgarBoca { from { transform: scale(0.8, 1); } to { transform: scale(1.1, 1.25); } }
        @media (prefers-reduced-motion: reduce) { .mpulgar-anim, .mpulgar-anim * { animation: none !important; } }
      `}</style>
      <g className="mpulgar-anim" strokeLinecap="round" strokeLinejoin="round">
        {/* Líneas de movimiento a los lados del sacudón */}
        <g stroke="#ffffff" strokeWidth="6" fill="none">
          <path className="mpulgar-linea" d="M18 118 Q12 136 18 154" />
          <path className="mpulgar-linea" style={{ animationDelay: '-0.08s' }} d="M6 126 Q2 138 6 150" />
          <path className="mpulgar-linea" d="M146 140 Q152 158 146 176" />
        </g>

        <g className="mpulgar-mano">
          {/* Manga de la camiseta */}
          <rect x="44" y="14" width="76" height="30" rx="6" fill="#2563eb" stroke="#1a1a1a" strokeWidth="5" />
          <path d="M48 30 H116" stroke="#ffffff" strokeWidth="6" />
          {/* Pulgar hacia abajo: va detrás del puño */}
          <rect x="36" y="92" width="36" height="88" rx="18" fill="#ffc83d" stroke="#1a1a1a" strokeWidth="5" />
          <ellipse cx="54" cy="164" rx="11" ry="9" fill="#fff1c2" stroke="#1a1a1a" strokeWidth="3.5" />
          <path d="M42 140 H58" stroke="#1a1a1a" strokeWidth="4" />
          {/* Puño */}
          <rect x="30" y="38" width="104" height="84" rx="28" fill="#ffc83d" stroke="#1a1a1a" strokeWidth="5" />
          {/* Dedos doblados asomando a la derecha */}
          <rect x="104" y="40" width="42" height="22" rx="11" fill="#ffc83d" stroke="#1a1a1a" strokeWidth="5" />
          <rect x="106" y="60" width="44" height="22" rx="11" fill="#ffc83d" stroke="#1a1a1a" strokeWidth="5" />
          <rect x="104" y="80" width="42" height="22" rx="11" fill="#ffc83d" stroke="#1a1a1a" strokeWidth="5" />
          <rect x="100" y="100" width="38" height="20" rx="10" fill="#ffc83d" stroke="#1a1a1a" strokeWidth="5" />

          {/* Cara de abucheo: cejas bravas y boca en "O" */}
          <path d="M44 58 L62 66" stroke="#1a1a1a" strokeWidth="5" />
          <path d="M94 58 L76 66" stroke="#1a1a1a" strokeWidth="5" />
          <g className="mpulgar-ojo">
            <ellipse cx="55" cy="78" rx="7" ry="9" fill="#ffffff" stroke="#1a1a1a" strokeWidth="4" />
            <circle cx="56" cy="80" r="3.5" fill="#1a1a1a" />
          </g>
          <g className="mpulgar-ojo">
            <ellipse cx="83" cy="78" rx="7" ry="9" fill="#ffffff" stroke="#1a1a1a" strokeWidth="4" />
            <circle cx="82" cy="80" r="3.5" fill="#1a1a1a" />
          </g>
          <ellipse className="mpulgar-boca" cx="69" cy="102" rx="8" ry="8" fill="#7f1d1d" stroke="#1a1a1a" strokeWidth="4" />
        </g>

        {/* Nubecita de abucheo */}
        <g className="mpulgar-nube">
          <circle cx="132" cy="40" r="4.5" fill="#ffffff" stroke="#1a1a1a" strokeWidth="3" />
          <path d="M140 30 C132 28 132 14 142 14 C142 2 160 -2 166 6 C174 -4 194 0 192 14 C202 16 202 32 192 34 C190 44 174 46 168 40 C160 46 142 44 140 30 Z" fill="#ffffff" stroke="#1a1a1a" strokeWidth="4.5" />
          <text x="167" y="29" textAnchor="middle" fontFamily="Arial Black, Arial, sans-serif" fontWeight="900" fontSize="18" fill="#dc2626">BUU!</text>
        </g>
      </g>
    </svg>
  )
}
