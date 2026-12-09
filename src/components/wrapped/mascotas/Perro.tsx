/** Perro canchero con camiseta verdiblanca y medalla de oro: la mascota de "la más perrota del año" (premios positivos). */
export function Perro({ size = 180 }: { size?: number }) {
  return (
    <svg viewBox="0 0 200 200" width={size} height={size} role="img" aria-label="Perro feliz con camiseta y medalla saltando" style={{ overflow: 'visible', display: 'block' }}>
      <style>{`
        .mperro-anim * { transform-box: fill-box; }
        .mperro-sombra { transform-origin: 50% 50%; animation: mperroSombra 0.9s ease-in-out infinite; }
        .mperro-salto { transform-origin: 50% 100%; animation: mperroSalto 0.9s ease-in-out infinite; }
        .mperro-cabeza { transform-origin: 50% 90%; animation: mperroCabeza 1.8s ease-in-out infinite; }
        .mperro-oreja-i { transform-origin: 85% 8%; animation: mperroOrejaI 0.9s ease-in-out infinite; }
        .mperro-oreja-d { transform-origin: 15% 8%; animation: mperroOrejaD 0.9s ease-in-out infinite; }
        .mperro-cola { transform-origin: 4% 96%; animation: mperroCola 0.6s linear infinite; }
        .mperro-ojos { transform-origin: 50% 50%; animation: mperroParpadeo 3s linear infinite; }
        .mperro-lengua { transform-origin: 50% 0%; animation: mperroLengua 0.6s ease-in-out infinite; }
        .mperro-brazo-i { transform-origin: 88% 88%; animation: mperroBrazoI 0.9s ease-in-out infinite; }
        .mperro-brazo-d { transform-origin: 12% 88%; animation: mperroBrazoD 0.9s ease-in-out infinite; }
        .mperro-medalla { transform-origin: 50% 0%; animation: mperroMedalla 0.9s ease-in-out infinite; }
        .mperro-chispa { transform-origin: 50% 50%; animation: mperroChispa 1.2s ease-in-out infinite; }
        .mperro-chispa-2 { animation-delay: -0.4s; }
        .mperro-chispa-3 { animation-delay: -0.8s; }
        @keyframes mperroSalto {
          0% { transform: translateY(0) scale(1.14, 0.84); }
          18% { transform: translateY(-6px) scale(0.9, 1.12); }
          45% { transform: translateY(-24px) scale(0.98, 1.03); }
          55% { transform: translateY(-25px) scale(1, 1); }
          82% { transform: translateY(-5px) scale(0.93, 1.09); }
          92% { transform: translateY(0) scale(1.1, 0.88); }
          100% { transform: translateY(0) scale(1.14, 0.84); }
        }
        @keyframes mperroSombra {
          0%, 100% { transform: scale(1.15); opacity: 0.45; }
          50% { transform: scale(0.65); opacity: 0.2; }
        }
        @keyframes mperroCabeza {
          0%, 100% { transform: rotate(-5deg); }
          50% { transform: rotate(5deg); }
        }
        /* las orejas van a destiempo del salto: suben cuando el cuerpo cae */
        @keyframes mperroOrejaI {
          0%, 100% { transform: rotate(-8deg); }
          30% { transform: rotate(-14deg); }
          70% { transform: rotate(38deg); }
        }
        @keyframes mperroOrejaD {
          0%, 100% { transform: rotate(8deg); }
          30% { transform: rotate(14deg); }
          70% { transform: rotate(-38deg); }
        }
        /* cuatro meneos por ciclo: la cola va a mil */
        @keyframes mperroCola {
          0%, 25%, 50%, 75%, 100% { transform: rotate(-28deg); }
          12.5%, 37.5%, 62.5%, 87.5% { transform: rotate(30deg); }
        }
        @keyframes mperroParpadeo {
          0%, 90%, 96%, 100% { transform: scaleY(1); }
          93% { transform: scaleY(0.1); }
        }
        @keyframes mperroLengua {
          0%, 100% { transform: rotate(-9deg) scaleY(1); }
          50% { transform: rotate(9deg) scaleY(1.15); }
        }
        @keyframes mperroBrazoI {
          0%, 100% { transform: rotate(10deg); }
          50% { transform: rotate(-22deg); }
        }
        @keyframes mperroBrazoD {
          0%, 100% { transform: rotate(-10deg); }
          50% { transform: rotate(22deg); }
        }
        @keyframes mperroMedalla {
          0%, 100% { transform: rotate(-14deg); }
          50% { transform: rotate(14deg); }
        }
        @keyframes mperroChispa {
          0%, 100% { transform: scale(0.2) rotate(0deg); opacity: 0; }
          50% { transform: scale(1.15) rotate(90deg); opacity: 1; }
        }
        @media (prefers-reduced-motion: reduce) { .mperro-anim, .mperro-anim * { animation: none !important; } }
      `}</style>
      <defs>
        <clipPath id="mperro-torso-clip">
          <path d="M68,112 Q62,142 67,172 Q100,181 133,172 Q138,142 132,112 Q100,103 68,112 Z" />
        </clipPath>
      </defs>
      <g className="mperro-anim" stroke="#1a1a1a" strokeLinejoin="round" strokeLinecap="round">
        <ellipse className="mperro-sombra" cx="100" cy="190" rx="44" ry="7" fill="#000" stroke="none" />

        {/* chispas doradas de celebración */}
        <g transform="translate(26 40)"><path className="mperro-chispa" d="M0,-12 L3.5,-3.5 L12,0 L3.5,3.5 L0,12 L-3.5,3.5 L-12,0 L-3.5,-3.5 Z" fill="#fde047" strokeWidth="3" /></g>
        <g transform="translate(176 52)"><path className="mperro-chispa mperro-chispa-2" d="M0,-12 L3.5,-3.5 L12,0 L3.5,3.5 L0,12 L-3.5,3.5 L-12,0 L-3.5,-3.5 Z" fill="#fde047" strokeWidth="3" /></g>
        <g transform="translate(174 138)"><path className="mperro-chispa mperro-chispa-3" d="M0,-10 L3,-3 L10,0 L3,3 L0,10 L-3,3 L-10,0 L-3,-3 Z" fill="#fff" strokeWidth="3" /></g>

        <g className="mperro-salto">
          {/* cola (detrás del cuerpo) */}
          <g className="mperro-cola">
            <path d="M124,158 Q158,156 166,120" fill="none" strokeWidth="18" />
            <path d="M124,158 Q158,156 166,120" fill="none" stroke="#f2a03d" strokeWidth="10" />
            <circle cx="166" cy="118" r="5" fill="#fff1d6" stroke="none" />
          </g>

          {/* patas */}
          <rect x="76" y="160" width="14" height="18" fill="#f2a03d" strokeWidth="5" />
          <rect x="110" y="160" width="14" height="18" fill="#f2a03d" strokeWidth="5" />
          <ellipse cx="81" cy="180" rx="15" ry="8" fill="#fff1d6" strokeWidth="5" />
          <ellipse cx="119" cy="180" rx="15" ry="8" fill="#fff1d6" strokeWidth="5" />
          <path d="M77,176 L77,182 M85,176 L85,182 M115,176 L115,182 M123,176 L123,182" strokeWidth="2.5" fill="none" />

          {/* camiseta verdiblanca */}
          <path d="M68,112 Q62,142 67,172 Q100,181 133,172 Q138,142 132,112 Q100,103 68,112 Z" fill="#16a34a" stroke="none" />
          <g clipPath="url(#mperro-torso-clip)" fill="#fff" stroke="none">
            <rect x="80" y="100" width="10" height="90" />
            <rect x="100" y="100" width="10" height="90" />
            <rect x="120" y="100" width="10" height="90" />
          </g>
          <path d="M68,112 Q62,142 67,172 Q100,181 133,172 Q138,142 132,112 Q100,103 68,112 Z" fill="none" strokeWidth="5" />
          <path d="M86,110 L100,124 L114,110" fill="none" stroke="#fff" strokeWidth="5" />

          {/* medalla de oro colgando */}
          <g className="mperro-medalla">
            <path d="M89,110 L100,138 L111,110" fill="none" strokeWidth="11" />
            <path d="M89,110 L100,138 L111,110" fill="none" stroke="#dc2626" strokeWidth="5" />
            <circle cx="100" cy="146" r="14" fill="#facc15" strokeWidth="4.5" />
            <circle cx="100" cy="146" r="8.5" fill="#f59e0b" stroke="none" />
            <path d="M100,140 L102,144.5 L106.5,145 L103,148 L104,152.5 L100,150 L96,152.5 L97,148 L93.5,145 L98,144.5 Z" fill="#fef08a" strokeWidth="1.5" />
            <circle cx="94" cy="140" r="2.5" fill="#fff" stroke="none" />
          </g>

          {/* cabeza */}
          <g className="mperro-cabeza">
            <ellipse cx="100" cy="70" rx="52" ry="45" fill="#f2a03d" strokeWidth="5.5" />
            <ellipse cx="80" cy="61" rx="17" ry="16" fill="#8a4b1f" stroke="none" />
            <path d="M84,30 Q100,22 116,30 Q108,40 100,36 Q92,40 84,30 Z" fill="#fff1d6" stroke="none" />
            <ellipse cx="100" cy="89" rx="31" ry="21" fill="#fff1d6" strokeWidth="4" />
            <circle cx="66" cy="86" r="7" fill="#fb7185" stroke="none" opacity="0.55" />
            <circle cx="134" cy="86" r="7" fill="#fb7185" stroke="none" opacity="0.55" />

            {/* orejas caídas que rebotan */}
            <g className="mperro-oreja-i">
              <path d="M64,34 Q36,32 33,64 Q30,98 48,106 Q62,106 63,86 Q64,60 72,44 Z" fill="#8a4b1f" strokeWidth="5" />
              <path d="M58,46 Q44,56 44,80" fill="none" stroke="#5c2f12" strokeWidth="4" />
            </g>
            <g className="mperro-oreja-d">
              <path d="M136,34 Q164,32 167,64 Q170,98 152,106 Q138,106 137,86 Q136,60 128,44 Z" fill="#8a4b1f" strokeWidth="5" />
              <path d="M142,46 Q156,56 156,80" fill="none" stroke="#5c2f12" strokeWidth="4" />
            </g>

            {/* cejas de felicidad */}
            <path d="M70,42 Q80,36 90,42" fill="none" strokeWidth="4.5" />
            <path d="M110,42 Q120,36 130,42" fill="none" strokeWidth="4.5" />

            <g className="mperro-ojos">
              <ellipse cx="81" cy="61" rx="11" ry="13" fill="#fff" strokeWidth="4" />
              <ellipse cx="119" cy="61" rx="11" ry="13" fill="#fff" strokeWidth="4" />
              <circle cx="83" cy="63" r="6.5" fill="#1a1a1a" stroke="none" />
              <circle cx="117" cy="63" r="6.5" fill="#1a1a1a" stroke="none" />
              <circle cx="85.5" cy="59.5" r="2.6" fill="#fff" stroke="none" />
              <circle cx="119.5" cy="59.5" r="2.6" fill="#fff" stroke="none" />
            </g>

            {/* boca abierta con lengua afuera */}
            <path d="M80,90 Q100,96 120,90 Q116,112 100,113 Q84,112 80,90 Z" fill="#7f1d1d" strokeWidth="4.5" />
            <g className="mperro-lengua">
              <path d="M91,103 Q88,126 100,128 Q112,126 109,103 Z" fill="#f472b6" strokeWidth="4" />
              <path d="M100,108 L100,121" fill="none" stroke="#be185d" strokeWidth="2.5" />
            </g>
            <path d="M100,86 L100,93" fill="none" strokeWidth="3.5" />
            <ellipse cx="100" cy="80" rx="11" ry="7.5" fill="#1a1a1a" strokeWidth="2" />
            <ellipse cx="96" cy="77.5" rx="3.5" ry="2" fill="#fff" stroke="none" />
          </g>

          {/* brazos arriba celebrando (delante de las orejas para que se lean) */}
          <g className="mperro-brazo-i">
            <path d="M74,122 L44,88" fill="none" strokeWidth="19" />
            <path d="M74,122 L44,88" fill="none" stroke="#f2a03d" strokeWidth="11" />
            <circle cx="42" cy="85" r="10" fill="#fff1d6" strokeWidth="5" />
            <circle cx="75" cy="121" r="10" fill="#16a34a" strokeWidth="5" />
          </g>
          <g className="mperro-brazo-d">
            <path d="M126,122 L156,88" fill="none" strokeWidth="19" />
            <path d="M126,122 L156,88" fill="none" stroke="#f2a03d" strokeWidth="11" />
            <circle cx="158" cy="85" r="10" fill="#fff1d6" strokeWidth="5" />
            <circle cx="125" cy="121" r="10" fill="#16a34a" strokeWidth="5" />
          </g>
        </g>
      </g>
    </svg>
  )
}
