/** Trébol de cuatro hojas sonriente con destellos de suerte: historia "Tu amuleto". */
export function Trebol({ size = 180 }: { size?: number }) {
  // Una sola hoja en forma de corazón con la punta en el origen; se rota 4 veces alrededor del centro.
  const hoja =
    'M0,0 C-4,-8 -40,-26 -38,-52 C-36,-72 -10,-73 0,-55 C10,-73 36,-72 38,-52 C40,-26 4,-8 0,0 Z'
  const destellos = [
    { x: 28, y: 40, s: 1.1, d: '0s' },
    { x: 172, y: 32, s: 1.3, d: '-0.5s' },
    { x: 178, y: 128, s: 0.9, d: '-1s' },
    { x: 22, y: 140, s: 1.2, d: '-1.4s' },
    { x: 100, y: 10, s: 0.8, d: '-0.8s' },
  ]
  return (
    <svg
      viewBox="0 0 200 200"
      width={size}
      height={size}
      role="img"
      aria-label="Trébol de cuatro hojas sonriente con destellos dorados"
      style={{ overflow: 'visible', display: 'block' }}
    >
      <style>{`
        .mtrebol-salto { transform-box: fill-box; transform-origin: 50% 100%; animation: mtrebolSalto 1.6s ease-in-out infinite; }
        .mtrebol-vaiven { transform-box: fill-box; transform-origin: 50% 100%; animation: mtrebolVaiven 3s ease-in-out infinite; }
        .mtrebol-hojas { transform-box: fill-box; transform-origin: 50% 50%; animation: mtrebolGiro 3s ease-in-out infinite; }
        .mtrebol-ojo { transform-box: fill-box; transform-origin: 50% 50%; animation: mtrebolParpadeo 3s infinite; }
        .mtrebol-brillo { transform-box: fill-box; transform-origin: 50% 50%; animation: mtrebolBrillo 1.8s ease-in-out infinite; }
        .mtrebol-cachete { animation: mtrebolCachete 1.6s ease-in-out infinite; }
        @keyframes mtrebolSalto {
          0%, 100% { transform: translateY(0) scale(1.06, 0.94); }
          45% { transform: translateY(-14px) scale(0.95, 1.06); }
          70% { transform: translateY(0) scale(1.08, 0.92); }
          85% { transform: translateY(-3px) scale(1, 1); }
        }
        @keyframes mtrebolVaiven {
          0%, 100% { transform: rotate(-9deg); }
          50% { transform: rotate(9deg); }
        }
        @keyframes mtrebolGiro {
          0% { transform: rotate(0deg); }
          50% { transform: rotate(45deg); }
          100% { transform: rotate(90deg); }
        }
        @keyframes mtrebolParpadeo {
          0%, 44%, 52%, 100% { transform: scaleY(1); }
          48% { transform: scaleY(0.1); }
        }
        @keyframes mtrebolBrillo {
          0%, 100% { transform: scale(0.2) rotate(0deg); opacity: 0; }
          50% { transform: scale(1.15) rotate(45deg); opacity: 1; }
        }
        @keyframes mtrebolCachete {
          0%, 100% { opacity: 0.55; }
          50% { opacity: 1; }
        }
        @media (prefers-reduced-motion: reduce) { .mtrebol-anim, .mtrebol-anim * { animation: none !important; } }
      `}</style>
      <g className="mtrebol-anim">
        {destellos.map((b, i) => (
          <g key={i} transform={`translate(${b.x} ${b.y}) scale(${b.s})`}>
            <path
              className="mtrebol-brillo"
              style={{ animationDelay: b.d }}
              d="M0,-14 Q2.5,-2.5 14,0 Q2.5,2.5 0,14 Q-2.5,2.5 -14,0 Q-2.5,-2.5 0,-14 Z"
              fill="#fde047"
              stroke="#1a1a1a"
              strokeWidth={3}
              strokeLinejoin="round"
            />
          </g>
        ))}
        <g className="mtrebol-salto">
          <g className="mtrebol-vaiven">
            {/* Tallo detrás de las hojas */}
            <path d="M100,100 C102,135 92,160 106,188" fill="none" stroke="#1a1a1a" strokeWidth={14} strokeLinecap="round" />
            <path d="M100,100 C102,135 92,160 106,188" fill="none" stroke="#16a34a" strokeWidth={6} strokeLinecap="round" />
            <g className="mtrebol-hojas">
              {[45, 135, 225, 315].map((r) => (
                <g key={r} transform={`translate(100 92) rotate(${r})`}>
                  <path d={hoja} fill="#22c55e" stroke="#1a1a1a" strokeWidth={5} strokeLinejoin="round" />
                  <path d="M0,-6 L0,-46" stroke="#166534" strokeWidth={4.5} strokeLinecap="round" />
                  <path d="M-22,-56 C-30,-50 -32,-42 -30,-34" fill="none" stroke="#bbf7d0" strokeWidth={4} strokeLinecap="round" />
                </g>
              ))}
            </g>
            {/* Carita en el centro */}
            <circle cx={100} cy={92} r={25} fill="#4ade80" stroke="#1a1a1a" strokeWidth={5} />
            <ellipse className="mtrebol-cachete" cx={81} cy={99} rx={5} ry={3.5} fill="#f472b6" />
            <ellipse className="mtrebol-cachete" cx={119} cy={99} rx={5} ry={3.5} fill="#f472b6" />
            <g className="mtrebol-ojo">
              <ellipse cx={90} cy={86} rx={5} ry={7} fill="#1a1a1a" />
              <ellipse cx={110} cy={86} rx={5} ry={7} fill="#1a1a1a" />
              <circle cx={91.5} cy={83.5} r={2} fill="#ffffff" />
              <circle cx={111.5} cy={83.5} r={2} fill="#ffffff" />
            </g>
            <path d="M88,98 Q100,112 112,98 Z" fill="#7f1d1d" stroke="#1a1a1a" strokeWidth={3.5} strokeLinejoin="round" />
          </g>
        </g>
      </g>
    </svg>
  )
}
