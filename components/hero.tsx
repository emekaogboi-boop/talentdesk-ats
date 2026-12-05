import type { ReactNode } from "react";

const ROSETTE_ANGLES = Array.from({ length: 12 }, (_, i) => i * 15);

function HeroTexture() {
  return (
    <svg className="pointer-events-none absolute inset-0 h-full w-full text-champagne" aria-hidden focusable="false">
      <defs>
        <pattern
          id="hero-pinstripe"
          width="7"
          height="7"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(32)"
        >
          <line x1="0" y1="0" x2="0" y2="7" stroke="currentColor" strokeWidth="0.6" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#hero-pinstripe)" opacity="0.07" />
      <svg x="62%" y="-18%" width="640" height="640" viewBox="-320 -320 640 640" overflow="visible" opacity="0.14">
        {ROSETTE_ANGLES.map((angle) => (
          <ellipse
            key={angle}
            rx="260"
            ry="84"
            transform={`rotate(${angle})`}
            fill="none"
            stroke="currentColor"
            strokeWidth="0.7"
          />
        ))}
        <circle r="60" fill="none" stroke="currentColor" strokeWidth="0.7" />
        <circle r="110" fill="none" stroke="currentColor" strokeWidth="0.7" />
      </svg>
    </svg>
  );
}

export function Hero({ children }: { children: ReactNode }) {
  return (
    <div>
      <div className="hero-bg relative overflow-hidden">
        <HeroTexture />
        <div className="relative mx-auto w-full max-w-6xl px-4 py-14 sm:px-6 sm:py-20">{children}</div>
      </div>
      <div className="brass-rule" aria-hidden />
    </div>
  );
}
