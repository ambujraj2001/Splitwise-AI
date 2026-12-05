"use client";

import { cn } from "@/lib/utils";
import {
  assignUniqueAvatars,
  getAvatarStyle,
  preferredAvatarIndex,
} from "@/lib/avatars";

function LogoGlyph({ index, size }: { index: number; size: number }) {
  const s = getAvatarStyle(index);
  const common = {
    width: size,
    height: size,
    viewBox: "0 0 64 64",
    "aria-hidden": true as const,
  };

  switch (index) {
    case 0: // Leaf
      return (
        <svg {...common}>
          <circle cx="32" cy="32" r="32" fill={s.bg} />
          <path
            fill={s.fg}
            d="M32 12c8 9 18 17 18 28 0 9-8 15-18 15S14 49 14 40C14 29 24 21 32 12z"
          />
        </svg>
      );
    case 1: // Sun
      return (
        <svg {...common}>
          <circle cx="32" cy="32" r="32" fill={s.bg} />
          <circle cx="32" cy="32" r="12" fill={s.fg} />
          {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => {
            const r = (deg * Math.PI) / 180;
            const x1 = 32 + Math.cos(r) * 16;
            const y1 = 32 + Math.sin(r) * 16;
            const x2 = 32 + Math.cos(r) * 24;
            const y2 = 32 + Math.sin(r) * 24;
            return (
              <line
                key={deg}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke={s.fg}
                strokeWidth="3"
                strokeLinecap="round"
              />
            );
          })}
        </svg>
      );
    case 2: // Wave
      return (
        <svg {...common}>
          <circle cx="32" cy="32" r="32" fill={s.bg} />
          <path
            d="M8 36c6-8 12-8 18 0s12 8 18 0 12-8 18 0"
            stroke={s.fg}
            strokeWidth="4"
            fill="none"
            strokeLinecap="round"
          />
          <path
            d="M8 46c6-8 12-8 18 0s12 8 18 0 12-8 18 0"
            stroke={s.accent}
            strokeWidth="3"
            fill="none"
            strokeLinecap="round"
            opacity="0.7"
          />
        </svg>
      );
    case 3: // Diamond / berry
      return (
        <svg {...common}>
          <circle cx="32" cy="32" r="32" fill={s.bg} />
          <path d="M32 12 L48 32 L32 52 L16 32 Z" fill={s.fg} />
          <circle cx="32" cy="32" r="5" fill={s.accent} />
        </svg>
      );
    case 4: // Hex / grape
      return (
        <svg {...common}>
          <circle cx="32" cy="32" r="32" fill={s.bg} />
          <circle cx="24" cy="28" r="8" fill={s.fg} />
          <circle cx="40" cy="28" r="8" fill={s.fg} />
          <circle cx="32" cy="40" r="8" fill={s.fg} />
          <circle cx="32" cy="22" r="4" fill={s.accent} />
        </svg>
      );
    case 5: // Tree / forest
      return (
        <svg {...common}>
          <circle cx="32" cy="32" r="32" fill={s.bg} />
          <path d="M32 14 L46 36 H18 Z" fill={s.fg} />
          <path d="M32 22 L42 38 H22 Z" fill={s.accent} opacity="0.85" />
          <rect x="29" y="38" width="6" height="12" rx="1" fill={s.fg} />
        </svg>
      );
    case 6: // Mountain / sand
      return (
        <svg {...common}>
          <circle cx="32" cy="32" r="32" fill={s.bg} />
          <path d="M8 46 L24 22 L36 38 L44 28 L56 46 Z" fill={s.fg} />
          <path d="M24 22 L28 28 L20 28 Z" fill={s.accent} />
        </svg>
      );
    case 7: // Anchor / ocean
      return (
        <svg {...common}>
          <circle cx="32" cy="32" r="32" fill={s.bg} />
          <circle cx="32" cy="18" r="5" fill={s.fg} />
          <path
            d="M32 23 V44 M22 36 H42 M22 36 C22 48 42 48 42 36"
            stroke={s.fg}
            strokeWidth="3.5"
            fill="none"
            strokeLinecap="round"
          />
        </svg>
      );
    case 8: // Heart / blush
      return (
        <svg {...common}>
          <circle cx="32" cy="32" r="32" fill={s.bg} />
          <path
            d="M32 46 C32 46 14 34 14 24 C14 18 19 14 24 14 C28 14 32 18 32 18 C32 18 36 14 40 14 C45 14 50 18 50 24 C50 34 32 46 32 46 Z"
            fill={s.fg}
          />
        </svg>
      );
    default: // Star / slate
      return (
        <svg {...common}>
          <circle cx="32" cy="32" r="32" fill={s.bg} />
          <path
            d="M32 12 L36.5 24.5 L50 26 L40 35 L43 48 L32 41 L21 48 L24 35 L14 26 L27.5 24.5 Z"
            fill={s.fg}
          />
        </svg>
      );
  }
}

export function Avatar({
  name,
  url,
  size = 40,
  className,
  index,
  peers,
}: {
  name: string;
  url?: string | null;
  size?: number;
  className?: string;
  /** Force a logo index 0–9 */
  index?: number;
  /** Other names in the same group — guarantees unique logos */
  peers?: string[];
}) {
  let logoIndex = index ?? preferredAvatarIndex(name);
  if (peers && peers.length > 0) {
    const map = assignUniqueAvatars([name, ...peers]);
    logoIndex = map.get(name) ?? logoIndex;
  }

  return (
    <div
      className={cn("avatar !bg-transparent !p-0", className)}
      style={{ width: size, height: size }}
      aria-hidden
      title={getAvatarStyle(logoIndex).label}
    >
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="" />
      ) : (
        <LogoGlyph index={logoIndex} size={size} />
      )}
    </div>
  );
}
