interface DropPressLogoProps {
  size?: number;
  className?: string;
}

/**
 * Crisp geometric prism-and-drop brand emblem on obsidian #090D16 rounded-square
 * with glowing cyan (#06B6D4) and indigo (#6366F1) glass facets.
 */
export function DropPressLogo({ size = 26, className = '' }: DropPressLogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={`dp-logo-svg shrink-0 ${className}`}
    >
      <defs>
        <linearGradient id="dp-mark-bg-glow" x1="6" y1="6" x2="58" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#06B6D4" stopOpacity="0.34" />
          <stop offset="50%" stopColor="#090D16" stopOpacity="0" />
          <stop offset="100%" stopColor="#6366F1" stopOpacity="0.36" />
        </linearGradient>
        <linearGradient id="dp-mark-border" x1="4" y1="4" x2="60" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#06B6D4" stopOpacity="0.92" />
          <stop offset="52%" stopColor="#38BDF8" stopOpacity="0.36" />
          <stop offset="100%" stopColor="#6366F1" stopOpacity="0.95" />
        </linearGradient>
        <linearGradient id="dp-mark-left" x1="32" y1="12" x2="17" y2="48" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#67E8F9" />
          <stop offset="58%" stopColor="#06B6D4" />
          <stop offset="100%" stopColor="#0E7490" />
        </linearGradient>
        <linearGradient id="dp-mark-right" x1="32" y1="12" x2="48" y2="48" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#A5B4FC" />
          <stop offset="55%" stopColor="#6366F1" />
          <stop offset="100%" stopColor="#3730A3" />
        </linearGradient>
        <linearGradient id="dp-mark-sheen" x1="12" y1="6" x2="48" y2="30" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
        </linearGradient>
      </defs>

      <rect x="2" y="2" width="60" height="60" rx="16" fill="#090D16" />
      <rect x="2" y="2" width="60" height="60" rx="16" fill="url(#dp-mark-bg-glow)" />
      <rect
        x="2.75"
        y="2.75"
        width="58.5"
        height="58.5"
        rx="15.25"
        stroke="url(#dp-mark-border)"
        strokeWidth="1.6"
      />
      <path d="M18 3H46C54.3 3 61 9.7 61 18V23L3 40V18C3 9.7 9.7 3 18 3Z" fill="url(#dp-mark-sheen)" />

      <path d="M32 12.5C32 12.5 18 28 18 37.5C18 45.23 24.27 51.5 32 51.5V12.5Z" fill="url(#dp-mark-left)" />
      <path d="M32 12.5C32 12.5 46 28 46 37.5C46 45.23 39.73 51.5 32 51.5V12.5Z" fill="url(#dp-mark-right)" />
      <path d="M32 21L41.5 36.5L32 45L22.5 36.5L32 21Z" fill="#FFFFFF" fillOpacity="0.18" />
      <path d="M32 21L41.5 36.5L32 34.2L22.5 36.5L32 21Z" fill="#FFFFFF" fillOpacity="0.28" />
      <path d="M32 13V51" stroke="#E0F2FE" strokeOpacity="0.55" strokeWidth="1.2" />
      <circle cx="26.5" cy="31.5" r="2.2" fill="#FFFFFF" fillOpacity="0.88" />
    </svg>
  );
}
