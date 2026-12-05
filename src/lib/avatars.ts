/** 10 distinct logo styles — assigned uniquely within a group of ≤10. */

export const AVATAR_COUNT = 10;

export type AvatarStyle = {
  id: number;
  label: string;
  bg: string;
  fg: string;
  accent: string;
};

export const AVATAR_STYLES: AvatarStyle[] = [
  { id: 0, label: "Leaf", bg: "#1CC29F", fg: "#FFFFFF", accent: "#0A7A62" },
  { id: 1, label: "Sun", bg: "#FF8A3D", fg: "#FFFFFF", accent: "#C45310" },
  { id: 2, label: "Wave", bg: "#3B82F6", fg: "#FFFFFF", accent: "#1D4ED8" },
  { id: 3, label: "Berry", bg: "#E11D48", fg: "#FFFFFF", accent: "#9F1239" },
  { id: 4, label: "Grape", bg: "#7C3AED", fg: "#FFFFFF", accent: "#5B21B6" },
  { id: 5, label: "Forest", bg: "#15803D", fg: "#FFFFFF", accent: "#14532D" },
  { id: 6, label: "Sand", bg: "#D97706", fg: "#FFFFFF", accent: "#92400E" },
  { id: 7, label: "Ocean", bg: "#0E7490", fg: "#FFFFFF", accent: "#155E75" },
  { id: 8, label: "Blush", bg: "#DB2777", fg: "#FFFFFF", accent: "#9D174D" },
  { id: 9, label: "Slate", bg: "#475569", fg: "#FFFFFF", accent: "#1E293B" },
];

export function hashName(name: string): number {
  let h = 0;
  const s = (name || "?").trim().toLowerCase();
  for (let i = 0; i < s.length; i++) {
    h = (h * 31 + s.charCodeAt(i)) >>> 0;
  }
  return h;
}

/** Stable preferred index from a name (0–9). */
export function preferredAvatarIndex(name: string): number {
  return hashName(name) % AVATAR_COUNT;
}

/**
 * Assign unique logos for up to 10 people in a group.
 * Each person keeps their preferred index when free; otherwise the next free slot.
 */
export function assignUniqueAvatars(names: string[]): Map<string, number> {
  const result = new Map<string, number>();
  const used = new Set<number>();
  const uniqueNames = [...new Set(names.map((n) => n || "?"))];

  // Prefer people with more "claimed" collisions first for fairness
  const ordered = [...uniqueNames].sort((a, b) => {
    const pa = preferredAvatarIndex(a);
    const pb = preferredAvatarIndex(b);
    if (pa !== pb) return pa - pb;
    return a.localeCompare(b);
  });

  for (const name of ordered) {
    let idx = preferredAvatarIndex(name);
    if (used.has(idx)) {
      for (let i = 0; i < AVATAR_COUNT; i++) {
        const tryIdx = (idx + i) % AVATAR_COUNT;
        if (!used.has(tryIdx)) {
          idx = tryIdx;
          break;
        }
      }
    }
    used.add(idx);
    result.set(name, idx);
  }
  return result;
}

export function getAvatarStyle(index: number): AvatarStyle {
  return AVATAR_STYLES[((index % AVATAR_COUNT) + AVATAR_COUNT) % AVATAR_COUNT];
}
