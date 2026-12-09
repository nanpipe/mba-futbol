/** Copa dorada sonriente con brillo, destellos y confeti: portada y tarjeta final del Wrapped. */
export function Trofeo({ size = 180 }: { size?: number }) {
  return (
    <svg viewBox="0 0 200 200" width={size} height={size} role="img" aria-label="Copa dorada feliz con destellos y confeti" style={{ overflow: 'visible', display: 'block' }}>
      <style>{`
        .mtrofeo-balanceo { transform-box: fill-box; transform-origin: 50% 100%; animation: mtrofeoBalanceo 2.4s ease-in-out infinite; }
        .mtrofeo-giro { transform-box: fill-box; transform-origin: 50% 50%; animation: mtrofeoGiro 2.4s ease-in-out infinite; }
        .mtrofeo-brillo { animation: mtrofeoBrillo 2.4s ease-in-out infinite; }
        .mtrofeo-ojo { transform-box: fill-box; transform-origin: 50% 50%; animation: mtrofeoParpadeo 3s infinite; }
        .mtrofeo-destello { transform-box: fill-box; transform-origin: 50% 50%; animation: mtrofeoDestello 1.4s ease-in-out infinite; }
        .mtrofeo-confeti { transform-box: fill-box; transform-origin: 50% 50%; animation: mtrofeoConfeti 1.8s linear infinite; }
        @keyframes mtrofeoBalanceo {
          0%, 100% { transform: rotate(-7deg) translateY(0); }
          25% { transform: rotate(0deg) translateY(-8px); }
          50% { transform: rotate(7deg) translateY(0); }
          75% { transform: rotate(0deg) translateY(-8px); }
        }
        /* Escala X para simular que la copa gira en 3D */
        @keyframes mtrofeoGiro {
          0%, 40%, 100% { transform: scaleX(1); }
          55% { transform: scaleX(0.82); }
          70% { transform: scaleX(1.06); }
          80% { transform: scaleX(1); }
        }
        @keyframes mtrofeoBrillo {
          0% { transform: translateX(-90px); }
          55%, 100% { transform: translateX(110px); }
        }
        @keyframes mtrofeoParpadeo {
          0%, 44%, 50%, 100% { transform: scaleY(1); }
          47% { transform: scaleY(0.1); }
        }
        @keyframes mtrofeoDestello {
          0%, 100% { transform: scale(0.2) rotate(0deg); opacity: 0.2; }
          50% { transform: scale(1.25) rotate(90deg); opacity: 1; }
        }
        @keyframes mtrofeoConfeti {
          0% { transform: translateY(-30px) rotate(0deg); opacity: 0; }
          15% { opacity: 1; }
          80% { opacity: 1; }
          100% { transform: translateY(60px) rotate(360deg); opacity: 0; }
        }
        @media (prefers-reduced-motion: reduce) { .mtrofeo-anim, .mtrofeo-anim * { animation: none !important; } }
      `}</style>
      <defs>
        <clipPath id="mtrofeo-clip-copa">
          <path d="M55 40 H145 V68 C145 104 126 124 100 124 C74 124 55 104 55 68 Z" />
        </clipPath>
      </defs>
      <g className="mtrofeo-anim">
        {/* Confeti detrás de la copa */}
        <g transform="translate(22 40)"><rect className="mtrofeo-confeti" x="-4" y="-7" width="8" height="14" rx="2" fill="#ec4899" stroke="#1a1a1a" strokeWidth="2.5" style={{ animationDelay: '-0.2s' }} /></g>
        <g transform="translate(178 30)"><rect className="mtrofeo-confeti" x="-4" y="-7" width="8" height="14" rx="2" fill="#22d3ee" stroke="#1a1a1a" strokeWidth="2.5" style={{ animationDelay: '-1.1s' }} /></g>
        <g transform="translate(40 110)"><rect className="mtrofeo-confeti" x="-4" y="-7" width="8" height="14" rx="2" fill="#a3e635" stroke="#1a1a1a" strokeWidth="2.5" style={{ animationDelay: '-0.7s', animationDuration: '2.2s' }} /></g>
        <g transform="translate(165 105)"><rect className="mtrofeo-confeti" x="-4" y="-7" width="8" height="14" rx="2" fill="#f97316" stroke="#1a1a1a" strokeWidth="2.5" style={{ animationDelay: '-1.5s', animationDuration: '2s' }} /></g>
        <g transform="translate(100 6)"><rect className="mtrofeo-confeti" x="-4" y="-7" width="8" height="14" rx="2" fill="#a855f7" stroke="#1a1a1a" strokeWidth="2.5" style={{ animationDelay: '-0.4s', animationDuration: '2.4s' }} /></g>
        <g transform="translate(14 150)"><rect className="mtrofeo-confeti" x="-4" y="-7" width="8" height="14" rx="2" fill="#facc15" stroke="#1a1a1a" strokeWidth="2.5" style={{ animationDelay: '-1.3s', animationDuration: '1.6s' }} /></g>

        <g className="mtrofeo-balanceo">
          <g className="mtrofeo-giro">
            {/* Asas: contorno oscuro grueso y relleno dorado encima */}
            <path d="M58 52 C26 50 24 96 64 100" fill="none" stroke="#1a1a1a" strokeWidth="17" strokeLinecap="round" />
            <path d="M58 52 C26 50 24 96 64 100" fill="none" stroke="#facc15" strokeWidth="8" strokeLinecap="round" />
            <path d="M142 52 C174 50 176 96 136 100" fill="none" stroke="#1a1a1a" strokeWidth="17" strokeLinecap="round" />
            <path d="M142 52 C174 50 176 96 136 100" fill="none" stroke="#facc15" strokeWidth="8" strokeLinecap="round" />

            {/* Pie y base */}
            <path d="M90 120 H110 L116 146 H84 Z" fill="#eab308" stroke="#1a1a1a" strokeWidth="5" strokeLinejoin="round" />
            <rect x="68" y="144" width="64" height="14" rx="4" fill="#facc15" stroke="#1a1a1a" strokeWidth="5" />
            <rect x="58" y="156" width="84" height="26" rx="6" fill="#7c2d12" stroke="#1a1a1a" strokeWidth="5" />
            <rect x="80" y="163" width="40" height="12" rx="3" fill="#fde047" stroke="#1a1a1a" strokeWidth="3" />

            {/* Copa */}
            <path d="M55 40 H145 V68 C145 104 126 124 100 124 C74 124 55 104 55 68 Z" fill="#facc15" />
            <path d="M120 40 H145 V68 C145 104 126 124 100 124 C114 116 124 98 124 68 Z" fill="#eab308" />
            <g clipPath="url(#mtrofeo-clip-copa)">
              <g className="mtrofeo-brillo">
                <polygon points="60,30 78,30 58,130 40,130" fill="#fffbeb" opacity="0.85" />
                <polygon points="84,30 92,30 72,130 64,130" fill="#fffbeb" opacity="0.6" />
              </g>
            </g>
            <path d="M55 40 H145 V68 C145 104 126 124 100 124 C74 124 55 104 55 68 Z" fill="none" stroke="#1a1a1a" strokeWidth="5" strokeLinejoin="round" />
            <rect x="48" y="32" width="104" height="14" rx="7" fill="#fde047" stroke="#1a1a1a" strokeWidth="5" />

            {/* Cara */}
            <g className="mtrofeo-ojo">
              <ellipse cx="84" cy="72" rx="9" ry="11" fill="#fff" stroke="#1a1a1a" strokeWidth="4" />
              <circle cx="86" cy="74" r="5" fill="#1a1a1a" />
              <circle cx="88" cy="71" r="1.8" fill="#fff" />
            </g>
            <g className="mtrofeo-ojo">
              <ellipse cx="116" cy="72" rx="9" ry="11" fill="#fff" stroke="#1a1a1a" strokeWidth="4" />
              <circle cx="118" cy="74" r="5" fill="#1a1a1a" />
              <circle cx="120" cy="71" r="1.8" fill="#fff" />
            </g>
            <ellipse cx="72" cy="92" rx="6" ry="4" fill="#fb7185" opacity="0.85" />
            <ellipse cx="128" cy="92" rx="6" ry="4" fill="#fb7185" opacity="0.85" />
            <path d="M86 92 Q100 110 114 92 Z" fill="#7f1d1d" stroke="#1a1a1a" strokeWidth="4" strokeLinejoin="round" />
          </g>
        </g>

        {/* Destellos alrededor */}
        <g transform="translate(30 28)"><path className="mtrofeo-destello" d="M0 -13 L3.5 -3.5 L13 0 L3.5 3.5 L0 13 L-3.5 3.5 L-13 0 L-3.5 -3.5 Z" fill="#fef9c3" stroke="#1a1a1a" strokeWidth="2.5" strokeLinejoin="round" /></g>
        <g transform="translate(172 66)"><path className="mtrofeo-destello" d="M0 -13 L3.5 -3.5 L13 0 L3.5 3.5 L0 13 L-3.5 3.5 L-13 0 L-3.5 -3.5 Z" fill="#fef9c3" stroke="#1a1a1a" strokeWidth="2.5" strokeLinejoin="round" style={{ animationDelay: '-0.5s' }} /></g>
        <g transform="translate(26 128)"><path className="mtrofeo-destello" d="M0 -10 L3 -3 L10 0 L3 3 L0 10 L-3 3 L-10 0 L-3 -3 Z" fill="#fef9c3" stroke="#1a1a1a" strokeWidth="2.5" strokeLinejoin="round" style={{ animationDelay: '-0.9s' }} /></g>
        <g transform="translate(162 140)"><path className="mtrofeo-destello" d="M0 -10 L3 -3 L10 0 L3 3 L0 10 L-3 3 L-10 0 L-3 -3 Z" fill="#fef9c3" stroke="#1a1a1a" strokeWidth="2.5" strokeLinejoin="round" style={{ animationDelay: '-0.3s' }} /></g>
        <g transform="translate(138 14)"><path className="mtrofeo-destello" d="M0 -9 L2.5 -2.5 L9 0 L2.5 2.5 L0 9 L-2.5 2.5 L-9 0 L-2.5 -2.5 Z" fill="#fef9c3" stroke="#1a1a1a" strokeWidth="2.5" strokeLinejoin="round" style={{ animationDelay: '-1.1s' }} /></g>
      </g>
    </svg>
  )
}
