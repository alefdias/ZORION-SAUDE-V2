import { useId } from "react";

/**
 * Logo oficial ZORION Saúde v2 (Opção 3 — Pétalas Geométricas).
 * Responde automaticamente às variáveis CSS do tema ativo (--theme-200, --theme-600, --theme-800),
 * mudando de cor em tempo real ao trocar o tema (Oceano, Verde Clínico, Esmeralda, Pôr do Sol, Ametista, Rosa).
 */
export function ZorionLogo({ className = "w-8 h-8", style, title = "ZORION Saúde v2" }) {
  const gradId = useId();

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 512 512"
      className={className}
      style={style}
      role="img"
      aria-label={title}
    >
      {title && <title>{title}</title>}
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" style={{ stopColor: "var(--theme-600, #2563eb)" }} />
          <stop offset="100%" style={{ stopColor: "var(--theme-800, #1e40af)" }} />
        </linearGradient>
      </defs>

      {/* Container arredondado */}
      <rect x="24" y="24" width="464" height="464" rx="112" fill={`url(#${gradId})`} />

      {/* Pétalas Geométricas com cruz clínica em espaço negativo */}
      <g transform="translate(256,256)">
        <path
          d="M-26,-142 C-26,-156 -14,-166 0,-166 C48,-166 84,-130 84,-82 C84,-52 60,-28 30,-28 L-26,-28 Z"
          fill="#ffffff"
        />
        <path
          d="M142,-26 C156,-26 166,-14 166,0 C166,48 130,84 82,84 C52,84 28,60 28,30 L28,-26 Z"
          style={{ fill: "var(--theme-200, #bfdbfe)" }}
        />
        <path
          d="M26,142 C26,156 14,166 0,166 C-48,166 -84,130 -84,82 C-84,52 -60,28 -30,28 L26,28 Z"
          fill="#ffffff"
        />
        <path
          d="M-142,26 C-156,26 -166,14 -166,0 C-166,-48 -130,-84 -82,-84 C-52,-84 -28,-60 -28,-30 L-28,26 Z"
          style={{ fill: "var(--theme-200, #bfdbfe)" }}
        />
      </g>
    </svg>
  );
}

export default ZorionLogo;

