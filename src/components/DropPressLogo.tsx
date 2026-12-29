interface DropPressLogoProps {
  size?: number;
  className?: string;
}

/**
 * Layered geometric prism-and-drop SVG brand mark with glass specular highlights
 * and soft outer theme glow.
 */
export function DropPressLogo({ size = 26, className = '' }: DropPressLogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className={`dp-logo-svg shrink-0 ${className}`}
    >
      <defs>
        <linearGradient id="dp-prism-bg" x1="4" y1="3" x2="28" y2="29" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="var(--accent-hover)" />
          <stop offset="52%" stopColor="var(--accent)" />
          <stop offset="100%" stopColor="#4F46E5" />
        </linearGradient>
        <linearGradient id="dp-drop-core" x1="16" y1="7" x2="16" y2="25" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.96" />
          <stop offset="58%" stopColor="var(--accent-text)" stopOpacity="0.92" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.72" />
        </linearGradient>
        <linearGradient id="dp-glass-shine" x1="6" y1="4" x2="24" y2="18" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.52" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* Outer faceted rounded prism base */}
      <rect x="2" y="2" width="28" height="28" rx="9" fill="url(#dp-prism-bg)" />
      <rect
        x="2.6"
        y="2.6"
        width="26.8"
        height="26.8"
        rx="8.4"
        stroke="rgba(255,255,255,0.34)"
        strokeWidth="1.1"
      />

      {/* Top diagonal glass facet highlight */}
      <path
        d="M11 2.6H21C25.6 2.6 29.4 6.4 29.4 11V12.2L2.6 20V11C2.6 6.4 6.4 2.6 11 2.6Z"
        fill="url(#dp-glass-shine)"
      />

      {/* Inner geometric drop silhouette */}
      <path
        d="M16 7.4C16 7.4 9.6 14.3 9.6 18.6C9.6 22.13 12.47 25 16 25C19.53 25 22.4 22.13 22.4 18.6C22.4 14.3 16 7.4 16 7.4Z"
        fill="url(#dp-drop-core)"
      />

      {/* Faceted inner compression prism plane */}
      <path
        d="M16 7.4L22.4 18.6C22.4 22.13 19.53 25 16 25V7.4Z"
        fill="rgba(9, 13, 22, 0.16)"
      />

      {/* Crisp horizontal "press" horizon bar + specular dot */}
      <path
        d="M11.6 19.1H20.4"
        stroke="rgba(9, 13, 22, 0.34)"
        strokeWidth="1.35"
        strokeLinecap="round"
      />
      <circle cx="13.5" cy="16.1" r="1.25" fill="#FFFFFF" fillOpacity="0.92" />
    </svg>
  );
}
