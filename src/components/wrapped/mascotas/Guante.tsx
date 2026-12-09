/** Guante de portero con cara que se estira y ataja un balón: podio "Mejor Portero". */
export function Guante({ size = 180 }: { size?: number }) {
  return (
    <svg
      viewBox="0 0 200 200"
      width={size}
      height={size}
      role="img"
      aria-label="Guante de portero sonriente atajando un balón"
      style={{ overflow: 'visible', display: 'block' }}
    >
      <style>{`
        .mguante-balon { transform-box: fill-box; transform-origin: 50% 50%; animation: mguanteBalon 1.8s ease-in infinite; }
        .mguante-mano { transform-box: fill-box; transform-origin: 50% 100%; animation: mguanteMano 1.8s ease-in-out infinite; }
        .mguante-ojo { transform-box: fill-box; transform-origin: 50% 50%; animation: mguanteOjo 3.6s infinite; }
        .mguante-pum { transform-box: fill-box; transform-origin: 50% 50%; animation: mguantePum 1.8s ease-out infinite; }
        @keyframes mguanteBalon {
          0% { transform: translate(-120px, -60px) rotate(0deg) scale(0.6); opacity: 0; }
          10% { opacity: 1; }
          45% { transform: translate(0, 0) rotate(300deg) scale(1); }
          55%, 85% { transform: translate(0, 4px) rotate(320deg) scale(1); opacity: 1; }
          100% { transform: translate(0, 4px) rotate(320deg) scale(1); opacity: 0; }
        }
        @keyframes mguanteMano {
          0%, 35% { transform: rotate(-6deg) translateY(0); }
          45% { transform: rotate(4deg) translateY(10px) scale(1.06, 0.92); }
          60% { transform: rotate(0deg) translateY(-4px) scale(0.98, 1.04); }
          100% { transform: rotate(-6deg) translateY(0); }
        }
        @keyframes mguanteOjo {
          0%, 46%, 54%, 100% { transform: scaleY(1); }
          50% { transform: scaleY(0.1); }
        }
        @keyframes mguantePum {
          0%, 42% { transform: scale(0.2); opacity: 0; }
          50% { transform: scale(1.1); opacity: 1; }
          70%, 100% { transform: scale(1.4); opacity: 0; }
        }
        @media (prefers-reduced-motion: reduce) { .mguante-anim, .mguante-anim * { animation: none !important; } }
      `}</style>
      <g className="mguante-anim">
        <g className="mguante-mano">
          {/* Dedos */}
          {[58, 84, 110, 136].map((x, i) => (
            <rect key={x} x={x} y={i === 0 || i === 3 ? 42 : 30} width={26} height={70} rx={13} fill="#f97316" stroke="#1a1a1a" strokeWidth={5} />
          ))}
          {/* Pulgar */}
          <rect x={22} y={96} width={52} height={26} rx={13} fill="#f97316" stroke="#1a1a1a" strokeWidth={5} transform="rotate(-30 48 109)" />
          {/* Palma */}
          <path d="M52,84 L166,84 Q170,150 140,168 L80,168 Q50,150 52,84 Z" fill="#fb923c" stroke="#1a1a1a" strokeWidth={5} strokeLinejoin="round" />
          {/* Puño elástico */}
          <rect x={72} y={162} width={76} height={28} rx={8} fill="#1e3a8a" stroke="#1a1a1a" strokeWidth={5} />
          <path d="M82,176 L138,176" stroke="#93c5fd" strokeWidth={4} strokeLinecap="round" />
          {/* Cara */}
          <g className="mguante-ojo">
            <ellipse cx={94} cy={116} rx={6} ry={8} fill="#1a1a1a" />
            <ellipse cx={126} cy={116} rx={6} ry={8} fill="#1a1a1a" />
            <circle cx={96} cy={113} r={2.2} fill="#fff" />
            <circle cx={128} cy={113} r={2.2} fill="#fff" />
          </g>
          <path d="M96,134 Q110,150 124,134" fill="none" stroke="#1a1a1a" strokeWidth={5} strokeLinecap="round" />
        </g>
        {/* Destello del choque */}
        <g transform="translate(110 46)">
          <path className="mguante-pum" d="M0,-30 L7,-9 L28,-12 L12,3 L22,22 L0,12 L-22,22 L-12,3 L-28,-12 L-7,-9 Z" fill="#fde047" stroke="#1a1a1a" strokeWidth={3.5} strokeLinejoin="round" />
        </g>
        {/* Balón */}
        <g className="mguante-balon">
          <circle cx={110} cy={46} r={22} fill="#fff" stroke="#1a1a1a" strokeWidth={5} />
          <path d="M110,36 L119,43 L116,54 L104,54 L101,43 Z" fill="#1a1a1a" />
          <path d="M110,36 L110,25 M119,43 L130,40 M116,54 L122,63 M104,54 L98,63 M101,43 L90,40" stroke="#1a1a1a" strokeWidth={3} />
        </g>
      </g>
    </svg>
  )
}
