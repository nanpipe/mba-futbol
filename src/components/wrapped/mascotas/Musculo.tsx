/** Brazo sacando bíceps con muñequera verde: historia de "El firme" (el que siempre fue). */
export function Musculo({ size = 180 }: { size?: number }) {
  return (
    <svg viewBox="0 0 200 200" width={size} height={size} role="img" aria-label="Brazo sacando bíceps con muñequera verde" style={{ overflow: 'visible', display: 'block' }}>
      <style>{`
        .mmusculo-brazo { transform-box: fill-box; transform-origin: 20% 100%; animation: mmusculoBrazo 1.4s ease-in-out infinite; }
        @keyframes mmusculoBrazo {
          0%, 100% { transform: rotate(0deg) translateY(0); }
          40%, 60% { transform: rotate(-4deg) translateY(-4px); }
        }
        .mmusculo-biceps { transform-box: fill-box; transform-origin: 50% 100%; animation: mmusculoInfla 1.4s cubic-bezier(.4,0,.3,1.4) infinite; }
        @keyframes mmusculoInfla {
          0%, 100% { transform: scale(0.88, 0.8); }
          40%, 60% { transform: scale(1.12, 1.22); }
          50% { transform: scale(1.08, 1.28); }
        }
        .mmusculo-ojo { transform-box: fill-box; transform-origin: 50% 50%; animation: mmusculoParpadeo 2.8s ease-in-out infinite; }
        @keyframes mmusculoParpadeo {
          0%, 70%, 78%, 100% { transform: scaleY(1); }
          74% { transform: scaleY(0.1); }
        }
        .mmusculo-brillo { transform-box: fill-box; transform-origin: 50% 50%; animation: mmusculoBrillo 1.4s ease-in-out infinite; }
        .mmusculo-brillo2 { animation-delay: -0.45s; }
        .mmusculo-brillo3 { animation-delay: -0.9s; }
        @keyframes mmusculoBrillo {
          0%, 100% { transform: scale(0.2) rotate(0deg); opacity: 0; }
          45% { transform: scale(1.25) rotate(45deg); opacity: 1; }
          70% { transform: scale(0.8) rotate(90deg); opacity: 0.8; }
        }
        .mmusculo-gota { transform-box: fill-box; transform-origin: 50% 0%; animation: mmusculoGota 1.4s ease-in infinite; }
        .mmusculo-gota2 { animation-delay: -0.7s; }
        @keyframes mmusculoGota {
          0% { transform: translate(0, -6px) scale(0.4); opacity: 0; }
          20% { transform: translate(0, 0) scale(1); opacity: 1; }
          100% { transform: translate(8px, 34px) scale(0.9); opacity: 0; }
        }
        @media (prefers-reduced-motion: reduce) { .mmusculo-anim, .mmusculo-anim * { animation: none !important; } }
      `}</style>
      <g className="mmusculo-anim" strokeLinecap="round" strokeLinejoin="round">
        <g className="mmusculo-brazo">
          {/* Silueta en dos pasadas: primero todo con trazo doble, después el relleno encima,
              así brazo, antebrazo y puño quedan como una sola figura con contorno exterior */}
          <g stroke="#1a1a1a" strokeWidth="11" fill="#1a1a1a">
            <rect x="16" y="130" width="120" height="48" rx="24" />
            <rect x="106" y="62" width="44" height="114" rx="22" transform="rotate(10 128 160)" />
            <ellipse cx="124" cy="52" rx="30" ry="26" />
            <ellipse className="mmusculo-biceps" cx="70" cy="128" rx="38" ry="30" />
          </g>
          <g fill="#f59e5b">
            <rect x="16" y="130" width="120" height="48" rx="24" />
            <rect x="106" y="62" width="44" height="114" rx="22" transform="rotate(10 128 160)" />
            <ellipse cx="124" cy="52" rx="30" ry="26" />
            <ellipse className="mmusculo-biceps" cx="70" cy="128" rx="38" ry="30" />
          </g>

          {/* Nudillos del puño */}
          <path d="M104 44 Q112 34 122 42 Q130 32 140 42" fill="none" stroke="#1a1a1a" strokeWidth="4.5" />
          <path d="M100 58 Q108 66 116 58" fill="none" stroke="#1a1a1a" strokeWidth="4.5" />

          {/* Muñequera verde de capitán */}
          <g transform="rotate(10 128 160)">
            <rect x="102" y="76" width="52" height="24" rx="6" fill="#22c55e" stroke="#1a1a1a" strokeWidth="5" />
            <path d="M106 88 H150" stroke="#ffffff" strokeWidth="4" />
            <circle cx="128" cy="88" r="9" fill="#ffffff" stroke="#1a1a1a" strokeWidth="3.5" />
            <text x="128" y="93" textAnchor="middle" fontFamily="Arial Black, Arial, sans-serif" fontWeight="900" fontSize="13" fill="#15803d">C</text>
          </g>

          {/* Manga de la camiseta en el hombro */}
          <path d="M4 122 L40 126 L40 182 L4 186 Z" fill="#7c3aed" stroke="#1a1a1a" strokeWidth="5" />
          <path d="M34 126 V182" stroke="#facc15" strokeWidth="5" />

          {/* La cara vive en el bíceps: se infla con él */}
          <g className="mmusculo-biceps">
            <ellipse cx="70" cy="128" rx="38" ry="30" fill="none" />
            <path d="M54 102 Q60 96 66 100" fill="none" stroke="#ffffff" strokeWidth="5" opacity="0.85" />
            <g className="mmusculo-ojo">
              <ellipse cx="58" cy="120" rx="6" ry="8" fill="#ffffff" stroke="#1a1a1a" strokeWidth="3.5" />
              <circle cx="59" cy="121" r="3" fill="#1a1a1a" />
            </g>
            <g className="mmusculo-ojo">
              <ellipse cx="80" cy="120" rx="6" ry="8" fill="#ffffff" stroke="#1a1a1a" strokeWidth="3.5" />
              <circle cx="81" cy="121" r="3" fill="#1a1a1a" />
            </g>
            <path d="M58 134 Q70 146 84 132" fill="none" stroke="#1a1a1a" strokeWidth="4.5" />
            <ellipse cx="50" cy="132" rx="5" ry="3.5" fill="#e76f51" />
            <ellipse cx="90" cy="130" rx="5" ry="3.5" fill="#e76f51" />
          </g>
        </g>

        {/* Destellos de brillo */}
        <path className="mmusculo-brillo" d="M40 56 l5 -14 l5 14 l14 5 l-14 5 l-5 14 l-5 -14 l-14 -5 Z" fill="#fde047" stroke="#1a1a1a" strokeWidth="3.5" />
        <path className="mmusculo-brillo mmusculo-brillo2" d="M176 96 l4 -12 l4 12 l12 4 l-12 4 l-4 12 l-4 -12 l-12 -4 Z" fill="#ffffff" stroke="#1a1a1a" strokeWidth="3.5" />
        <path className="mmusculo-brillo mmusculo-brillo3" d="M80 20 l4 -11 l4 11 l11 4 l-11 4 l-4 11 l-4 -11 l-11 -4 Z" fill="#fde047" stroke="#1a1a1a" strokeWidth="3.5" />

        {/* Gotitas de sudor */}
        <path className="mmusculo-gota" d="M164 40 Q174 54 170 60 Q164 66 158 60 Q154 54 164 40 Z" fill="#7dd3fc" stroke="#1a1a1a" strokeWidth="3.5" />
        <path className="mmusculo-gota mmusculo-gota2" d="M28 84 Q36 95 33 100 Q28 105 23 100 Q20 95 28 84 Z" fill="#7dd3fc" stroke="#1a1a1a" strokeWidth="3.5" />
      </g>
    </svg>
  )
}
