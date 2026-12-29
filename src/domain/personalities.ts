// =============================================================
// Amiibo personalities — the names the game shows on a Figure
// Player once training gives it one. Collected from players (the
// community training guide and its comments); the game may have a
// few more, so a profile can still hold any other name.
// =============================================================

/** Every known personality, in the order the profile picker lists them. */
export const PERSONALITIES = [
  "Balanced",
  // Driving
  "Cornering Pro",
  "Drifting Pro",
  "Brazen Tailgator",
  "Brake Pumper",
  "Frequent Flier",
  // Machines and collecting
  "Dedicated Biker",
  "Resourceful Rider",
  "Part Collector",
  "Parts Thief",
  "Copy Master",
  "Event Opportunist",
  // Fighting
  "Enemy Hunter",
  "Rival Seeker",
  "Quick Spinner",
  "Offensive Spinner",
  "Indiscriminate Attacker",
  "Machine Thief",
  "Close-Range Brawler",
  "Mid-Range Attacker",
  "Long-Ranged Sniper",
  "Item Master",
] as const;

/** The picker's groups (Balanced sits on its own above them). */
export const PERSONALITY_GROUPS: { label: string; names: readonly string[] }[] = [
  { label: "Driving", names: PERSONALITIES.slice(1, 6) },
  { label: "Machines and collecting", names: PERSONALITIES.slice(6, 12) },
  { label: "Fighting", names: PERSONALITIES.slice(12) },
];

export type KnownPersonality = (typeof PERSONALITIES)[number];

/** Letters and digits only, lower case: "Midrange attacker" and "Mid-Range Attacker" match. */
const squash = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

const BY_SQUASHED = new Map(PERSONALITIES.map(p => [squash(p), p]));

/**
 * The list's spelling of a personality typed by hand, or the text as typed
 * (trimmed) when it isn't on the list. Empty stays empty.
 */
export function canonicalPersonality(input: string | undefined | null): string {
  const t = (input ?? "").trim();
  if (!t) return "";
  return BY_SQUASHED.get(squash(t)) ?? t;
}

export function isKnownPersonality(name: string): boolean {
  return BY_SQUASHED.get(squash(name)) === name;
}
