/** Fantasma que se esfuma y solo deja los guayos: la mascota del premio "Desaparecido" (el que no llegó al partido). */
export function Fantasma({ size = 180 }: { size?: number }) {
  return (
    <svg viewBox="0 0 200 200" width={size} height={size} role="img" aria-label="Fantasma con guayos que aparece y desaparece" style={{ overflow: 'visible', display: 'block' }}>
      <style>{`
        .mfantasma-anim * { transform-box: fill-box; }
        .mfantasma-sombra { transform-origin: 50% 50%; animation: mfantasmaSombra 2s ease-in-out infinite; }
        .mfantasma-flota { animation: mfantasmaFlota 2s ease-in-out infinite; }
        /* solo se esfuma el cuerpo: los guayos se quedan, como prueba de que sí estaba inscrito */
        .mfantasma-cuerpo { animation: mfantasmaDesaparece 3s ease-in-out infinite; }
        .mfantasma-tela { transform-origin: 50% 0%; animation: mfantasmaTela 1s ease-in-out infinite; }
        .mfantasma-brazo-i { transform-origin: 100% 50%; animation: mfantasmaBrazoI 0.8s ease-in-out infinite; }
        .mfantasma-brazo-d { transform-origin: 0% 50%; animation: mfantasmaBrazoD 0.8s ease-in-out infinite; }
        .mfantasma-ojos { transform-origin: 50% 50%; animation: mfantasmaParpadeo 2.5s linear infinite; }
        .mfantasma-boca { transform-origin: 50% 50%; animation: mfantasmaBu 1s ease-in-out infinite; }
        .mfantasma-guayo-i { transform-origin: 30% 0%; animation: mfantasmaPatada 0.8s ease-in-out infinite; }
        .mfantasma-guayo-d { transform-origin: 30% 0%; animation: mfantasmaPatada 0.8s ease-in-out infinite; animation-delay: -0.4s; }
        .mfantasma-bu { transform-origin: 50% 50%; animation: mfantasmaTexto 1.5s ease-in-out infinite; }
        .mfantasma-balon { transform-origin: 50% 100%; animation: mfantasmaBalon 1s ease-in-out infinite; }
        .mfantasma-balon-giro { transform-origin: 50% 50%; animation: mfantasmaGiro 1.5s linear infinite; }
        @keyframes mfantasmaFlota {
          0%, 100% { transform: translateY(4px); }
          50% { transform: translateY(-14px); }
        }
        @keyframes mfantasmaSombra {
          0%, 100% { transform: scale(1); opacity: 0.4; }
          50% { transform: scale(0.65); opacity: 0.15; }
        }
        @keyframes mfantasmaDesaparece {
          0%, 30%, 90%, 100% { opacity: 1; }
          50%, 65% { opacity: 0.1; }
        }
        @keyframes mfantasmaTela {
          0%, 100% { transform: scaleX(1) skewX(0deg); }
          25% { transform: scaleX(1.04) skewX(4deg); }
          75% { transform: scaleX(0.97) skewX(-4deg); }
        }
        @keyframes mfantasmaBrazoI {
          0%, 100% { transform: rotate(18deg); }
          50% { transform: rotate(-22deg); }
        }
        @keyframes mfantasmaBrazoD {
          0%, 100% { transform: rotate(-18deg); }
          50% { transform: rotate(22deg); }
        }
        @keyframes mfantasmaParpadeo {
          0%, 88%, 96%, 100% { transform: scaleY(1); }
          92% { transform: scaleY(0.1); }
        }
        @keyframes mfantasmaBu {
          0%, 100% { transform: scale(0.85, 0.75); }
          50% { transform: scale(1.1, 1.2); }
        }
        @keyframes mfantasmaPatada {
          0%, 100% { transform: rotate(-12deg); }
          50% { transform: rotate(18deg); }
        }
        @keyframes mfantasmaTexto {
          0%, 100% { transform: scale(0.8) rotate(-8deg); }
          50% { transform: scale(1.15) rotate(8deg); }
        }
        @keyframes mfantasmaBalon {
          0%, 100% { transform: translateY(0) scale(1.1, 0.9); }
          15% { transform: translateY(-4px) scale(0.95, 1.05); }
          50% { transform: translateY(-24px) scale(1, 1); }
          85% { transform: translateY(-4px) scale(0.95, 1.05); }
        }
        @keyframes mfantasmaGiro {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        @media (prefers-reduced-motion: reduce) { .mfantasma-anim, .mfantasma-anim * { animation: none !important; } }
      `}</style>
      <g className="mfantasma-anim" stroke="#1a1a1a" strokeLinejoin="round" strokeLinecap="round">
        <ellipse className="mfantasma-sombra" cx="94" cy="196" rx="40" ry="6" fill="#000" stroke="none" />

        {/* balón botando al lado */}
        <g className="mfantasma-balon">
          <g className="mfantasma-balon-giro">
            <circle cx="166" cy="176" r="14" fill="#fff" strokeWidth="4.5" />
            <path d="M166,170 L171.5,174 L169.5,180.5 L162.5,180.5 L160.5,174 Z" fill="#1a1a1a" strokeWidth="1.5" />
            <path d="M166,170 L166,163 M171.5,174 L179,171 M169.5,180.5 L174,187 M162.5,180.5 L158,187 M160.5,174 L153,171" fill="none" strokeWidth="2.5" />
          </g>
        </g>

        <g className="mfantasma-flota">
          {/* guayos naranja fosforito para que se lean sobre fondo oscuro */}
          <g className="mfantasma-guayo-i">
            <path d="M72,168 L74,180 Q56,180 54,190 L84,190 Q88,180 86,168 Z" fill="#f97316" strokeWidth="4.5" />
            <path d="M60,184 L84,184" fill="none" stroke="#fff" strokeWidth="3" />
            <path d="M60,193 L60,197 M69,193 L69,197 M79,193 L79,197" fill="none" strokeWidth="4" />
          </g>
          <g className="mfantasma-guayo-d">
            <path d="M114,168 L116,180 Q98,180 96,190 L126,190 Q130,180 128,168 Z" fill="#f97316" strokeWidth="4.5" />
            <path d="M102,184 L126,184" fill="none" stroke="#fff" strokeWidth="3" />
            <path d="M102,193 L102,197 M111,193 L111,197 M121,193 L121,197" fill="none" strokeWidth="4" />
          </g>

          <g className="mfantasma-cuerpo">
            <g className="mfantasma-brazo-i">
              <path d="M54,104 Q30,94 24,112 Q30,128 54,124 Z" fill="#f8fafc" strokeWidth="5" />
            </g>
            <g className="mfantasma-brazo-d">
              <path d="M146,104 Q170,94 176,112 Q170,128 146,124 Z" fill="#f8fafc" strokeWidth="5" />
            </g>
            <path className="mfantasma-tela" d="M50,168 L50,90 Q50,30 100,30 Q150,30 150,90 L150,168 Q142,182 133,170 Q125,158 117,170 Q108,182 100,170 Q92,158 83,170 Q75,182 67,170 Q58,158 50,168 Z" fill="#f8fafc" strokeWidth="5.5" />
            {/* sombra lateral para que no se vea plano */}
            <path d="M136,52 Q144,70 144,96 L144,162 Q140,166 136,162 Q138,120 132,70 Q130,58 136,52 Z" fill="#cbd5e1" stroke="none" />
            <ellipse cx="74" cy="52" rx="10" ry="6" fill="#fff" stroke="none" transform="rotate(-35 74 52)" />

            {/* cejas de susto */}
            <path d="M66,58 Q76,50 88,56" fill="none" strokeWidth="4.5" />
            <path d="M112,56 Q124,50 134,58" fill="none" strokeWidth="4.5" />
            <g className="mfantasma-ojos">
              <ellipse cx="78" cy="82" rx="13" ry="18" fill="#1a1a1a" />
              <ellipse cx="122" cy="82" rx="13" ry="18" fill="#1a1a1a" />
              <circle cx="82" cy="74" r="5" fill="#fff" stroke="none" />
              <circle cx="126" cy="74" r="5" fill="#fff" stroke="none" />
              <circle cx="75" cy="90" r="2.5" fill="#fff" stroke="none" />
              <circle cx="119" cy="90" r="2.5" fill="#fff" stroke="none" />
            </g>
            <circle cx="62" cy="108" r="7" fill="#f9a8d4" stroke="none" />
            <circle cx="138" cy="108" r="7" fill="#f9a8d4" stroke="none" />
            <g className="mfantasma-boca">
              <ellipse cx="100" cy="122" rx="13" ry="16" fill="#3b0764" strokeWidth="4.5" />
              <ellipse cx="100" cy="130" rx="7" ry="5" fill="#f472b6" stroke="none" />
            </g>
          </g>
        </g>

        <g transform="translate(166 40)">
          <text className="mfantasma-bu" x="0" y="0" textAnchor="middle" dominantBaseline="middle" fontFamily="system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif" fontWeight="900" fontSize="26" fill="#fff" stroke="#1a1a1a" strokeWidth="6" paintOrder="stroke">¡BU!</text>
        </g>
      </g>
    </svg>
  )
}
