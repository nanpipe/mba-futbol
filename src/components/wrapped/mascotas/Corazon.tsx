/** Corazón enamorado que late lub-dub: historia de "los más queridos 👍". */
export function Corazon({ size = 180 }: { size?: number }) {
  return (
    <svg viewBox="0 0 200 200" width={size} height={size} role="img" aria-label="Corazón enamorado latiendo con corazoncitos que suben" style={{ overflow: 'visible', display: 'block' }}>
      <style>{`
        .mcorazon-latido { transform-box: fill-box; transform-origin: 50% 60%; animation: mcorazonLatido 1.1s ease-in-out infinite; }
        @keyframes mcorazonLatido {
          0%, 100% { transform: scale(1, 1); }
          10% { transform: scale(1.18, 1.12); }
          20% { transform: scale(0.95, 0.98); }
          32% { transform: scale(1.12, 1.08); }
          46% { transform: scale(1, 1); }
        }
        .mcorazon-onda { transform-box: fill-box; transform-origin: 50% 50%; animation: mcorazonOnda 1.1s ease-out infinite; }
        .mcorazon-onda2 { animation-delay: -0.55s; }
        @keyframes mcorazonOnda {
          0% { transform: scale(0.55); opacity: 0.9; }
          100% { transform: scale(1.35); opacity: 0; }
        }
        .mcorazon-ojo { transform-box: fill-box; transform-origin: 50% 50%; animation: mcorazonOjo 0.55s ease-in-out infinite alternate; }
        @keyframes mcorazonOjo { from { transform: scale(0.85); } to { transform: scale(1.2); } }
        .mcorazon-mini { transform-box: fill-box; transform-origin: 50% 50%; animation: mcorazonSube 2.2s ease-out infinite; }
        .mcorazon-mini2 { animation-delay: -0.75s; }
        .mcorazon-mini3 { animation-delay: -1.5s; }
        @keyframes mcorazonSube {
          0% { transform: translate(0, 30px) scale(0.3) rotate(0deg); opacity: 0; }
          15% { opacity: 1; }
          50% { transform: translate(-8px, -15px) scale(1) rotate(-12deg); }
          100% { transform: translate(6px, -60px) scale(0.8) rotate(12deg); opacity: 0; }
        }
        @media (prefers-reduced-motion: reduce) { .mcorazon-anim, .mcorazon-anim * { animation: none !important; } }
      `}</style>
      <g className="mcorazon-anim" strokeLinecap="round" strokeLinejoin="round">
        {/* Ondas del latido, detrás */}
        <circle className="mcorazon-onda" cx="100" cy="108" r="88" fill="none" stroke="#fda4af" strokeWidth="6" />
        <circle className="mcorazon-onda mcorazon-onda2" cx="100" cy="108" r="88" fill="none" stroke="#ffffff" strokeWidth="5" />

        <g className="mcorazon-latido">
          <path d="M100 172 C44 136 18 104 26 74 C34 42 80 34 100 66 C120 34 166 42 174 74 C182 104 156 136 100 172 Z" fill="#ef233c" stroke="#1a1a1a" strokeWidth="6" />
          {/* Brillo: da volumen sin detalle fino */}
          <path d="M44 74 Q48 56 66 54" fill="none" stroke="#ffffff" strokeWidth="7" opacity="0.85" />
          <circle cx="42" cy="88" r="4" fill="#ffffff" opacity="0.85" />

          {/* Ojos de corazón */}
          <path className="mcorazon-ojo" d="M74 112 C58 102 56 90 64 86 C69 84 73 87 74 91 C75 87 79 84 84 86 C92 90 90 102 74 112 Z" fill="#ffffff" stroke="#1a1a1a" strokeWidth="4" />
          <path className="mcorazon-ojo" d="M126 112 C110 102 108 90 116 86 C121 84 125 87 126 91 C127 87 131 84 136 86 C144 90 142 102 126 112 Z" fill="#ffffff" stroke="#1a1a1a" strokeWidth="4" />

          {/* Cachetes y sonrisa boba */}
          <ellipse cx="58" cy="122" rx="10" ry="6" fill="#ff8fab" />
          <ellipse cx="142" cy="122" rx="10" ry="6" fill="#ff8fab" />
          <path d="M84 120 Q100 146 116 120 Z" fill="#1a1a1a" stroke="#1a1a1a" strokeWidth="4" />
          <path d="M92 132 Q100 127 108 132 Q100 139 92 132 Z" fill="#ff8fab" />
        </g>

        {/* Corazoncitos que suben */}
        <path className="mcorazon-mini" d="M24 60 C12 52 10 44 15 41 C19 39 22 41 24 44 C26 41 29 39 33 41 C38 44 36 52 24 60 Z" fill="#ff4d8d" stroke="#1a1a1a" strokeWidth="3.5" />
        <path className="mcorazon-mini mcorazon-mini2" d="M176 52 C164 44 162 36 167 33 C171 31 174 33 176 36 C178 33 181 31 185 33 C190 36 188 44 176 52 Z" fill="#ffffff" stroke="#1a1a1a" strokeWidth="3.5" />
        <path className="mcorazon-mini mcorazon-mini3" d="M100 30 C88 22 86 14 91 11 C95 9 98 11 100 14 C102 11 105 9 109 11 C114 14 112 22 100 30 Z" fill="#ff4d8d" stroke="#1a1a1a" strokeWidth="3.5" />
      </g>
    </svg>
  )
}
