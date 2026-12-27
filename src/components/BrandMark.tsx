interface BrandMarkProps {
  className?: string;
}

export function BrandMark({ className = 'h-16 w-16' }: BrandMarkProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 512 512"
      className={className}
      role="img"
      aria-label="Emblema Hello World"
    >
      <defs>
        <radialGradient id="hw-brand-bg" cx="30%" cy="22%" r="90%">
          <stop offset="0%" stopColor="#196b7d" />
          <stop offset="55%" stopColor="#0f4c5c" />
          <stop offset="100%" stopColor="#0a333f" />
        </radialGradient>
      </defs>
      <rect width="512" height="512" rx="116" fill="url(#hw-brand-bg)" />
      <g
        fill="none"
        stroke="#f6f8f8"
        strokeWidth="22"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <circle cx="256" cy="256" r="132" />
        <ellipse cx="256" cy="256" rx="60" ry="132" />
        <line x1="124" y1="256" x2="388" y2="256" />
        <path d="M150 182 Q256 218 362 182" strokeWidth="18" opacity="0.9" />
        <path d="M150 330 Q256 294 362 330" strokeWidth="18" opacity="0.9" />
      </g>
      <circle
        cx="352"
        cy="158"
        r="24"
        fill="#7fd8ca"
        stroke="#0f4c5c"
        strokeWidth="12"
      />
    </svg>
  );
}
