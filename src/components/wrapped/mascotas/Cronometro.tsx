/** Cronómetro con cara y la aguja a mil: historias del promedio de inscripción y del dedo más rápido. */
export function Cronometro({ size = 180 }: { size?: number }) {
  // Marcas del dial cada 30°; se calculan una vez, son estáticas
  const marcas = Array.from({ length: 12 }, (_, i) => {
    const a = (i * Math.PI) / 6
    const larga = i % 3 === 0
    const r1 = larga ? 40 : 44
    return {
      x1: 100 + Math.sin(a) * r1,
      y1: 115 - Math.cos(a) * r1,
      x2: 100 + Math.sin(a) * 50,
      y2: 115 - Math.cos(a) * 50,
      larga,
    }
  })

  return (
    <svg viewBox="0 0 200 200" width={size} height={size} role="img" aria-label="Cronómetro sonriente con la aguja girando a toda velocidad" style={{ overflow: 'visible', display: 'block' }}>
      <style>{`
        .mcrono-cuerpo { transform-box: fill-box; transform-origin: 50% 70%; animation: mcronoTiembla 0.6s ease-in-out infinite; }
        @keyframes mcronoTiembla {
          0%, 100% { transform: rotate(-5deg) translateY(0) scale(1, 1); }
          25% { transform: rotate(0deg) translateY(-6px) scale(0.96, 1.05); }
          50% { transform: rotate(5deg) translateY(0) scale(1.04, 0.96); }
          75% { transform: rotate(0deg) translateY(-6px) scale(0.96, 1.05); }
        }
        .mcrono-boton { transform-box: fill-box; transform-origin: 50% 100%; animation: mcronoBoton 0.6s ease-in-out infinite; }
        @keyframes mcronoBoton {
          0%, 45%, 100% { transform: translateY(0) scaleY(1); }
          15%, 28% { transform: translateY(8px) scaleY(0.6); }
        }
        .mcrono-aguja { transform-box: fill-box; transform-origin: 50% 50%; animation: mcronoGira 0.5s linear infinite; }
        @keyframes mcronoGira { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
        .mcrono-ojo { transform-box: fill-box; transform-origin: 50% 50%; animation: mcronoParpadeo 2.4s ease-in-out infinite; }
        @keyframes mcronoParpadeo {
          0%, 42%, 54%, 100% { transform: scaleY(1); }
          48% { transform: scaleY(0.08); }
        }
        .mcrono-pupila { animation: mcronoMira 1.2s ease-in-out infinite; }
        @keyframes mcronoMira {
          0%, 100% { transform: translate(-2px, 1px); }
          50% { transform: translate(3px, -3px); }
        }
        .mcrono-vel { transform-box: fill-box; transform-origin: 100% 50%; animation: mcronoVel 0.6s ease-out infinite; }
        .mcrono-vel2 { animation-delay: -0.2s; }
        .mcrono-vel3 { animation-delay: -0.4s; }
        @keyframes mcronoVel {
          0% { transform: translateX(14px) scaleX(0.3); opacity: 0; }
          30% { opacity: 1; }
          100% { transform: translateX(-16px) scaleX(1.2); opacity: 0; }
        }
        .mcrono-rayo { transform-box: fill-box; transform-origin: 50% 50%; animation: mcronoRayo 0.9s ease-in-out infinite; }
        @keyframes mcronoRayo {
          0%, 100% { transform: scale(0.75) rotate(-8deg); opacity: 0.45; }
          18% { transform: scale(1.3) rotate(10deg); opacity: 1; }
          30% { transform: scale(1) rotate(0deg); opacity: 1; }
          45% { transform: scale(1.15) rotate(4deg); opacity: 0.9; }
        }
        .mcrono-chispa { transform-box: fill-box; transform-origin: 50% 50%; animation: mcronoChispa 0.9s ease-out infinite; }
        @keyframes mcronoChispa {
          0%, 10% { transform: scale(0); opacity: 0; }
          25% { transform: scale(1.3); opacity: 1; }
          60%, 100% { transform: scale(0.2); opacity: 0; }
        }
        @media (prefers-reduced-motion: reduce) { .mcrono-anim, .mcrono-anim * { animation: none !important; } }
      `}</style>
      <g className="mcrono-anim" strokeLinecap="round" strokeLinejoin="round">
        {/* Líneas de velocidad: blancas para que se lean sobre cualquier degradado oscuro */}
        <g stroke="#ffffff" strokeWidth="7" fill="none">
          <line className="mcrono-vel" x1="6" y1="92" x2="34" y2="92" />
          <line className="mcrono-vel mcrono-vel2" x1="0" y1="118" x2="30" y2="118" />
          <line className="mcrono-vel mcrono-vel3" x1="8" y1="144" x2="34" y2="144" />
        </g>

        <g className="mcrono-cuerpo">
          {/* Perilla lateral, detrás del aro */}
          <rect x="91" y="34" width="18" height="18" rx="3" fill="#0e7490" stroke="#1a1a1a" strokeWidth="5" transform="rotate(45 100 115)" />
          {/* Vástago y botón que se presiona */}
          <rect x="90" y="38" width="20" height="16" fill="#0e7490" stroke="#1a1a1a" strokeWidth="5" />
          <rect className="mcrono-boton" x="76" y="20" width="48" height="18" rx="7" fill="#ef4444" stroke="#1a1a1a" strokeWidth="5" />

          {/* Aro y esfera */}
          <circle cx="100" cy="115" r="66" fill="#06b6d4" stroke="#1a1a1a" strokeWidth="6" />
          <circle cx="100" cy="115" r="53" fill="#fffbea" stroke="#1a1a1a" strokeWidth="4" />
          <path d="M58 92 A48 48 0 0 1 92 66" fill="none" stroke="#ffffff" strokeWidth="5" opacity="0.9" />
          {marcas.map((m, i) => (
            <line key={i} x1={m.x1} y1={m.y1} x2={m.x2} y2={m.y2} stroke="#1a1a1a" strokeWidth={m.larga ? 5 : 3} />
          ))}

          {/* Aguja: el círculo invisible centra la caja para que gire sobre el eje */}
          <g className="mcrono-aguja">
            <circle cx="100" cy="115" r="46" fill="none" />
            <line x1="100" y1="115" x2="100" y2="71" stroke="#1a1a1a" strokeWidth="10" />
            <line x1="100" y1="115" x2="100" y2="71" stroke="#ef4444" strokeWidth="5" />
          </g>
          <circle cx="100" cy="115" r="7" fill="#1a1a1a" />

          {/* Cara */}
          <ellipse cx="76" cy="128" rx="8" ry="5" fill="#fb7185" opacity="0.8" />
          <ellipse cx="124" cy="128" rx="8" ry="5" fill="#fb7185" opacity="0.8" />
          <path d="M70 84 Q80 76 90 84" fill="none" stroke="#1a1a1a" strokeWidth="4" />
          <path d="M110 84 Q120 76 130 84" fill="none" stroke="#1a1a1a" strokeWidth="4" />
          <g className="mcrono-ojo">
            <ellipse cx="81" cy="101" rx="11" ry="13" fill="#ffffff" stroke="#1a1a1a" strokeWidth="4" />
            <g className="mcrono-pupila">
              <circle cx="83" cy="102" r="6" fill="#1a1a1a" />
              <circle cx="85" cy="99" r="2" fill="#ffffff" />
            </g>
          </g>
          <g className="mcrono-ojo">
            <ellipse cx="119" cy="101" rx="11" ry="13" fill="#ffffff" stroke="#1a1a1a" strokeWidth="4" />
            <g className="mcrono-pupila">
              <circle cx="121" cy="102" r="6" fill="#1a1a1a" />
              <circle cx="123" cy="99" r="2" fill="#ffffff" />
            </g>
          </g>
          <path d="M84 126 Q100 146 116 126 Z" fill="#1a1a1a" stroke="#1a1a1a" strokeWidth="4" />
          <path d="M92 136 Q100 132 108 136 Q100 142 92 136 Z" fill="#f43f5e" />
        </g>

        {/* Rayo que destella */}
        <path className="mcrono-chispa" d="M180 92 l5 -13 l5 13 l13 5 l-13 5 l-5 13 l-5 -13 l-13 -5 Z" fill="#ffffff" stroke="#1a1a1a" strokeWidth="3" />
        <path className="mcrono-chispa" style={{ animationDelay: '-0.45s' }} d="M30 46 l4 -10 l4 10 l10 4 l-10 4 l-4 10 l-4 -10 l-10 -4 Z" fill="#fde047" stroke="#1a1a1a" strokeWidth="3" />
        <path className="mcrono-rayo" d="M168 4 L142 54 L161 54 L148 92 L190 36 L169 36 L184 4 Z" fill="#fde047" stroke="#1a1a1a" strokeWidth="5" />
      </g>
    </svg>
  )
}
