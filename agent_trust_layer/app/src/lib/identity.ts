// Deterministic, purely-cosmetic "friendly identity" derived from a pubkey string.
// No on-chain meaning — just makes raw addresses easier for humans to recognize at a glance.

const ADJECTIVES = [
  "Swift",
  "Quiet",
  "Bold",
  "Steady",
  "Bright",
  "Calm",
  "Sharp",
  "Clever",
  "Nimble",
  "Loyal",
  "Keen",
  "Vivid",
  "Sturdy",
  "Gentle",
  "Rapid",
  "Frank",
];

const NOUNS = [
  "Falcon",
  "Otter",
  "Cedar",
  "Harbor",
  "Comet",
  "Maple",
  "Ranger",
  "Lantern",
  "Compass",
  "Ember",
  "Summit",
  "Beacon",
  "Willow",
  "Voyager",
  "Anchor",
  "Atlas",
];

const EMOJIS = [
  "🦅",
  "🦦",
  "🌲",
  "⚓️",
  "☄️",
  "🍁",
  "🧭",
  "🏮",
  "🪔",
  "🔥",
  "🏔️",
  "🛰️",
  "🌿",
  "🚀",
  "⚙️",
  "🗺️",
];

const COLORS = [
  "#14F195",
  "#9945FF",
  "#F5B14C",
  "#5CC8FF",
  "#FF8AC6",
  "#8DE0A0",
  "#C9A6FF",
  "#FFD27A",
];

function hashString(input: string): number {
  let h = 0;
  for (let i = 0; i < input.length; i++) {
    h = (h * 31 + input.charCodeAt(i)) >>> 0;
  }
  return h;
}

export interface Identity {
  name: string;
  emoji: string;
  color: string;
}

export function identityFor(pubkey: string): Identity {
  const h = hashString(pubkey);
  const adjective = ADJECTIVES[h % ADJECTIVES.length];
  const noun = NOUNS[Math.floor(h / ADJECTIVES.length) % NOUNS.length];
  const emoji = EMOJIS[h % EMOJIS.length];
  const color = COLORS[Math.floor(h / 7) % COLORS.length];
  return { name: `${adjective} ${noun}`, emoji, color };
}
