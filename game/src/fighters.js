// FIGHTING GODS — fighter roster data (plain data, no Phaser import).
// Frame data: startup / active / recovery in frames at 60 fps; damage in HP.
// Specials are triggered by the Special key (H / ;) with a direction held:
//   neutral = special 1, forward = special 2, down/back = special 3.
// Super fires from the same Special key when the meter is full (100).
// Balance caps from design.md: HP <= 1150, super damage <= 260, no zoner
// with projectile + teleport, no grappler with a fast projectile.

export const ARENA = { width: 960, height: 540, groundY: 470, left: 70, right: 890 };
export const ROUND_SECONDS = 60;
export const METER_MAX = 100;

function move(name, startup, active, recovery, dmg, range, kind, extra = {}) {
  return { name, startup, active, recovery, dmg, range, kind, hitstun: 14, blockstun: 10, ...extra };
}

export const FIGHTERS = [
  {
    id: 'wukong', name: 'WUKONG', title: 'the Stone Monkey King', myth: 'China',
    archetype: 'Rushdown (aerial)', hp: 1000, speed: 4.6, jump: -15.5,
    height: 108, width: 46, colors: { main: 0xd23c2a, second: 0xf2b234, accent: 0xffe9a8, skin: 0xe8b07a },
    silhouette: 'monkey', blurb: 'Chaotic, fast, laughing first — he hits before you finish thinking.',
    light: move('Quick Jab', 4, 2, 6, 30, 52, 'strike', { hitstun: 8, blockstun: 6 }),
    heavy: move('Spinning Kick', 8, 3, 10, 50, 78, 'strike'),
    specials: [
      move('Cloud Somersault', 10, 4, 12, 70, 92, 'somersault', { hitstun: 18, blockstun: 12 }),
      move('Staff Whirl', 12, 6, 16, 35, 86, 'multihit', { hits: 2, hitstun: 18, blockstun: 12 }),
      move('Monkey Clone Dash', 6, 8, 8, 0, 0, 'dash', { invuln: 6 }),
    ],
    super: move('Seventy-Two Transformations', 12, 10, 30, 220, 320, 'super', { hitstun: 30, blockstun: 20 }),
  },
  {
    id: 'raijin', name: 'RAIJIN', title: 'Drummer of the Storm', myth: 'Japan',
    archetype: 'Zoner', hp: 950, speed: 3.2, jump: -14,
    height: 138, width: 62, colors: { main: 0x6a3fb5, second: 0xf2f2f2, accent: 0xffd94a, skin: 0xd9a066 },
    silhouette: 'drums', blurb: 'His laugh is thunder; he does not chase you — he calls you with lightning.',
    light: move('Drum Punch', 7, 3, 9, 40, 58, 'strike', { hitstun: 8, blockstun: 6 }),
    heavy: move('Low Drum Kick', 10, 3, 12, 45, 76, 'strike'),
    specials: [
      move('Thunder Drum Bolt', 14, 2, 18, 60, 999, 'projectile', { speed: 9, hitstun: 18, blockstun: 12 }),
      move('Storm Call', 20, 2, 22, 80, 999, 'storm', { telegraph: 12, hitstun: 18, blockstun: 12 }),
      move('Drum Shockwave', 16, 4, 20, 50, 130, 'shockwave', { knockdown: true, hitstun: 18, blockstun: 12 }),
    ],
    super: move('Sky-Splitting Roar', 16, 18, 30, 240, 999, 'superStorm', { hitstun: 30, blockstun: 20 }),
  },
  {
    id: 'thor', name: 'THOR', title: 'Breaker of Mountains', myth: 'Norse',
    archetype: 'Grappler / Bruiser', hp: 1150, speed: 2.9, jump: -13.5,
    height: 152, width: 72, colors: { main: 0x8a8f96, second: 0x2b5aa6, accent: 0xd23c2a, skin: 0xe8b07a },
    silhouette: 'hammer', blurb: 'He does not talk much; once he is close, you are already too late.',
    light: move('Hammer Swing', 12, 3, 18, 70, 84, 'strike'),
    heavy: move('Headbutt', 9, 3, 14, 55, 56, 'strike'),
    specials: [
      move('Hammer Throw', 16, 2, 24, 80, 999, 'projectile', { speed: 8, returns: true, returnDmg: 40, hitstun: 18, blockstun: 12 }),
      move('Mountain Grab', 8, 2, 20, 140, 62, 'grab', { knockdown: true, hitstun: 22, blockstun: 0 }),
      move('Lightning Stomp', 14, 4, 18, 60, 110, 'shockwave', { hitstun: 18, blockstun: 12 }),
    ],
    super: move('Ragnarok Slam', 18, 8, 34, 260, 999, 'superSlam', { knockdown: true, hitstun: 30, blockstun: 20 }),
  },
  {
    id: 'athena', name: 'ATHENA', title: 'Spear of Wisdom', myth: 'Greece',
    archetype: 'Balanced', hp: 1000, speed: 3.8, jump: -14.5,
    height: 132, width: 52, colors: { main: 0xf2f2f2, second: 0x2b5aa6, accent: 0xf2b234, skin: 0xe8c49a },
    silhouette: 'spear', blurb: 'Every attack of yours she has already counted three moves ahead.',
    light: move('Spear Thrust', 7, 3, 9, 55, 96, 'strike', { hitstun: 8, blockstun: 6 }),
    heavy: move('Aegis Bash', 10, 3, 12, 45, 60, 'strike'),
    specials: [
      move('Spear Vault', 11, 4, 14, 75, 100, 'vault', { hitstun: 18, blockstun: 12 }),
      move('Aegis Counter', 4, 20, 24, 100, 70, 'counter', { hitstun: 18, blockstun: 12 }),
      move('Wisdom Javelin', 12, 2, 16, 65, 999, 'projectile', { speed: 7, hitstun: 18, blockstun: 12 }),
    ],
    super: move('Judgment of the Owl', 10, 8, 28, 230, 120, 'super', { hitstun: 30, blockstun: 20 }),
  },
  {
    id: 'anubis', name: 'ANUBIS', title: 'Weigher of Souls', myth: 'Egypt',
    archetype: 'Mix-up / Trickster', hp: 950, speed: 4.0, jump: -14.5,
    height: 140, width: 48, colors: { main: 0x1a1a22, second: 0xf2b234, accent: 0x7fd4c1, skin: 0x1a1a22 },
    silhouette: 'jackal', blurb: 'He does not hit you — he makes you pick the wrong road.',
    light: move('Quick Claw', 5, 2, 6, 35, 54, 'strike', { hitstun: 8, blockstun: 6 }),
    heavy: move('Staff Swing', 9, 3, 11, 50, 80, 'strike'),
    specials: [
      move('Soul Step', 5, 4, 9, 0, 0, 'teleport', {}),
      move('Jackal Feint', 9, 4, 12, 60, 84, 'feint', { hitstun: 18, blockstun: 12 }),
      move('Scales of the Dead', 14, 2, 18, 70, 120, 'trap', { slow: 120, hitstun: 18, blockstun: 12 }),
    ],
    super: move('Weighing of the Heart', 14, 6, 30, 250, 999, 'superTeleport', { hitstun: 30, blockstun: 20 }),
  },
  {
    id: 'gatotkaca', name: 'GATOTKACA', title: 'Iron Wings of Java', myth: 'Indonesia',
    archetype: 'Grappler / Tank', hp: 1150, speed: 3.1, jump: -17,
    height: 148, width: 68, colors: { main: 0xb01e24, second: 0x1a1a22, accent: 0xf2b234, skin: 0xc98a4b },
    silhouette: 'wings', blurb: 'His body is iron, his wings are storm; he falls from the sky and the ground loses.',
    light: move('Iron Punch', 8, 3, 11, 65, 60, 'strike'),
    heavy: move('Wing Kick', 10, 3, 12, 55, 82, 'strike'),
    specials: [
      move('Iron Body', 6, 30, 14, 0, 0, 'armor', {}),
      move('Garuda Dive', 12, 6, 18, 90, 110, 'dive', { knockdown: true, hitstun: 18, blockstun: 12 }),
      move('Sky Grab', 9, 3, 18, 130, 66, 'grab', { antiAir: true, knockdown: true, hitstun: 22, blockstun: 0 }),
    ],
    super: move('Descent of Iron Wings', 16, 10, 32, 250, 999, 'superSlam', { knockdown: true, hitstun: 30, blockstun: 20 }),
  },
  // NOTE (roster expansion, user 30 Nov 08:11 WIB): 4 more fighters land here
  // once design.md carries their frame data — Phoenician deity (designer pick),
  // Chammo Lam Lha, Kanaloa, Xaman Ek. The roster is data-driven: each entry is
  // one object below plus one silhouette branch in art.js; no engine change needed.
];

export function fighterById(id) {
  return FIGHTERS.find((f) => f.id === id) ?? FIGHTERS[0];
}

export function fighterIndex(id) {
  return Math.max(0, FIGHTERS.findIndex((f) => f.id === id));
}
