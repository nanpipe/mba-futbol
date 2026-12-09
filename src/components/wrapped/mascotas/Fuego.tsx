/** Balón en llamas con cara de malo y chispas: historia "el día que la rompieron" (mejor goleada). */
export function Fuego({ size = 180 }: { size?: number }) {
  return (
    <svg viewBox="0 0 200 200" width={size} height={size} role="img" aria-label="Balón en llamas con cara de malo" style={{ overflow: 'visible', display: 'block' }}>
      <style>{`
        .mfuego-llama { transform-box: fill-box; transform-origin: 50% 100%; }
        .mfuego-llama-roja { animation: mfuegoLlamaA 0.9s ease-in-out infinite; }
        .mfuego-llama-naranja { animation: mfuegoLlamaB 0.7s ease-in-out infinite; }
        .mfuego-llama-amarilla { animation: mfuegoLlamaA 0.6s ease-in-out infinite reverse; }
        .mfuego-balon { animation: mfuegoBalon 0.6s ease-in-out infinite; }
        .mfuego-chispa { transform-box: fill-box; transform-origin: 50% 50%; animation: mfuegoChispa 1.4s ease-out infinite; }
        .mfuego-ceja { animation: mfuegoCeja 1.2s ease-in-out infinite; }
        .mfuego-resplandor { transform-box: fill-box; transform-origin: 50% 50%; animation: mfuegoResplandor 0.9s ease-in-out infinite; }
        /* Dos patrones de titileo distintos para que las capas nunca coincidan */
        @keyframes mfuegoLlamaA {
          0%, 100% { transform: scale(1, 1) skewX(0deg); }
          25% { transform: scale(1.05, 0.9) skewX(4deg); }
          50% { transform: scale(0.96, 1.1) skewX(-3deg); }
          75% { transform: scale(1.03, 0.95) skewX(3deg); }
        }
        @keyframes mfuegoLlamaB {
          0%, 100% { transform: scale(1, 1.05) skewX(-3deg); }
          33% { transform: scale(0.94, 0.88) skewX(5deg); }
          66% { transform: scale(1.06, 1.12) skewX(-5deg); }
        }
        @keyframes mfuegoBalon {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(-5px); }
        }
        @keyframes mfuegoChispa {
          0% { transform: translate(0, 0) scale(1) rotate(0deg); opacity: 0; }
          10% { opacity: 1; }
          50% { transform: translate(6px, -35px) scale(0.9) rotate(90deg); opacity: 1; }
          100% { transform: translate(-4px, -70px) scale(0.3) rotate(180deg); opacity: 0; }
        }
        @keyframes mfuegoCeja {
          0%, 70%, 100% { transform: translateY(0); }
          80% { transform: translateY(-4px); }
          90% { transform: translateY(1px); }
        }
        @keyframes mfuegoResplandor {
          0%, 100% { transform: scale(1); opacity: 0.55; }
          50% { transform: scale(1.12); opacity: 0.85; }
        }
        @media (prefers-reduced-motion: reduce) { .mfuego-anim, .mfuego-anim * { animation: none !important; } }
      `}</style>
      <defs>
        <clipPath id="mfuego-clip">
          <circle cx="100" cy="130" r="42" />
        </clipPath>
      </defs>
      <g className="mfuego-anim">
        <ellipse className="mfuego-resplandor" cx="100" cy="176" rx="62" ry="10" fill="#f97316" />

        {/* Llamas en tres capas desfasadas */}
        <path className="mfuego-llama mfuego-llama-roja" d="M44 152 C26 112 40 80 56 62 C58 82 66 88 72 80 C68 54 80 30 96 8 C100 36 110 46 116 38 C120 28 124 22 134 14 C134 44 144 56 152 62 C168 92 166 126 156 152 Q100 176 44 152 Z" fill="#ef4444" stroke="#1a1a1a" strokeWidth="5" strokeLinejoin="round" />
        <path className="mfuego-llama mfuego-llama-naranja" d="M56 152 C44 120 52 98 64 84 C66 100 74 104 78 96 C78 72 88 54 100 36 C104 58 112 64 118 56 C124 66 138 78 142 92 C152 114 150 134 144 152 Q100 170 56 152 Z" fill="#f97316" />
        <path className="mfuego-llama mfuego-llama-amarilla" d="M72 152 C64 130 70 114 80 104 C82 116 88 118 90 110 C92 94 98 82 106 70 C110 86 118 94 122 100 C132 118 130 138 128 152 Z" fill="#facc15" />

        {/* Chispas */}
        <g transform="translate(62 70)"><path className="mfuego-chispa" d="M0 -9 L6 0 L0 9 L-6 0 Z" fill="#fde047" stroke="#1a1a1a" strokeWidth="2" /></g>
        <g transform="translate(96 40)"><path className="mfuego-chispa" d="M0 -9 L6 0 L0 9 L-6 0 Z" fill="#fde047" stroke="#1a1a1a" strokeWidth="2" style={{ animationDelay: '-0.5s' }} /></g>
        <g transform="translate(130 52)"><path className="mfuego-chispa" d="M0 -9 L6 0 L0 9 L-6 0 Z" fill="#fb923c" stroke="#1a1a1a" strokeWidth="2" style={{ animationDelay: '-0.9s' }} /></g>
        <g transform="translate(150 90)"><path className="mfuego-chispa" d="M0 -7 L5 0 L0 7 L-5 0 Z" fill="#fde047" stroke="#1a1a1a" strokeWidth="2" style={{ animationDelay: '-0.3s', animationDuration: '1.1s' }} /></g>
        <g transform="translate(46 100)"><path className="mfuego-chispa" d="M0 -7 L5 0 L0 7 L-5 0 Z" fill="#fb923c" stroke="#1a1a1a" strokeWidth="2" style={{ animationDelay: '-1.1s', animationDuration: '1.2s' }} /></g>
        <g transform="translate(114 24)"><path className="mfuego-chispa" d="M0 -7 L5 0 L0 7 L-5 0 Z" fill="#fde047" stroke="#1a1a1a" strokeWidth="2" style={{ animationDelay: '-0.7s', animationDuration: '1.6s' }} /></g>

        {/* Balón malandro */}
        <g className="mfuego-balon">
          <circle cx="100" cy="130" r="42" fill="#fff" />
          <g clipPath="url(#mfuego-clip)" fill="#1a1a1a">
            <g transform="translate(100 130) scale(1.1)">
              <path d="M0 -24 L-9.5 -30.9 L-5.9 -42.1 L5.9 -42.1 L9.5 -30.9 Z" />
              <path d="M22.8 -7.4 L26.4 -18.6 L38.2 -18.6 L41.8 -7.4 L32.3 -0.5 Z" />
              <path d="M14.1 19.4 L25.9 19.4 L29.5 30.6 L20 37.5 L10.5 30.6 Z" />
              <path d="M-14.1 19.4 L-10.5 30.6 L-20 37.5 L-29.5 30.6 L-25.9 19.4 Z" />
              <path d="M-22.8 -7.4 L-32.3 -0.5 L-41.8 -7.4 L-38.2 -18.6 L-26.4 -18.6 Z" />
            </g>
          </g>
          <circle cx="100" cy="130" r="42" fill="none" stroke="#1a1a1a" strokeWidth="5" />

          {/* Ojos entrecerrados de malo */}
          <ellipse cx="86" cy="124" rx="9" ry="9" fill="#fff" stroke="#1a1a1a" strokeWidth="4" />
          <circle cx="89" cy="127" r="4.5" fill="#1a1a1a" />
          <ellipse cx="114" cy="124" rx="9" ry="9" fill="#fff" stroke="#1a1a1a" strokeWidth="4" />
          <circle cx="117" cy="127" r="4.5" fill="#1a1a1a" />
          <g className="mfuego-ceja">
            <path d="M74 110 L96 120" stroke="#1a1a1a" strokeWidth="7" strokeLinecap="round" />
            <path d="M126 110 L104 120" stroke="#1a1a1a" strokeWidth="7" strokeLinecap="round" />
          </g>
          {/* Sonrisa torcida con dientes */}
          <path d="M80 142 Q102 162 124 138 Q104 150 80 142 Z" fill="#fff" stroke="#1a1a1a" strokeWidth="4" strokeLinejoin="round" />
          <path d="M94 146 V152 M106 146 V152 M116 142 V148" stroke="#1a1a1a" strokeWidth="2.5" strokeLinecap="round" />
        </g>
      </g>
    </svg>
  )
}
