/** Balón clásico con cara rebotando con squash & stretch: historias de "tus números" y "goles". */
export function Balon({ size = 180 }: { size?: number }) {
  return (
    <svg viewBox="0 0 200 200" width={size} height={size} role="img" aria-label="Balón de fútbol feliz rebotando" style={{ overflow: 'visible', display: 'block' }}>
      <style>{`
        .mbalon-salto { animation: mbalonSalto 1s infinite; }
        /* El grupo mide de -50 a 50 (círculo guía), así que 88% en Y cae justo en el borde inferior del balón */
        .mbalon-squash { transform-box: fill-box; transform-origin: 50% 88%; animation: mbalonSquash 1s infinite; }
        .mbalon-giro { transform-box: fill-box; transform-origin: 50% 50%; animation: mbalonGiro 1.2s linear infinite; }
        .mbalon-sombra { transform-box: fill-box; transform-origin: 50% 50%; animation: mbalonSombra 1s infinite; }
        .mbalon-lineas { transform-box: fill-box; transform-origin: 50% 50%; animation: mbalonLineas 1s infinite; }
        .mbalon-polvo-izq { transform-box: fill-box; transform-origin: 50% 50%; animation: mbalonPolvoIzq 1s ease-out infinite; }
        .mbalon-polvo-der { transform-box: fill-box; transform-origin: 50% 50%; animation: mbalonPolvoDer 1s ease-out infinite; }
        .mbalon-ojo { transform-box: fill-box; transform-origin: 50% 50%; animation: mbalonParpadeo 2s infinite; }
        @keyframes mbalonSalto {
          0%, 4% { transform: translateY(0); animation-timing-function: cubic-bezier(.2,.7,.4,1); }
          50% { transform: translateY(-82px); animation-timing-function: cubic-bezier(.6,0,.8,.3); }
          96%, 100% { transform: translateY(0); }
        }
        @keyframes mbalonSquash {
          0% { transform: scale(1.3, 0.7); }
          7% { transform: scale(0.85, 1.2); }
          20%, 50% { transform: scale(1, 1); }
          80% { transform: scale(0.95, 1.06); }
          94% { transform: scale(0.88, 1.15); }
          97% { transform: scale(1.38, 0.62); }
          100% { transform: scale(1.3, 0.7); }
        }
        @keyframes mbalonGiro { to { transform: rotate(360deg); } }
        @keyframes mbalonSombra {
          0%, 4%, 96%, 100% { transform: scaleX(1.15); opacity: 0.55; }
          50% { transform: scaleX(0.45); opacity: 0.2; }
        }
        @keyframes mbalonLineas {
          0%, 100% { opacity: 1; transform: scaleY(1.1); }
          30%, 70% { opacity: 0; transform: scaleY(0.3); }
        }
        @keyframes mbalonPolvoIzq {
          0% { transform: translate(0, 0) scale(0.3); opacity: 1; }
          30%, 100% { transform: translate(-24px, -10px) scale(1.5); opacity: 0; }
        }
        @keyframes mbalonPolvoDer {
          0% { transform: translate(0, 0) scale(0.3); opacity: 1; }
          30%, 100% { transform: translate(24px, -10px) scale(1.5); opacity: 0; }
        }
        @keyframes mbalonParpadeo {
          0%, 80%, 88%, 100% { transform: scaleY(1); }
          84% { transform: scaleY(0.1); }
        }
        @media (prefers-reduced-motion: reduce) { .mbalon-anim, .mbalon-anim * { animation: none !important; } }
      `}</style>
      <defs>
        <clipPath id="mbalon-clip">
          <circle cx="0" cy="0" r="37" />
        </clipPath>
      </defs>
      <g className="mbalon-anim">
        <ellipse className="mbalon-sombra" cx="100" cy="180" rx="38" ry="7" fill="#000" />
        <circle className="mbalon-polvo-izq" cx="66" cy="174" r="9" fill="#e5e7eb" stroke="#1a1a1a" strokeWidth="3" />
        <circle className="mbalon-polvo-der" cx="134" cy="174" r="9" fill="#e5e7eb" stroke="#1a1a1a" strokeWidth="3" />

        <g className="mbalon-salto">
          <g className="mbalon-lineas">
            <path d="M48 112 V146 M36 122 V140 M152 112 V146 M164 122 V140" stroke="#fff" strokeWidth="5" strokeLinecap="round" />
          </g>
          <g transform="translate(100 134)">
            <g className="mbalon-squash">
              <circle r="50" fill="none" />
              <circle r="38" fill="#fff" />
              <g className="mbalon-giro">
                <circle r="50" fill="none" />
                <g clipPath="url(#mbalon-clip)" fill="#1a1a1a" stroke="#1a1a1a" strokeWidth="3" strokeLinejoin="round">
                  <path d="M0 -11 L10.5 -3.4 L6.5 8.9 L-6.5 8.9 L-10.5 -3.4 Z" />
                  <path d="M0 -24 L-9.5 -30.9 L-5.9 -42.1 L5.9 -42.1 L9.5 -30.9 Z" />
                  <path d="M22.8 -7.4 L26.4 -18.6 L38.2 -18.6 L41.8 -7.4 L32.3 -0.5 Z" />
                  <path d="M14.1 19.4 L25.9 19.4 L29.5 30.6 L20 37.5 L10.5 30.6 Z" />
                  <path d="M-14.1 19.4 L-10.5 30.6 L-20 37.5 L-29.5 30.6 L-25.9 19.4 Z" />
                  <path d="M-22.8 -7.4 L-32.3 -0.5 L-41.8 -7.4 L-38.2 -18.6 L-26.4 -18.6 Z" />
                  <path d="M0 -11 L0 -24 M10.5 -3.4 L22.8 -7.4 M6.5 8.9 L14.1 19.4 M-6.5 8.9 L-14.1 19.4 M-10.5 -3.4 L-22.8 -7.4" fill="none" />
                </g>
              </g>
              <circle r="38" fill="none" stroke="#1a1a1a" strokeWidth="5" />
              {/* Brillo fijo: no gira con los parches */}
              <path d="M-26 -16 A30 30 0 0 1 -10 -30" fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" opacity="0.9" />
              {/* Cara */}
              <g className="mbalon-ojo">
                <ellipse cx="-13" cy="-6" rx="9" ry="11" fill="#fff" stroke="#1a1a1a" strokeWidth="4" />
                <circle cx="-11" cy="-4" r="5" fill="#1a1a1a" />
              </g>
              <g className="mbalon-ojo">
                <ellipse cx="13" cy="-6" rx="9" ry="11" fill="#fff" stroke="#1a1a1a" strokeWidth="4" />
                <circle cx="15" cy="-4" r="5" fill="#1a1a1a" />
              </g>
              <path d="M-14 12 Q0 30 14 12 Z" fill="#dc2626" stroke="#1a1a1a" strokeWidth="4" strokeLinejoin="round" />
            </g>
          </g>
        </g>
      </g>
    </svg>
  )
}
