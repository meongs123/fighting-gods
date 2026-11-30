// FIGHTING GODS — fighter roster data (plain data, no Phaser import).
// Frame data: startup / active / recovery in frames at 60 fps; damage in HP.
// Specials are triggered by the Special key (H / ;) with a direction held:
//   neutral = special 1, forward = special 2, down/back = special 3.
// Super is a chord: Special + Heavy together at full meter (100). A full
// meter never locks the player out of specials — Special alone always fires
// a special. Super hits never refund the attacker's meter.
// Balance caps from design.md: HP <= 1150, super damage <= 260, no zoner
// with projectile + teleport, no grappler with a fast projectile.
// Full-screen slam supers (superSlam) use range 999 = full arena by design
// and only hit a grounded opponent. Aegis Counter (Athena) answers close
// melee strikes only and can never KO (HP floor 1, intended).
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
    super: move('Seventy-Two Transformations', 12, 10, 30, 220, 320, 'super', { hits: 5, hitstun: 30, blockstun: 20 }),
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
  {
    id: 'baal', name: 'BAAL', title: 'Storm-Bearer of the Mountain', myth: 'Phoenician (Ugarit/Tyre)',
    archetype: 'Stance-switcher (Storm / Mountain)', hp: 1050, speed: 3.6, jump: -14.5,
    height: 142, width: 60, colors: { main: 0xa86a1e, second: 0x5e2a84, accent: 0xffd94a, skin: 0xd9a066 },
    silhouette: 'baal', stance: 'storm', blurb: 'The storm bows to him; the mountain kneels too.',
    light: move('Club Swing', 10, 3, 14, 60, 72, 'strike'),
    heavy: move('Horn Headbutt', 8, 2, 12, 50, 56, 'strike'),
    specials: [
      move('Thunder Club', 14, 3, 18, 75, 88, 'strike', { hitstun: 18, blockstun: 12 }),
      move('Bull Charge', 16, 6, 20, 80, 120, 'charge', { knockdown: true, hitstun: 18, blockstun: 12 }),
      move('Mountain/Storm Shift', 4, 2, 4, 0, 0, 'stance', {}),
    ],
    super: move('Wrath of Hadad', 14, 10, 30, 240, 999, 'superStorm', { hitstun: 30, blockstun: 20 }),
  },
  {
    id: 'chammo', name: 'CHAMMO LAM LHA', title: "the Wayfarer's Wind", myth: 'Tibetan',
    archetype: 'Hit-and-run (wind dancer)', hp: 900, speed: 4.4, jump: -15,
    height: 128, width: 44, colors: { main: 0x2fb5a8, second: 0xf2f2f2, accent: 0xff8fb3, skin: 0xe8c49a },
    silhouette: 'chammo', blurb: 'You cannot hit the wind — and the wind always knows the way home.',
    light: move('Ribbon Slash', 6, 2, 8, 35, 88, 'strike', { hitstun: 8, blockstun: 6 }),
    heavy: move('Wind Kick', 8, 3, 10, 40, 62, 'strike'),
    specials: [
      move('Ribbon Gale', 12, 2, 16, 55, 999, 'projectile', { speed: 5, hitstun: 18, blockstun: 12 }),
      move("Wayfarer's Dash", 5, 8, 8, 0, 0, 'dash', { invuln: 8, passThrough: true }),
      move('Sky Ribbon Lift', 11, 4, 16, 75, 84, 'lift', { launch: true, hitstun: 18, blockstun: 12 }),
    ],
    super: move('Thousand-Mile Wind', 10, 12, 28, 230, 999, 'super', { hits: 5, hitstun: 30, blockstun: 20 }),
  },
  {
    id: 'kanaloa', name: 'KANALOA', title: 'Keeper of the Deep', myth: 'Hawaiian (ancient)',
    archetype: 'Defensive / turtle', hp: 1150, speed: 2.9, jump: -13,
    height: 126, width: 84, colors: { main: 0x0e4d6b, second: 0x1f7a6d, accent: 0x9fe8d8, skin: 0x0e4d6b },
    silhouette: 'kanaloa', blurb: 'The sea does not chase. The sea waits — then it swallows.',
    light: move('Shell Smash', 12, 3, 18, 65, 64, 'strike'),
    heavy: move('Tentacle Whip', 10, 3, 14, 55, 92, 'strike'),
    specials: [
      move('Tidal Pull', 18, 2, 22, 40, 999, 'pull', { pull: 90, hitstun: 18, blockstun: 12 }),
      move('Abyssal Slam', 16, 4, 20, 85, 96, 'strike', { knockdown: true, hitstun: 18, blockstun: 12 }),
      move('Deep Current', 14, 4, 18, 60, 130, 'shockwave', { knockdown: true, hitstun: 18, blockstun: 12 }),
    ],
    super: move('Wrath of the Deep', 16, 10, 32, 250, 999, 'superSlam', { knockdown: true, hitstun: 30, blockstun: 20 }),
  },
  {
    id: 'xaman', name: 'XAMAN EK', title: 'Merchant of the Night Sky', myth: 'Maya (ancient)',
    archetype: 'Summoner (star-caller)', hp: 950, speed: 3.4, jump: -14,
    height: 112, width: 56, colors: { main: 0x2a2356, second: 0x3fae8a, accent: 0xffd94a, skin: 0xc98a4b },
    silhouette: 'xaman', blurb: 'Every star in the sky is his merchandise — and all of it is paid in full.',
    light: move('Star Staff Swing', 9, 3, 12, 50, 76, 'strike'),
    heavy: move('Pack Slam', 10, 3, 14, 55, 58, 'strike'),
    specials: [
      move('Star Call', 16, 2, 4, 0, 0, 'summon', { maxStars: 2, starDmg: 30 }),
      move('Guiding Star Shot', 14, 2, 18, 60, 999, 'projectile', { speed: 6, hitstun: 18, blockstun: 12 }),
      move('Pack Mule Slam', 13, 4, 18, 70, 72, 'strike', { knockdown: true, hitstun: 18, blockstun: 12 }),
    ],
    super: move('Merchant of the Night Sky', 14, 18, 30, 240, 999, 'superStorm', { telegraph: 14, wide: true, hitstun: 30, blockstun: 20 }),
  },
  {
    id: 'poseidon', name: 'POSEIDON', title: 'Shaker of the Earth', myth: 'Greece',
    archetype: 'Bruiser (trident)', hp: 1150, speed: 3.0, jump: -13.5,
    height: 146, width: 66, colors: { main: 0x0f6b7a, second: 0x1f3a5e, accent: 0xffd94a, skin: 0xd9a066 },
    silhouette: 'poseidon', blurb: 'The sea itself answers when he lifts his trident.',
    light: move('Trident Swing', 12, 3, 18, 70, 84, 'strike'),
    heavy: move('Coral Headbutt', 9, 3, 14, 55, 56, 'strike'),
    specials: [
      move('Trident Sweep', 13, 4, 18, 80, 110, 'strike', { hitstun: 18, blockstun: 12 }),
      move('Earthquake Stomp', 15, 4, 20, 70, 130, 'shockwave', { hitstun: 18, blockstun: 12 }),
      move('Sea Horse Charge', 16, 6, 20, 85, 120, 'charge', { knockdown: true, hitstun: 18, blockstun: 12 }),
    ],
    super: move('Wrath of the Sea', 16, 10, 32, 260, 999, 'superSlam', { knockdown: true, hitstun: 30, blockstun: 20 }),
  },
  {
    id: 'mamiwata', name: 'MAMI WATA', title: 'the Mirror Queen', myth: 'West Africa',
    archetype: 'Mix-up / Trickster', hp: 950, speed: 3.9, jump: -14.5,
    height: 130, width: 48, colors: { main: 0xc22430, second: 0xf2f2f2, accent: 0x7fd4ff, skin: 0x8a5a3a },
    silhouette: 'mamiwata', blurb: 'The mirror shows you winning — until the serpent decides otherwise.',
    light: move('Serpent Claw', 5, 2, 6, 35, 54, 'strike', { hitstun: 8, blockstun: 6 }),
    heavy: move('Mirror Swing', 9, 3, 11, 50, 80, 'strike'),
    specials: [
      move('Mirror Step', 5, 4, 9, 0, 0, 'teleport', {}),
      move('Serpent Strike', 12, 3, 14, 65, 100, 'strike', { hitstun: 18, blockstun: 12 }),
      move('Charming Feint', 9, 4, 12, 60, 84, 'feint', { hitstun: 18, blockstun: 12 }),
    ],
    super: move('Embrace of the Serpent Queen', 14, 6, 30, 250, 999, 'superTeleport', { hitstun: 30, blockstun: 20 }),
  },
];

// LOCKED / COMING-SOON slots (design.md §2B): the other 15 water deities.
// They have no moveset, no art branch and no balance today — they appear on
// the select screen as grey silhouettes so no requested name disappears.
export const LOCKED_FIGHTERS = [
  { id: 'anuket', name: 'ANUKET', title: 'Lady of the Cataract', myth: 'Egypt', archetype: 'Rushdown' },
  { id: 'chalchiuhtlicue', name: 'CHALCHIUHTLICUE', title: 'Jade Skirt', myth: 'Aztec', archetype: 'Grappler' },
  { id: 'enki', name: 'ENKI', title: 'Lord of the Sweet Waters', myth: 'Sumerian', archetype: 'Zoner' },
  { id: 'gangga', name: 'GANGGA', title: 'Purifying Flow', myth: 'Hindu', archetype: 'Hit-and-run' },
  { id: 'mazu', name: 'MAZU', title: 'Guardian of Sailors', myth: 'China', archetype: 'Balanced' },
  { id: 'neptunus', name: 'NEPTUNUS', title: 'Roman Tide Wall', myth: 'Roman', archetype: 'Turtle' },
  { id: 'njord', name: 'NJORD', title: 'Lord of Wind and Tide', myth: 'Norse', archetype: 'Stance' },
  { id: 'oceanus', name: 'OCEANUS', title: 'Encircling Ocean', myth: 'Titan', archetype: 'Turtle' },
  { id: 'ran', name: 'RAN', title: 'Queen of the Drowned', myth: 'Norse', archetype: 'Rushdown' },
  { id: 'suijin', name: 'SUIJIN', title: 'Lord of Rain and Koi', myth: 'Japan', archetype: 'Zoner' },
  { id: 'tefnut', name: 'TEFNUT', title: 'Lady of Moisture', myth: 'Egypt', archetype: 'Trapper' },
  { id: 'tiamat', name: 'TIAMAT', title: 'Mother of Chaos', myth: 'Mesopotamian', archetype: 'Grappler' },
  { id: 'tlaloc', name: 'TLALOC', title: 'Rain God', myth: 'Aztec', archetype: 'Bruiser' },
  { id: 'varuna', name: 'VARUNA', title: 'Judge of the Waters', myth: 'Hindu', archetype: 'Balanced' },
  { id: 'yemoja', name: 'YEMOJA', title: 'Mother of Waves', myth: 'Yoruba', archetype: 'Summoner' },
];

export function fighterById(id) {
  return FIGHTERS.find((f) => f.id === id) ?? FIGHTERS[0];
}

export function fighterIndex(id) {
  return Math.max(0, FIGHTERS.findIndex((f) => f.id === id));
}
