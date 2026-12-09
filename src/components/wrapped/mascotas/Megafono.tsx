/** Megáfono furioso que grita groserías con ondas de sonido: premio "Más Discutidor". */
export function Megafono({ size = 180 }: { size?: number }) {
  const insultos = [
    { t: '¡', x: 26, y: 66, d: '0s', c: '#fde047' },
    { t: '#', x: 56, y: 36, d: '-0.25s', c: '#f472b6' },
    { t: '@', x: 96, y: 22, d: '-0.5s', c: '#fde047' },
    { t: '$', x: 136, y: 26, d: '-0.75s', c: '#4ade80' },
    { t: '%', x: 172, y: 44, d: '-1s', c: '#f472b6' },
    { t: '!', x: 196, y: 74, d: '-1.25s', c: '#fde047' },
  ]
  return (
    <svg
      viewBox="0 0 200 200"
      width={size}
      height={size}
      role="img"
      aria-label="Megáfono furioso gritando groserías"
      style={{ overflow: 'visible', display: 'block' }}
    >
      <style>{`
        .mmegafono-sacudida { transform-box: fill-box; transform-origin: 30% 60%; animation: mmegafonoSacudida 0.6s ease-in-out infinite; }
        .mmegafono-boca { transform-box: fill-box; transform-origin: 50% 50%; animation: mmegafonoBoca 0.6s ease-in-out infinite; }
        .mmegafono-onda { transform-box: fill-box; transform-origin: 0% 50%; animation: mmegafonoOnda 1.2s ease-out infinite; }
        .mmegafono-insulto { transform-box: fill-box; transform-origin: 50% 50%; animation: mmegafonoInsulto 1.5s ease-out infinite; }
        .mmegafono-enojo { transform-box: fill-box; transform-origin: 50% 50%; animation: mmegafonoEnojo 0.6s ease-in-out infinite; }
        .mmegafono-ceja { transform-box: fill-box; transform-origin: 50% 50%; animation: mmegafonoCeja 0.6s ease-in-out infinite; }
        @keyframes mmegafonoSacudida {
          0%, 100% { transform: rotate(-4deg) translate(0, 0); }
          20% { transform: rotate(3deg) translate(-3px, 2px); }
          40% { transform: rotate(-5deg) translate(3px, -2px); }
          60% { transform: rotate(4deg) translate(-2px, -1px); }
          80% { transform: rotate(-2deg) translate(2px, 2px); }
        }
        @keyframes mmegafonoBoca {
          0%, 100% { transform: scale(1, 1); }
          50% { transform: scale(1.12, 1.18); }
        }
        @keyframes mmegafonoOnda {
          0% { transform: translateX(-6px) scale(0.5); opacity: 0; }
          20% { opacity: 1; }
          100% { transform: translateX(34px) scale(1.4); opacity: 0; }
        }
        @keyframes mmegafonoInsulto {
          0% { transform: translate(0, 14px) scale(0.2) rotate(-30deg); opacity: 0; }
          25% { transform: translate(0, 0) scale(1.35) rotate(12deg); opacity: 1; }
          45% { transform: translate(0, -4px) scale(1) rotate(-8deg); opacity: 1; }
          80% { transform: translate(0, -10px) scale(1) rotate(6deg); opacity: 1; }
          100% { transform: translate(0, -16px) scale(0.6) rotate(0deg); opacity: 0; }
        }
        @keyframes mmegafonoEnojo {
          0%, 100% { transform: scale(0.8) rotate(0deg); }
          50% { transform: scale(1.2) rotate(15deg); }
        }
        @keyframes mmegafonoCeja {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(3px); }
        }
        @media (prefers-reduced-motion: reduce) { .mmegafono-anim, .mmegafono-anim * { animation: none !important; } }
      `}</style>
      <g className="mmegafono-anim">
        <g transform="translate(96 112) rotate(-14) scale(1.1) translate(-100 -110)">
          {/* Ondas de sonido saliendo de la boca */}
          {[0, 0.4, 0.8].map((d, i) => (
            <path
              key={i}
              className="mmegafono-onda"
              style={{ animationDelay: `-${d}s` }}
              d="M150,62 Q182,110 150,158"
              fill="none"
              stroke="#fde047"
              strokeWidth={7}
              strokeLinecap="round"
            />
          ))}
          <g className="mmegafono-sacudida">
            {/* Mango */}
            <rect x={54} y={120} width={18} height={40} rx={6} fill="#374151" stroke="#1a1a1a" strokeWidth={5} />
            <rect x={22} y={90} width={30} height={40} rx={8} fill="#4b5563" stroke="#1a1a1a" strokeWidth={5} />
            {/* Cono */}
            <path d="M48,88 L134,50 L134,170 L48,132 Z" fill="#ef4444" stroke="#1a1a1a" strokeWidth={5} strokeLinejoin="round" />
            <path d="M112,60 L124,55 L124,165 L112,160 Z" fill="#ffffff" stroke="#1a1a1a" strokeWidth={3} strokeLinejoin="round" />
            <path d="M56,92 L104,71" stroke="#fca5a5" strokeWidth={5} strokeLinecap="round" />
            {/* Boca del megáfono que se abre al gritar */}
            <g className="mmegafono-boca">
              <ellipse cx={136} cy={110} rx={16} ry={62} fill="#f87171" stroke="#1a1a1a" strokeWidth={5} />
              <ellipse cx={140} cy={110} rx={9} ry={48} fill="#7f1d1d" stroke="#1a1a1a" strokeWidth={3} />
            </g>
            {/* Cara furiosa */}
            <ellipse cx={74} cy={106} rx={10} ry={11} fill="#ffffff" stroke="#1a1a1a" strokeWidth={3.5} />
            <ellipse cx={98} cy={102} rx={10} ry={12} fill="#ffffff" stroke="#1a1a1a" strokeWidth={3.5} />
            <circle cx={77} cy={109} r={4.5} fill="#1a1a1a" />
            <circle cx={101} cy={105} r={4.5} fill="#1a1a1a" />
            <g className="mmegafono-ceja">
              <path d="M62,90 L84,98" stroke="#1a1a1a" strokeWidth={6} strokeLinecap="round" />
              <path d="M110,84 L90,94" stroke="#1a1a1a" strokeWidth={6} strokeLinecap="round" />
            </g>
            <path d="M74,128 Q86,120 100,124" fill="none" stroke="#1a1a1a" strokeWidth={4.5} strokeLinecap="round" />
          </g>
        </g>
        {/* Vena de enojo estilo manga */}
        <g transform="translate(150 64)">
        <g className="mmegafono-enojo">
          <path
            d="M16,104 Q24,104 24,96 M32,96 Q32,104 40,104 M40,112 Q32,112 32,120 M24,120 Q24,112 16,112"
            fill="none"
            stroke="#1a1a1a"
            strokeWidth={9}
            strokeLinecap="round"
          />
          <path
            d="M16,104 Q24,104 24,96 M32,96 Q32,104 40,104 M40,112 Q32,112 32,120 M24,120 Q24,112 16,112"
            fill="none"
            stroke="#ef4444"
            strokeWidth={4.5}
            strokeLinecap="round"
          />
        </g>
        </g>
        {insultos.map((s, i) => (
          <text
            key={i}
            className="mmegafono-insulto"
            style={{ animationDelay: s.d }}
            x={s.x}
            y={s.y}
            textAnchor="middle"
            fontSize={34}
            fontWeight={900}
            fontFamily="'Arial Black', Impact, system-ui, sans-serif"
            fill={s.c}
            stroke="#1a1a1a"
            strokeWidth={5}
            strokeLinejoin="round"
            paintOrder="stroke"
          >
            {s.t}
          </text>
        ))}
      </g>
    </svg>
  )
}
