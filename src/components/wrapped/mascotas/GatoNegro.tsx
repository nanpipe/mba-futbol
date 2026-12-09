/** Gato negro de mala suerte con nubecita de lluvia encima: historia "Tu pavoso". */
export function GatoNegro({ size = 180 }: { size?: number }) {
  // El negro se perdería sobre fondos oscuros: contorno violeta claro en vez del #1a1a1a de las demás.
  const borde = '#d8b4fe'
  const pelo = '#17121f'
  const gotas = [
    { x: 72, d: '0s' },
    { x: 92, d: '-0.35s' },
    { x: 112, d: '-0.7s' },
    { x: 130, d: '-0.2s' },
  ]
  return (
    <svg
      viewBox="0 0 200 200"
      width={size}
      height={size}
      role="img"
      aria-label="Gato negro de mala suerte bajo una nube de lluvia"
      style={{ overflow: 'visible', display: 'block' }}
    >
      <style>{`
        .mgato-cuerpo { transform-box: fill-box; transform-origin: 50% 100%; animation: mgatoRespira 1.5s ease-in-out infinite; }
        .mgato-cabeza { transform-box: fill-box; transform-origin: 50% 90%; animation: mgatoCabeza 3s ease-in-out infinite; }
        .mgato-ojo { transform-box: fill-box; transform-origin: 50% 50%; animation: mgatoParpadeo 2.6s infinite; }
        .mgato-pupila { transform-box: fill-box; transform-origin: 50% 50%; animation: mgatoMirada 2.6s ease-in-out infinite; }
        .mgato-oreja { transform-box: fill-box; transform-origin: 50% 100%; animation: mgatoOreja 2.6s ease-in-out infinite; }
        .mgato-cola1 { transform-origin: 138px 176px; animation: mgatoCola1 1.4s ease-in-out infinite; }
        .mgato-cola2 { transform-origin: 166px 146px; animation: mgatoCola2 1.4s ease-in-out infinite; }
        .mgato-nube { transform-box: fill-box; transform-origin: 50% 50%; animation: mgatoNube 2s ease-in-out infinite; }
        .mgato-gota { animation: mgatoGota 1.1s linear infinite; }
        .mgato-rayo { animation: mgatoRayo 2s steps(1, end) infinite; }
        @keyframes mgatoRespira {
          0%, 100% { transform: scale(1, 1); }
          50% { transform: scale(1.05, 0.95); }
        }
        @keyframes mgatoCabeza {
          0%, 100% { transform: rotate(-6deg) translateY(0); }
          50% { transform: rotate(6deg) translateY(2px); }
        }
        @keyframes mgatoParpadeo {
          0%, 40%, 48%, 100% { transform: scaleY(1); }
          44% { transform: scaleY(0.08); }
        }
        @keyframes mgatoMirada {
          0%, 20% { transform: translateX(-3px) scaleX(1); }
          55%, 75% { transform: translateX(3px) scaleX(1); }
          88% { transform: translateX(0) scaleX(2.2); }
          100% { transform: translateX(-3px) scaleX(1); }
        }
        @keyframes mgatoOreja {
          0%, 60%, 76%, 100% { transform: rotate(0deg); }
          66% { transform: rotate(-14deg); }
          71% { transform: rotate(6deg); }
        }
        @keyframes mgatoCola1 {
          0%, 100% { transform: rotate(-18deg); }
          50% { transform: rotate(16deg); }
        }
        @keyframes mgatoCola2 {
          0%, 100% { transform: rotate(40deg); }
          50% { transform: rotate(-38deg); }
        }
        @keyframes mgatoNube {
          0%, 100% { transform: translate(-4px, 0) scale(1, 1); }
          50% { transform: translate(4px, -3px) scale(1.06, 0.95); }
        }
        @keyframes mgatoGota {
          0% { transform: translateY(0); opacity: 0; }
          15% { opacity: 1; }
          80% { opacity: 1; }
          100% { transform: translateY(30px); opacity: 0; }
        }
        @keyframes mgatoRayo {
          0%, 100% { opacity: 0; }
          60% { opacity: 1; }
          66% { opacity: 0; }
          72% { opacity: 1; }
          80% { opacity: 0; }
        }
        @media (prefers-reduced-motion: reduce) { .mgato-anim, .mgato-anim * { animation: none !important; } }
      `}</style>
      <g className="mgato-anim">
        {/* Cola en dos tramos que giran en sentidos opuestos: así hace la S */}
        <g className="mgato-cola1">
          <g className="mgato-cola2">
            <path d="M166,146 C176,132 160,120 170,104" fill="none" stroke={borde} strokeWidth={17} strokeLinecap="round" />
            <path d="M166,146 C176,132 160,120 170,104" fill="none" stroke={pelo} strokeWidth={8} strokeLinecap="round" />
          </g>
          <path d="M138,176 C156,176 164,164 166,146" fill="none" stroke={borde} strokeWidth={17} strokeLinecap="round" />
          <path d="M138,176 C156,176 164,164 166,146" fill="none" stroke={pelo} strokeWidth={8} strokeLinecap="round" />
        </g>
        <g className="mgato-cuerpo">
          <path
            d="M58,188 C52,146 72,118 100,118 C128,118 148,146 142,188 Z"
            fill={pelo}
            stroke={borde}
            strokeWidth={5}
            strokeLinejoin="round"
          />
          <ellipse cx={84} cy={186} rx={13} ry={8} fill={pelo} stroke={borde} strokeWidth={5} />
          <ellipse cx={116} cy={186} rx={13} ry={8} fill={pelo} stroke={borde} strokeWidth={5} />
          <path d="M84,140 Q100,150 116,140" fill="none" stroke="#6b21a8" strokeWidth={4} strokeLinecap="round" />
        </g>
        <g className="mgato-cabeza">
          <path className="mgato-oreja" d="M64,86 L60,44 L94,66 Z" fill={pelo} stroke={borde} strokeWidth={5} strokeLinejoin="round" />
          <path className="mgato-oreja" style={{ animationDelay: '-0.3s' }} d="M136,86 L140,44 L106,66 Z" fill={pelo} stroke={borde} strokeWidth={5} strokeLinejoin="round" />
          <path d="M66,78 L64,54 L82,66 Z" fill="#a21caf" />
          <path d="M134,78 L136,54 L118,66 Z" fill="#a21caf" />
          <ellipse cx={100} cy={98} rx={44} ry={38} fill={pelo} stroke={borde} strokeWidth={5} />
          {/* Ojos amarillos enormes */}
          <g className="mgato-ojo">
            <ellipse cx={82} cy={94} rx={15} ry={17} fill="#facc15" stroke="#1a1a1a" strokeWidth={3} />
            <ellipse cx={118} cy={94} rx={15} ry={17} fill="#facc15" stroke="#1a1a1a" strokeWidth={3} />
            <g className="mgato-pupila">
              <ellipse cx={82} cy={95} rx={3.5} ry={12} fill="#1a1a1a" />
              <ellipse cx={118} cy={95} rx={3.5} ry={12} fill="#1a1a1a" />
            </g>
            <circle cx={77} cy={87} r={3} fill="#ffffff" />
            <circle cx={113} cy={87} r={3} fill="#ffffff" />
          </g>
          {/* Cejas de malicia */}
          <path d="M66,72 L94,80" stroke={borde} strokeWidth={5} strokeLinecap="round" />
          <path d="M134,72 L106,80" stroke={borde} strokeWidth={5} strokeLinecap="round" />
          <path d="M95,114 L105,114 L100,120 Z" fill="#f472b6" stroke="#f472b6" strokeWidth={2} strokeLinejoin="round" />
          <path d="M88,124 Q94,130 100,122 Q106,130 114,123" fill="none" stroke={borde} strokeWidth={3.5} strokeLinecap="round" strokeLinejoin="round" />
          <path d="M72,114 L48,110 M72,120 L50,124 M128,114 L152,110 M128,120 L150,124" stroke={borde} strokeWidth={3} strokeLinecap="round" />
        </g>
        {/* Nubecita de mala suerte */}
        <g className="mgato-nube">
          <path
            className="mgato-rayo"
            d="M106,26 L90,52 L101,52 L93,72 L118,44 L107,44 L116,26 Z"
            fill="#fde047"
            stroke="#1a1a1a"
            strokeWidth={3}
            strokeLinejoin="round"
          />
          {gotas.map((g, i) => (
            <path
              key={i}
              className="mgato-gota"
              style={{ animationDelay: g.d }}
              d={`M${g.x},30 q-6,9 0,13 q6,-4 0,-13 Z`}
              fill="#93c5fd"
              stroke="#1a1a1a"
              strokeWidth={2}
            />
          ))}
          <path
            d="M62,30 C52,30 50,16 60,13 C60,2 76,-2 82,6 C88,-4 106,-4 110,6 C118,0 134,4 132,14 C144,14 146,30 136,32 Z"
            fill="#64748b"
            stroke="#1a1a1a"
            strokeWidth={4.5}
            strokeLinejoin="round"
          />
          <path d="M66,22 Q72,16 80,20" fill="none" stroke="#94a3b8" strokeWidth={3} strokeLinecap="round" />
        </g>
      </g>
    </svg>
  )
}
