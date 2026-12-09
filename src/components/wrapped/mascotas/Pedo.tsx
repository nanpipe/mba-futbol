/** Nube de gas pícara con moscas y olor: la mascota de "El propio pedo" (el que se inscribe y se sale). */
export function Pedo({ size = 180 }: { size?: number }) {
  return (
    <svg viewBox="0 0 200 200" width={size} height={size} role="img" aria-label="Nube de gas verde con cara pícara y moscas" style={{ overflow: 'visible', display: 'block' }}>
      <style>{`
        .mpedo-anim * { transform-box: fill-box; }
        .mpedo-nube { transform-origin: 50% 60%; animation: mpedoInflar 1.6s ease-in-out infinite; }
        .mpedo-ojos { transform-origin: 50% 50%; animation: mpedoMirada 3s ease-in-out infinite; }
        .mpedo-olor { transform-origin: 50% 100%; animation: mpedoOlor 1.8s ease-out infinite; }
        .mpedo-olor-2 { animation-delay: -0.6s; }
        .mpedo-olor-3 { animation-delay: -1.2s; }
        .mpedo-orbita { transform-origin: 50% 50%; animation: mpedoOrbita 2.4s linear infinite; }
        .mpedo-orbita-2 { animation-duration: 3s; animation-direction: reverse; }
        .mpedo-ala { transform-origin: 50% 100%; animation: mpedoAla 0.6s linear infinite; }
        .mpedo-destello { transform-origin: 50% 50%; animation: mpedoDestello 1.4s ease-in-out infinite; }
        .mpedo-destello-2 { animation-delay: -0.7s; }
        @keyframes mpedoInflar {
          0%, 100% { transform: scale(0.9, 0.92); }
          45% { transform: scale(1.12, 1.08); }
          60% { transform: scale(1.06, 1.12); }
        }
        /* mirada de reojo, como el que se va sin avisar */
        @keyframes mpedoMirada {
          0%, 40% { transform: translateX(-4px); }
          50%, 90% { transform: translateX(4px); }
          100% { transform: translateX(-4px); }
        }
        @keyframes mpedoOlor {
          0% { transform: translateY(14px) scale(0.6); opacity: 0; }
          25% { opacity: 1; }
          100% { transform: translateY(-22px) scale(1.1); opacity: 0; }
        }
        @keyframes mpedoOrbita {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        @keyframes mpedoAla {
          0%, 50%, 100% { transform: scaleY(1); }
          25%, 75% { transform: scaleY(0.3); }
        }
        @keyframes mpedoDestello {
          0%, 100% { transform: scale(0.2) rotate(0deg); opacity: 0; }
          50% { transform: scale(1.1) rotate(45deg); opacity: 1; }
        }
        @media (prefers-reduced-motion: reduce) { .mpedo-anim, .mpedo-anim * { animation: none !important; } }
      `}</style>
      <g className="mpedo-anim" strokeLinejoin="round" strokeLinecap="round">
        {/* líneas de olor que suben */}
        <g fill="none">
          <g className="mpedo-olor">
            <path d="M68,52 Q60,42 68,32 Q76,22 68,12" stroke="#1a1a1a" strokeWidth="11" />
            <path d="M68,52 Q60,42 68,32 Q76,22 68,12" stroke="#d9f99d" strokeWidth="5" />
          </g>
          <g className="mpedo-olor mpedo-olor-2">
            <path d="M100,44 Q92,34 100,24 Q108,14 100,4" stroke="#1a1a1a" strokeWidth="11" />
            <path d="M100,44 Q92,34 100,24 Q108,14 100,4" stroke="#fde047" strokeWidth="5" />
          </g>
          <g className="mpedo-olor mpedo-olor-3">
            <path d="M132,52 Q124,42 132,32 Q140,22 132,12" stroke="#1a1a1a" strokeWidth="11" />
            <path d="M132,52 Q124,42 132,32 Q140,22 132,12" stroke="#d9f99d" strokeWidth="5" />
          </g>
        </g>

        <g className="mpedo-nube">
          {/* contorno: círculos más grandes en negro debajo, así el borde sale de la unión */}
          <g fill="#1a1a1a">
            <circle cx="68" cy="108" r="36" />
            <circle cx="100" cy="88" r="42" />
            <circle cx="134" cy="106" r="36" />
            <circle cx="84" cy="134" r="31" />
            <circle cx="118" cy="134" r="31" />
            <circle cx="52" cy="136" r="23" />
            <circle cx="150" cy="136" r="23" />
          </g>
          <g fill="#a3d94a">
            <circle cx="68" cy="108" r="30.5" />
            <circle cx="100" cy="88" r="36.5" />
            <circle cx="134" cy="106" r="30.5" />
            <circle cx="84" cy="134" r="25.5" />
            <circle cx="118" cy="134" r="25.5" />
            <circle cx="52" cy="136" r="17.5" />
            <circle cx="150" cy="136" r="17.5" />
          </g>
          {/* sombra amarillenta abajo y brillo arriba */}
          <path d="M44,144 Q100,170 158,144 Q140,160 118,160 Q100,166 84,160 Q60,160 44,144 Z" fill="#d4c534" />
          <ellipse cx="82" cy="70" rx="12" ry="7" fill="#e7fbb0" transform="rotate(-30 82 70)" />
          <circle cx="62" cy="96" r="4" fill="#e7fbb0" />

          {/* cara pícara */}
          <path d="M66,84 L90,92" stroke="#1a1a1a" strokeWidth="5" fill="none" />
          <path d="M134,84 L110,92" stroke="#1a1a1a" strokeWidth="5" fill="none" />
          <ellipse cx="80" cy="104" rx="12" ry="11" fill="#fff" stroke="#1a1a1a" strokeWidth="4" />
          <ellipse cx="120" cy="104" rx="12" ry="11" fill="#fff" stroke="#1a1a1a" strokeWidth="4" />
          <g className="mpedo-ojos">
            <circle cx="80" cy="106" r="6" fill="#1a1a1a" />
            <circle cx="120" cy="106" r="6" fill="#1a1a1a" />
            <circle cx="82" cy="103.5" r="2" fill="#fff" />
            <circle cx="122" cy="103.5" r="2" fill="#fff" />
          </g>
          {/* párpados a media asta */}
          <path d="M67,101 Q80,90 93,101 Z" fill="#7fb52e" stroke="#1a1a1a" strokeWidth="4" />
          <path d="M107,101 Q120,90 133,101 Z" fill="#7fb52e" stroke="#1a1a1a" strokeWidth="4" />
          <circle cx="64" cy="122" r="7" fill="#f97316" opacity="0.5" />
          <circle cx="136" cy="122" r="7" fill="#f97316" opacity="0.5" />
          {/* sonrisa torcida con dientes */}
          <path d="M80,124 Q104,144 126,118 Q122,138 102,140 Q86,140 80,124 Z" fill="#7f1d1d" stroke="#1a1a1a" strokeWidth="4.5" />
          <path d="M88,130 Q104,138 120,126 L118,131 Q104,138 90,133 Z" fill="#fff" />
          <path d="M124,114 Q130,118 128,124" fill="none" stroke="#1a1a1a" strokeWidth="4" />
        </g>

        {/* moscas en órbita (el círculo invisible fija el centro del giro) */}
        <g className="mpedo-orbita">
          <circle cx="100" cy="105" r="88" fill="none" stroke="none" />
          <g transform="translate(100 17) scale(1.35)">
            <ellipse className="mpedo-ala" cx="-5" cy="-6" rx="5" ry="7" fill="#e0f2fe" stroke="#1a1a1a" strokeWidth="2.5" />
            <ellipse className="mpedo-ala" cx="5" cy="-6" rx="5" ry="7" fill="#e0f2fe" stroke="#1a1a1a" strokeWidth="2.5" />
            <ellipse cx="0" cy="2" rx="8" ry="6" fill="#1a1a1a" />
            <circle cx="5" cy="0" r="2" fill="#ef4444" />
          </g>
        </g>
        <g className="mpedo-orbita mpedo-orbita-2">
          <circle cx="100" cy="110" r="78" fill="none" stroke="none" />
          <g transform="translate(178 110) scale(1.35)">
            <ellipse className="mpedo-ala" cx="-5" cy="-6" rx="5" ry="7" fill="#e0f2fe" stroke="#1a1a1a" strokeWidth="2.5" />
            <ellipse className="mpedo-ala" cx="5" cy="-6" rx="5" ry="7" fill="#e0f2fe" stroke="#1a1a1a" strokeWidth="2.5" />
            <ellipse cx="0" cy="2" rx="8" ry="6" fill="#1a1a1a" />
            <circle cx="-5" cy="0" r="2" fill="#ef4444" />
          </g>
        </g>

        {/* destellitos */}
        <g transform="translate(30 62)"><path className="mpedo-destello" d="M0,-10 L3,-3 L10,0 L3,3 L0,10 L-3,3 L-10,0 L-3,-3 Z" fill="#fde047" stroke="#1a1a1a" strokeWidth="2.5" /></g>
        <g transform="translate(172 172)"><path className="mpedo-destello mpedo-destello-2" d="M0,-9 L3,-3 L9,0 L3,3 L0,9 L-3,3 L-9,0 L-3,-3 Z" fill="#fff" stroke="#1a1a1a" strokeWidth="2.5" /></g>
      </g>
    </svg>
  )
}
