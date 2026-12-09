/** Jarra de cerveza helada que brinda y desborda espuma: la mascota de "La propia tajada" (el que paga la canasta). */
export function Cerveza({ size = 180 }: { size?: number }) {
  return (
    <svg viewBox="0 0 200 200" width={size} height={size} role="img" aria-label="Jarra de cerveza fría brindando con espuma" style={{ overflow: 'visible', display: 'block' }}>
      <style>{`
        .mcerveza-anim * { transform-box: fill-box; }
        .mcerveza-sombra { transform-origin: 50% 50%; animation: mcervezaSombra 1.6s ease-in-out infinite; }
        .mcerveza-jarra { transform-origin: 50% 100%; animation: mcervezaBrindis 1.6s ease-in-out infinite; }
        .mcerveza-espuma { transform-origin: 50% 100%; animation: mcervezaEspuma 0.8s ease-in-out infinite; }
        .mcerveza-gota { transform-origin: 50% 0%; animation: mcervezaGota 1.6s ease-in infinite; }
        .mcerveza-gota-2 { animation-delay: -0.8s; }
        .mcerveza-caida { animation: mcervezaCaida 1.6s ease-in infinite; }
        .mcerveza-burbuja { animation: mcervezaBurbuja 1.6s linear infinite; }
        .mcerveza-b2 { animation-duration: 1.2s; animation-delay: -0.5s; }
        .mcerveza-b3 { animation-duration: 2s; animation-delay: -1.1s; }
        .mcerveza-b4 { animation-duration: 1.4s; animation-delay: -0.3s; }
        .mcerveza-b5 { animation-duration: 1.8s; animation-delay: -1.4s; }
        .mcerveza-brillo { animation: mcervezaBrillo 1.6s ease-in-out infinite; }
        .mcerveza-chispa { transform-origin: 50% 50%; animation: mcervezaChispa 1.2s ease-in-out infinite; }
        .mcerveza-chispa-2 { animation-delay: -0.6s; }
        @keyframes mcervezaBrindis {
          0%, 100% { transform: rotate(-9deg) translateY(0); }
          25% { transform: rotate(0deg) translateY(-10px) scale(0.96, 1.05); }
          50% { transform: rotate(11deg) translateY(0) scale(1.04, 0.96); }
          75% { transform: rotate(0deg) translateY(-10px) scale(0.96, 1.05); }
        }
        @keyframes mcervezaSombra {
          0%, 50%, 100% { transform: scale(1); opacity: 0.4; }
          25%, 75% { transform: scale(0.75); opacity: 0.25; }
        }
        @keyframes mcervezaEspuma {
          0%, 100% { transform: scale(1, 1); }
          50% { transform: scale(1.06, 1.12); }
        }
        @keyframes mcervezaGota {
          0%, 15% { transform: scaleY(0.3); }
          70% { transform: scaleY(1.25); }
          100% { transform: scaleY(0.3); }
        }
        @keyframes mcervezaCaida {
          0%, 60% { transform: translateY(0); opacity: 0; }
          65% { opacity: 1; }
          100% { transform: translateY(46px); opacity: 0; }
        }
        @keyframes mcervezaBurbuja {
          0% { transform: translateY(0); opacity: 0; }
          15% { opacity: 1; }
          100% { transform: translateY(-88px); opacity: 0.2; }
        }
        @keyframes mcervezaBrillo {
          0%, 100% { opacity: 0.45; }
          50% { opacity: 0.95; }
        }
        @keyframes mcervezaChispa {
          0%, 100% { transform: scale(0.2) rotate(0deg); opacity: 0; }
          50% { transform: scale(1.15) rotate(90deg); opacity: 1; }
        }
        @media (prefers-reduced-motion: reduce) { .mcerveza-anim, .mcerveza-anim * { animation: none !important; } }
      `}</style>
      <defs>
        <linearGradient id="mcerveza-dorado" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fde047" />
          <stop offset="0.55" stopColor="#fbbf24" />
          <stop offset="1" stopColor="#ea8a0c" />
        </linearGradient>
        <clipPath id="mcerveza-liquido">
          <path d="M62,76 L65,164 Q66,170 72,170 L116,170 Q122,170 123,164 L126,76 Z" />
        </clipPath>
      </defs>
      <g className="mcerveza-anim" stroke="#1a1a1a" strokeLinejoin="round" strokeLinecap="round">
        <ellipse className="mcerveza-sombra" cx="94" cy="190" rx="46" ry="7" fill="#000" stroke="none" />

        <g transform="translate(30 50)"><path className="mcerveza-chispa" d="M0,-12 L3.5,-3.5 L12,0 L3.5,3.5 L0,12 L-3.5,3.5 L-12,0 L-3.5,-3.5 Z" fill="#fde047" strokeWidth="3" /></g>
        <g transform="translate(176 46)"><path className="mcerveza-chispa mcerveza-chispa-2" d="M0,-10 L3,-3 L10,0 L3,3 L0,10 L-3,3 L-10,0 L-3,-3 Z" fill="#fff" strokeWidth="3" /></g>

        <g className="mcerveza-jarra">
          {/* asa */}
          <path d="M130,90 Q168,86 166,118 Q164,148 128,148" fill="none" strokeWidth="24" />
          <path d="M130,90 Q168,86 166,118 Q164,148 128,148" fill="none" stroke="#e0f2fe" strokeWidth="13" />

          {/* vidrio + cerveza */}
          <path d="M50,66 L55,170 Q56,182 68,182 L120,182 Q132,182 133,170 L138,66 Z" fill="#e0f2fe" strokeWidth="5.5" />
          <path d="M62,76 L65,164 Q66,170 72,170 L116,170 Q122,170 123,164 L126,76 Z" fill="url(#mcerveza-dorado)" stroke="none" />
          <g clipPath="url(#mcerveza-liquido)" fill="#fef9c3" stroke="#c2410c" strokeWidth="1.5">
            <circle className="mcerveza-burbuja" cx="74" cy="168" r="4" />
            <circle className="mcerveza-burbuja mcerveza-b2" cx="88" cy="170" r="3" />
            <circle className="mcerveza-burbuja mcerveza-b3" cx="102" cy="168" r="5" />
            <circle className="mcerveza-burbuja mcerveza-b4" cx="114" cy="170" r="3.5" />
            <circle className="mcerveza-burbuja mcerveza-b5" cx="96" cy="172" r="2.5" />
          </g>

          {/* cara feliz */}
          <path d="M74,114 Q81,104 88,114" fill="none" strokeWidth="5" />
          <path d="M100,114 Q107,104 114,114" fill="none" strokeWidth="5" />
          <circle cx="72" cy="126" r="6" fill="#f97316" stroke="none" opacity="0.6" />
          <circle cx="116" cy="126" r="6" fill="#f97316" stroke="none" opacity="0.6" />
          <path d="M80,124 Q94,128 108,124 Q106,144 94,144 Q82,144 80,124 Z" fill="#7f1d1d" strokeWidth="4.5" />
          <path d="M86,138 Q94,133 102,138 Q98,143 94,143 Q90,143 86,138 Z" fill="#f472b6" stroke="none" />

          {/* brillo del vidrio y gotitas de lo helada que está */}
          <g className="mcerveza-brillo" fill="#fff" stroke="none">
            <path d="M58,84 L61,158 Q61,162 58,160 L55,86 Q55,82 58,84 Z" />
            <circle cx="131" cy="100" r="3" />
            <circle cx="129" cy="122" r="2.5" />
            <circle cx="70" cy="160" r="2.5" />
            <circle cx="128" cy="150" r="2" />
          </g>
          {/* aros del fondo grueso de la jarra */}
          <path d="M60,172 Q94,177 128,172" fill="none" strokeWidth="3.5" />

          {/* gotas de espuma que desbordan */}
          <path className="mcerveza-gota" d="M45,64 L45,104 Q45,112 52,112 Q59,112 59,104 L59,64 Z" fill="#fffbeb" strokeWidth="4.5" />
          <path className="mcerveza-gota mcerveza-gota-2" d="M118,64 L118,86 Q118,93 124,93 Q130,93 130,86 L130,64 Z" fill="#fffbeb" strokeWidth="4.5" />
          <ellipse className="mcerveza-caida" cx="52" cy="120" rx="4.5" ry="6" fill="#fffbeb" strokeWidth="3" />

          {/* espuma */}
          <g className="mcerveza-espuma">
            <g fill="#1a1a1a" stroke="none">
              <circle cx="54" cy="66" r="17" />
              <circle cx="74" cy="56" r="20" />
              <circle cx="98" cy="50" r="23" />
              <circle cx="120" cy="58" r="19" />
              <circle cx="138" cy="68" r="15" />
              <rect x="44" y="64" width="102" height="18" rx="9" />
            </g>
            <g fill="#fffbeb" stroke="none">
              <circle cx="54" cy="66" r="11.5" />
              <circle cx="74" cy="56" r="14.5" />
              <circle cx="98" cy="50" r="17.5" />
              <circle cx="120" cy="58" r="13.5" />
              <circle cx="138" cy="68" r="9.5" />
              <rect x="49.5" y="69.5" width="91" height="7" rx="3.5" />
            </g>
            <circle cx="90" cy="42" r="5" fill="#fff" stroke="none" />
            <circle cx="68" cy="52" r="3" fill="#fff" stroke="none" />
            <path d="M108,62 Q118,68 130,64" fill="none" stroke="#fde68a" strokeWidth="3" />
          </g>
        </g>
      </g>
    </svg>
  )
}
