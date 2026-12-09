/** Cohete eufórico despegando entre humo y estrellas: historia "Los que más subieron". */
export function Cohete({ size = 180 }: { size?: number }) {
  const estrella = 'M0 -10 L3 -3 L10 0 L3 3 L0 10 L-3 3 L-10 0 L-3 -3 Z'
  return (
    <svg viewBox="0 0 200 200" width={size} height={size} role="img" aria-label="Cohete feliz despegando" style={{ overflow: 'visible', display: 'block' }}>
      <style>{`
        .mcohete-estrella { animation: mcoheteEstrella 1s linear infinite; }
        .mcohete-flota { animation: mcoheteFlota 2s ease-in-out infinite; }
        .mcohete-vibra { animation: mcoheteVibra 0.6s linear infinite; }
        .mcohete-fuego { transform-box: fill-box; transform-origin: 50% 0%; animation: mcoheteFuego 0.6s ease-in-out infinite; }
        .mcohete-fuego-centro { transform-box: fill-box; transform-origin: 50% 0%; animation: mcoheteFuego 0.6s ease-in-out infinite reverse; }
        .mcohete-humo-izq { transform-box: fill-box; transform-origin: 50% 50%; animation: mcoheteHumoIzq 1.2s ease-out infinite; }
        .mcohete-humo-der { transform-box: fill-box; transform-origin: 50% 50%; animation: mcoheteHumoDer 1.2s ease-out infinite; }
        .mcohete-ojo { transform-box: fill-box; transform-origin: 50% 50%; animation: mcoheteParpadeo 2.5s infinite; }
        /* Las estrellas bajan para que parezca que el cohete sube */
        @keyframes mcoheteEstrella {
          0% { transform: translateY(-30px); opacity: 0; }
          15%, 80% { opacity: 1; }
          100% { transform: translateY(200px); opacity: 0; }
        }
        @keyframes mcoheteFlota {
          0%, 100% { transform: translateY(2px); }
          50% { transform: translateY(-8px); }
        }
        @keyframes mcoheteVibra {
          0%, 100% { transform: translate(0, 0) rotate(0deg); }
          12% { transform: translate(-2px, 1px) rotate(-1deg); }
          25% { transform: translate(2px, -1px) rotate(1deg); }
          37% { transform: translate(-1px, -1px) rotate(0deg); }
          50% { transform: translate(2px, 1px) rotate(1deg); }
          62% { transform: translate(-2px, 0) rotate(-1deg); }
          75% { transform: translate(1px, 1px) rotate(0deg); }
          87% { transform: translate(-1px, -1px) rotate(-1deg); }
        }
        @keyframes mcoheteFuego {
          0%, 100% { transform: scale(1, 1); }
          25% { transform: scale(0.85, 1.25); }
          50% { transform: scale(1.08, 0.8); }
          75% { transform: scale(0.92, 1.15); }
        }
        @keyframes mcoheteHumoIzq {
          0% { transform: translate(18px, -6px) scale(0.3); opacity: 1; }
          70% { opacity: 1; }
          100% { transform: translate(-22px, 4px) scale(1.35); opacity: 0; }
        }
        @keyframes mcoheteHumoDer {
          0% { transform: translate(-18px, -6px) scale(0.3); opacity: 1; }
          70% { opacity: 1; }
          100% { transform: translate(22px, 4px) scale(1.35); opacity: 0; }
        }
        @keyframes mcoheteParpadeo {
          0%, 86%, 94%, 100% { transform: scaleY(1); }
          90% { transform: scaleY(0.1); }
        }
        @media (prefers-reduced-motion: reduce) { .mcohete-anim, .mcohete-anim * { animation: none !important; } }
      `}</style>
      <g className="mcohete-anim">
        {/* Estrellas y rayas de velocidad al fondo */}
        <g transform="translate(26 0)"><path className="mcohete-estrella" d={estrella} fill="#fff" /></g>
        <g transform="translate(56 0)"><path className="mcohete-estrella" d="M0 -10 V10" stroke="#fff" strokeWidth="4" strokeLinecap="round" opacity="0.8" style={{ animationDelay: '-0.6s', animationDuration: '0.7s' }} /></g>
        <g transform="translate(170 0)"><path className="mcohete-estrella" d={estrella} fill="#fde047" style={{ animationDelay: '-0.35s' }} /></g>
        <g transform="translate(146 0)"><path className="mcohete-estrella" d="M0 -12 V12" stroke="#fff" strokeWidth="4" strokeLinecap="round" opacity="0.8" style={{ animationDelay: '-0.15s', animationDuration: '0.8s' }} /></g>
        <g transform="translate(14 0)"><path className="mcohete-estrella" d="M0 -9 V9" stroke="#fff" strokeWidth="4" strokeLinecap="round" opacity="0.8" style={{ animationDelay: '-0.8s', animationDuration: '0.9s' }} /></g>
        <g transform="translate(186 0)"><path className="mcohete-estrella" d={estrella} fill="#fff" style={{ animationDelay: '-0.7s', animationDuration: '1.2s' }} /></g>
        <g transform="translate(40 0)"><path className="mcohete-estrella" d={estrella} fill="#fde047" style={{ animationDelay: '-0.9s', animationDuration: '1.3s' }} /></g>
        <g transform="translate(160 0)"><path className="mcohete-estrella" d={estrella} fill="#fff" style={{ animationDelay: '-0.5s', animationDuration: '1.1s' }} /></g>

        <g className="mcohete-flota">
          <g className="mcohete-vibra">
            {/* Fuego de la tobera, detrás del cuerpo */}
            <path className="mcohete-fuego" d="M80 136 Q74 164 100 196 Q126 164 120 136 Z" fill="#f97316" stroke="#1a1a1a" strokeWidth="5" strokeLinejoin="round" />
            <path className="mcohete-fuego-centro" d="M89 138 Q88 158 100 178 Q112 158 111 138 Z" fill="#fde047" />

            {/* Aletas */}
            <path d="M72 94 C54 104 46 120 48 142 L74 126 Z" fill="#ef4444" stroke="#1a1a1a" strokeWidth="5" strokeLinejoin="round" />
            <path d="M128 94 C146 104 154 120 152 142 L126 126 Z" fill="#ef4444" stroke="#1a1a1a" strokeWidth="5" strokeLinejoin="round" />
            <path d="M84 128 H116 L121 141 H79 Z" fill="#64748b" stroke="#1a1a1a" strokeWidth="5" strokeLinejoin="round" />

            {/* Cuerpo */}
            <path d="M100 8 C127 27 135 62 130 130 H70 C65 62 73 27 100 8 Z" fill="#f8fafc" />
            <path d="M100 8 C114 18 122 32 126 47 Q100 56 74 47 C78 32 86 18 100 8 Z" fill="#ef4444" />
            <path d="M74 47 Q100 56 126 47" fill="none" stroke="#1a1a1a" strokeWidth="4" />
            <path d="M118 60 C124 80 124 104 122 126" fill="none" stroke="#cbd5e1" strokeWidth="6" strokeLinecap="round" />
            <path d="M100 8 C127 27 135 62 130 130 H70 C65 62 73 27 100 8 Z" fill="none" stroke="#1a1a1a" strokeWidth="5" strokeLinejoin="round" />

            {/* Ventanilla */}
            <circle cx="100" cy="70" r="12" fill="#38bdf8" stroke="#1a1a1a" strokeWidth="5" />
            <path d="M94 66 A7 7 0 0 1 100 63" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" />

            {/* Cara emocionada */}
            <g className="mcohete-ojo">
              <ellipse cx="88" cy="98" rx="7.5" ry="9.5" fill="#fff" stroke="#1a1a1a" strokeWidth="4" />
              <circle cx="88" cy="95" r="4" fill="#1a1a1a" />
            </g>
            <g className="mcohete-ojo">
              <ellipse cx="112" cy="98" rx="7.5" ry="9.5" fill="#fff" stroke="#1a1a1a" strokeWidth="4" />
              <circle cx="112" cy="95" r="4" fill="#1a1a1a" />
            </g>
            <path d="M90 112 Q100 128 110 112 Z" fill="#7f1d1d" stroke="#1a1a1a" strokeWidth="4" strokeLinejoin="round" />
          </g>
        </g>

        {/* Nubes de humo que se abren hacia los lados */}
        <circle className="mcohete-humo-izq" cx="66" cy="182" r="16" fill="#e5e7eb" stroke="#1a1a1a" strokeWidth="4" />
        <circle className="mcohete-humo-der" cx="134" cy="182" r="16" fill="#e5e7eb" stroke="#1a1a1a" strokeWidth="4" style={{ animationDelay: '-0.4s' }} />
        <circle className="mcohete-humo-izq" cx="72" cy="186" r="13" fill="#f3f4f6" stroke="#1a1a1a" strokeWidth="4" style={{ animationDelay: '-0.8s' }} />
        <circle className="mcohete-humo-der" cx="128" cy="186" r="13" fill="#f3f4f6" stroke="#1a1a1a" strokeWidth="4" style={{ animationDelay: '-1s' }} />
        <circle className="mcohete-humo-izq" cx="84" cy="190" r="11" fill="#d1d5db" stroke="#1a1a1a" strokeWidth="4" style={{ animationDelay: '-0.2s' }} />
        <circle className="mcohete-humo-der" cx="116" cy="190" r="11" fill="#d1d5db" stroke="#1a1a1a" strokeWidth="4" style={{ animationDelay: '-0.6s' }} />
      </g>
    </svg>
  )
}
