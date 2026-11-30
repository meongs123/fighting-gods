// FIGHTING GODS — all art is procedural: every fighter, the stage, the crowd
// and every effect is drawn from code (Phaser Graphics shapes + per-fighter
// palettes). No image files, no copied sprites. Origin: the fighter's feet,
// facing right; the scene mirrors the container by facing.
//
// KOF-MAX sprite pass (branch kof-sprites): layered poses driven by gameplay
// state (idle / walk / jump / attack phase / hitstun / block / down / ko),
// per-fighter shading + dark outlines + face + enlarged signature weapons,
// internal ~1.18x visual scale (hitboxes untouched — they live in rules/).
// Style reference only: dense arcade shading, dramatic poses, readable
// silhouettes. 100% original shapes; nothing copied from any commercial game.
import { ARENA } from './fighters.js';

function css(hex) { return `#${hex.toString(16).padStart(6, '0')}`; }

// Multiply each channel by f (f < 1 darkens, f > 1 lightens), clamped.
function shade(hex, f) {
  const r = Math.min(255, Math.max(0, Math.round(((hex >> 16) & 0xff) * f)));
  const g = Math.min(255, Math.max(0, Math.round(((hex >> 8) & 0xff) * f)));
  const b = Math.min(255, Math.max(0, Math.round((hex & 0xff) * f)));
  return (r << 16) | (g << 8) | b;
}

const OUTLINE = 0x14101c; // near-black contour used on every body part

// PIXEL-SPRITE pass (branch kof-pixel-sprites): River City Ransom / Double
// Dragon style — chibi brawlers ~3 heads tall, thick 2px black outline on
// every limb, weapon and clothing mass, hard-edged cel shading (base +
// shadow + highlight). Outline is drawn as a slightly fatter dark pass
// underneath each stroke/fill so the silhouette reads against the arena.
function limb(g, x1, y1, x2, y2, w, color) {
  g.lineStyle(w + 4, OUTLINE, 1); // 2px black outline each side
  g.lineBetween(x1, y1, x2, y2);
  g.lineStyle(w, color, 1);
  g.lineBetween(x1, y1, x2, y2);
}

// Two-segment arm: shoulder -> elbow -> hand. bend pushes the elbow out.
function armSeg(g, sx, sy, ex, ey, hx, hy, w, color) {
  limb(g, sx, sy, ex, ey, w, color);
  limb(g, ex, ey, hx, hy, w * 0.85, color);
  // Hard cel highlight along the top of the forearm.
  g.lineStyle(Math.max(2, w * 0.3), shade(color, 1.45), 0.9);
  g.lineBetween(ex, ey - w * 0.32, hx, hy - w * 0.3);
  g.fillStyle(OUTLINE, 1); // outlined fist / palm
  g.fillCircle(hx, hy, w * 0.55 + 2);
  g.fillStyle(color, 1);
  g.fillCircle(hx, hy, w * 0.55);
}

// Two-segment leg: hip -> knee -> foot, then a boot.
function legSeg(g, hx, hy, kx, ky, fx, fy, w, color, boot) {
  limb(g, hx, hy, kx, ky, w, color);
  limb(g, kx, ky, fx, fy, w * 0.85, color);
  g.fillStyle(OUTLINE, 1); // outlined boot
  g.fillEllipse(fx + 2, fy - 2, w * 1.5 + 4, w * 0.8 + 4);
  g.fillStyle(boot, 1);
  g.fillEllipse(fx + 2, fy - 2, w * 1.5, w * 0.8);
  g.fillStyle(shade(boot, 1.6), 0.9); // boot shine
  g.fillEllipse(fx + 1, fy - 4, w * 0.7, w * 0.28);
}

// ---- stage: Temple of the Pantheon, three parallax layers + floor ----
export function drawStage(g) {
  const W = ARENA.width, H = ARENA.height, GY = ARENA.groundY;
  // Sky: dusk bands.
  const bands = [0x2b1e4e, 0x4a2a5e, 0x7a3a56, 0xb05a4a, 0xe08a4a];
  for (let i = 0; i < bands.length; i += 1) {
    g.fillStyle(bands[i], 1);
    g.fillRect(0, i * 52, W, 54);
  }
  // Sun / moon.
  g.fillStyle(0xffe9a8, 1); g.fillCircle(770, 92, 34);
  g.fillStyle(0xf2b234, 1); g.fillCircle(770, 92, 26);
  // Clouds.
  g.fillStyle(0xffffff, 0.14);
  for (const [x, y, r] of [[140, 70, 42], [330, 110, 56], [560, 60, 38], [880, 150, 48]]) {
    g.fillEllipse(x, y, r * 2.2, r * 0.7);
  }
  // Far temple silhouette: Greek pillars + torii + candi roofs.
  g.fillStyle(0x1c1430, 1);
  g.fillRect(0, 250, W, 120);
  for (let x = 60; x < W; x += 110) {
    g.fillRect(x, 210, 26, 160);
    g.fillRect(x - 8, 200, 42, 12);
    g.fillRect(x - 8, 358, 42, 12);
  }
  // Torii gate, centre-left.
  g.fillStyle(0x3a1f3a, 1);
  g.fillRect(392, 190, 14, 180); g.fillRect(554, 190, 14, 180);
  g.fillRect(372, 178, 224, 16); g.fillRect(388, 204, 192, 10);
  // Hanging banners between the pillars, so the mid-band is not empty wall.
  const bannerCols = [0x8a2a1e, 0x2b5aa6, 0xa86a1e, 0x3fae8a];
  for (let b = 0; b < 4; b += 1) {
    const bx = 115 + b * 220;
    g.fillStyle(bannerCols[b % bannerCols.length], 1);
    g.fillRect(bx, 216, 54, 96);
    g.fillStyle(0xffe9a8, 1);
    g.fillCircle(bx + 27, 252, 11);
    g.fillStyle(0x1c1430, 1);
    g.fillTriangle(bx, 312, bx + 54, 312, bx + 27, 292);
  }
  // Warm glow strip just above the floor, grounding the fighters.
  g.fillStyle(0xff8c1a, 0.1);
  g.fillRect(0, GY - 34, W, 34);
  g.fillStyle(0xffe9a8, 0.12);
  g.fillRect(0, GY - 6, W, 6);
  // Candi roof, right.
  g.fillTriangle(820, 250, 880, 180, 940, 250);
  g.fillRect(830, 250, 100, 120);
  // Floor: stone with perspective lines.
  g.fillStyle(0x4a3a2c, 1); g.fillRect(0, GY, W, H - GY);
  g.fillStyle(0x5d4a38, 1); g.fillRect(0, GY, W, 10);
  g.lineStyle(2, 0x3a2c20, 1);
  for (let i = -4; i <= 4; i += 1) {
    g.lineBetween(480 + i * 40, GY + 8, 480 + i * 160, H);
  }
  g.lineBetween(0, GY + 34, W, GY + 34);
  g.lineBetween(0, GY + 56, W, GY + 56);
  // Torches at both edges.
  for (const x of [36, W - 36]) {
    g.fillStyle(0x6b4a22, 1); g.fillRect(x - 4, GY - 58, 8, 58);
    g.fillStyle(0xff8c1a, 1); g.fillTriangle(x - 9, GY - 56, x + 9, GY - 56, x, GY - 86);
    g.fillStyle(0xffe9a8, 1); g.fillTriangle(x - 4, GY - 58, x + 4, GY - 58, x, GY - 76);
  }
}

// Crowd silhouettes behind the floor; excitement (0..1) makes them jump.
export function drawCrowd(g, excitement, time) {
  const GY = ARENA.groundY;
  const cols = [0xd23c2a, 0x2b5aa6, 0xf2b234, 0x7fd4c1, 0xb05a8a, 0x6a3fb5, 0x3fae8a];
  for (let i = 0; i < 15; i += 1) {
    const x = 60 + i * 60 + ((i % 3) - 1) * 8;
    const jump = excitement > 0.15 ? Math.abs(Math.sin(time * 0.09 + i * 1.7)) * 22 * excitement : 0;
    const y = GY - 6 - jump;
    const c = cols[i % cols.length];
    g.fillStyle(c, 0.85);
    g.fillCircle(x, y - 26, 7); // head
    g.fillRoundedRect(x - 9, y - 20, 18, 22, 4); // body
    if (excitement > 0.4) { // arms up
      g.lineStyle(3, c, 0.9);
      g.lineBetween(x - 8, y - 16, x - 16, y - 34);
      g.lineBetween(x + 8, y - 16, x + 16, y - 34);
    }
  }
}

// Back-layer silhouette extras: drawn BEFORE the body so the torso overlaps
// their roots. Each fighter gets one big, far-readable shape.
// Units: u = half body-width (x), h fractions (y), R = s*10 (radii).
function silhouetteExtras(g, def, s, h, pose) {
  const main = def.colors.main, second = def.colors.second, accent = def.colors.accent;
  const u = (def.width * 1.18) / 2;
  const R = s * 10;
  switch (def.silhouette) {
    case 'monkey': { // curved tail + long staff slung on the back
      g.lineStyle(5, 0x8a5a2a, 1);
      g.lineBetween(-u * 0.3, -h * 0.4, -u * 0.95, -h * 0.58);
      g.lineBetween(-u * 0.95, -h * 0.58, -u * 0.8, -h * 0.84);
      g.fillStyle(0x8a5a2a, 1);
      g.fillCircle(-u * 0.78, -h * 0.86, R * 0.3);
      g.lineStyle(4, 0x6b4a22, 1);
      g.lineBetween(-u * 0.65, -h * 0.28, -u * 0.28, -h * 0.98);
      g.fillStyle(accent, 1);
      g.fillCircle(-u * 0.28, -h * 0.98, R * 0.35);
      break;
    }
    case 'drums': { // thunder drums on the back, rims + drumsticks
      g.fillStyle(0x8a2a1e, 1);
      g.fillCircle(-u * 0.85, -h * 0.6, R * 0.48);
      g.fillCircle(-u * 0.78, -h * 0.36, R * 0.38);
      g.fillStyle(0xf2f2f2, 1);
      g.fillCircle(-u * 0.85, -h * 0.6, R * 0.32);
      g.fillCircle(-u * 0.78, -h * 0.36, R * 0.24);
      g.lineStyle(2, 0x5e1a12, 1);
      g.strokeCircle(-u * 0.85, -h * 0.6, R * 0.48);
      g.strokeCircle(-u * 0.78, -h * 0.36, R * 0.38);
      g.lineStyle(3, 0xf2b234, 1); // drumsticks poking up
      g.lineBetween(-u * 0.9, -h * 0.8, -u * 1.1, -h * 1.02);
      g.lineBetween(-u * 0.68, -h * 0.78, -u * 0.45, -h * 1.0);
      g.fillStyle(accent, 1);
      g.fillCircle(-u * 1.1, -h * 1.02, R * 0.3);
      g.fillCircle(-u * 0.45, -h * 1.0, R * 0.3);
      g.fillStyle(accent, 1); // small horns
      g.fillTriangle(-u * 0.15, -h * 0.94, -u * 0.03, -h * 1.08, u * 0.12, -h * 0.94);
      g.fillTriangle(u * 0.18, -h * 0.94, u * 0.3, -h * 1.06, u * 0.42, -h * 0.92);
      break;
    }
    case 'wings': { // garuda wings spread behind, layered feathers
      g.fillStyle(accent, 1);
      g.fillTriangle(-u * 0.3, -h * 0.74, -u * 1.7, -h * 1.0, -u * 0.5, -h * 0.4);
      g.fillStyle(main, 1);
      g.fillTriangle(-u * 0.3, -h * 0.68, -u * 1.45, -h * 0.82, -u * 0.45, -h * 0.36);
      g.fillStyle(second, 1);
      g.fillTriangle(-u * 0.28, -h * 0.62, -u * 1.15, -h * 0.62, -u * 0.42, -h * 0.32);
      g.lineStyle(2, OUTLINE, 0.95); // thick black wing outline
      g.strokeTriangle(-u * 0.3, -h * 0.74, -u * 1.7, -h * 1.0, -u * 0.5, -h * 0.4);
      g.strokeTriangle(-u * 0.3, -h * 0.68, -u * 1.45, -h * 0.82, -u * 0.45, -h * 0.36);
      g.lineStyle(2, OUTLINE, 0.7); // feather separations
      g.lineBetween(-u * 0.85, -h * 0.82, -u * 0.6, -h * 0.5);
      g.lineBetween(-u * 1.1, -h * 0.78, -u * 0.75, -h * 0.44);
      break;
    }
    case 'jackal': { // long jackal ears
      g.fillStyle(0x1a1a22, 1);
      g.fillTriangle(-u * 0.12, -h * 0.92, -u * 0.28, -h * 1.16, u * 0.03, -h * 0.94);
      g.fillTriangle(u * 0.15, -h * 0.92, u * 0.34, -h * 1.14, u * 0.42, -h * 0.9);
      g.fillStyle(accent, 1);
      g.fillTriangle(-u * 0.15, -h * 0.96, -u * 0.22, -h * 1.08, -u * 0.03, -h * 0.96);
      break;
    }
    case 'baal': { // bull-horn crown + lightning club slung on the back
      g.fillStyle(0xf2f2f2, 1);
      g.fillTriangle(-u * 0.22, -h * 0.9, -u * 0.55, -h * 1.1, -u * 0.06, -h * 0.86);
      g.fillTriangle(u * 0.22, -h * 0.9, u * 0.55, -h * 1.1, u * 0.06, -h * 0.86);
      g.fillStyle(accent, 1);
      g.fillCircle(0, -h * 0.98, R * 0.16);
      g.lineStyle(4, 0x6b4a22, 1);
      g.lineBetween(-u * 0.68, -h * 0.3, -u * 0.3, -h * 0.92);
      g.fillStyle(0xf2b234, 1);
      g.fillCircle(-u * 0.3, -h * 0.92, R * 0.4);
      break;
    }
    case 'chammo': { // wide-brim hat + long prayer ribbons trailing
      g.fillStyle(second, 1);
      g.fillEllipse(0, -h * 0.9, u * 1.25, R * 0.35);
      g.fillStyle(main, 1);
      g.fillEllipse(0, -h * 0.94, u * 0.58, R * 0.45);
      g.lineStyle(3, accent, 1);
      const wave = Math.sin(pose.time * 0.12) * 6;
      g.lineBetween(-u * 0.3, -h * 0.5, -u * 1.15, -h * 0.34 + wave);
      g.lineBetween(-u * 0.3, -h * 0.42, -u * 1.05, -h * 0.24 - wave);
      g.fillStyle(accent, 1);
      g.fillCircle(-u * 1.15, -h * 0.34 + wave, R * 0.25);
      break;
    }
    case 'kanaloa': { // octopus-beard tentacles + big shoulder shell
      g.lineStyle(4, 0x1f7a6d, 1);
      for (let k = 0; k < 3; k += 1) {
        const wob = Math.sin(pose.time * 0.08 + k) * 5;
        g.lineBetween(u * (0.08 + k * 0.14), -h * 0.82, u * (0.16 + k * 0.14) + wob, -h * 0.58);
      }
      g.fillStyle(0xf2e8d5, 1);
      g.fillEllipse(-u * 0.55, -h * 0.68, u * 0.75, R * 0.9);
      g.lineStyle(2, 0xb07830, 1);
      g.strokeEllipse(-u * 0.55, -h * 0.68, u * 0.75, R * 0.9);
      g.lineBetween(-u * 0.78, -h * 0.68, -u * 0.32, -h * 0.68);
      break;
    }
    case 'xaman': { // merchant pack + star staff tip
      g.fillStyle(0x6b4a22, 1);
      g.fillRoundedRect(-u * 1.0, -h * 0.72, u * 0.55, R * 1.35, 6);
      g.fillStyle(second, 1);
      g.fillRect(-u * 1.0, -h * 0.52, u * 0.55, R * 0.16);
      g.fillStyle(accent, 1);
      g.fillCircle(-u * 0.72, -h * 0.74, R * 0.22);
      break;
    }
    case 'poseidon': { // flowing sea robe + trident glint on the back
      g.fillStyle(0x1f3a5e, 1);
      g.fillTriangle(-u * 0.45, -h * 0.4, -u * 0.9, -h * 0.08, -u * 0.3, -h * 0.06);
      g.lineStyle(3, accent, 1);
      g.lineBetween(-u * 0.65, -h * 0.3, -u * 0.45, -h * 0.94);
      g.fillStyle(accent, 1);
      g.fillTriangle(-u * 0.45, -h * 0.94, -u * 0.3, -h * 1.06, -u * 0.2, -h * 0.92);
      break;
    }
    case 'mamiwata': { // serpent coiled at the waist
      g.lineStyle(5, 0x2f7a4a, 1);
      g.lineBetween(-u * 0.45, -h * 0.44, -u * 0.8, -h * 0.3);
      g.lineBetween(-u * 0.8, -h * 0.3, -u * 0.45, -h * 0.16);
      g.fillStyle(0xffd94a, 1);
      g.fillCircle(-u * 0.8, -h * 0.3, R * 0.18);
      g.fillStyle(0xffffff, 1);
      g.fillCircle(-u * 0.8, -h * 0.3, R * 0.07);
      break;
    }
    default: break;
  }
}


// Face: one eye (front, looking toward the opponent), brow, mouth.
// Scaled for the chibi head (headR ~ s*19): big arcade eyes.
// ko=true draws X eyes; closed=true draws shut eyes (downed / KO).
function drawFace(g, cx, cy, s, skin, ko, closed, lean) {
  const ex = cx + s * 6 + lean * 0.3;
  const ey = cy - s * 2;
  if (ko) {
    g.lineStyle(2, OUTLINE, 1);
    g.lineBetween(ex - 4, ey - 4, ex + 4, ey + 4);
    g.lineBetween(ex + 4, ey - 4, ex - 4, ey + 4);
  } else if (closed) {
    g.lineStyle(2, OUTLINE, 1);
    g.lineBetween(ex - 5, ey, ex + 5, ey);
  } else {
    g.fillStyle(0xffffff, 1);
    g.fillEllipse(ex, ey, s * 9.5, s * 6);
    g.fillStyle(OUTLINE, 1);
    g.fillCircle(ex + s * 2.4, ey, s * 2.6);
    g.fillStyle(0xffffff, 1);
    g.fillCircle(ex + s * 3.4, ey - s * 1, s * 1);
    g.lineStyle(2, OUTLINE, 1); // determined brow
    g.lineBetween(ex - s * 4.5, ey - s * 6, ex + s * 5, ey - s * 4.2);
  }
  if (!ko) { // mouth: small grim line (open when KO'd)
    g.lineStyle(2, OUTLINE, 1);
    g.lineBetween(cx + s * 3, cy + s * 7, cx + s * 9.5, cy + s * 7);
  }
  void skin;
}

export function drawFighter(g, f, time) {
  const def = f.def;
  const K = 1.18; // internal visual scale only; hitbox data untouched
  const h = def.height * K;
  const w = def.width * K;
  const s = h / 132;
  const main = def.colors.main;
  const second = def.colors.second;
  const accent = def.colors.accent;
  const skin = def.colors.skin;
  const mainD = shade(main, 0.55);
  const mainL = shade(main, 1.4);
  const skinD = shade(skin, 0.68);
  const skinL = shade(skin, 1.25);
  const secondD = shade(second, 0.6);
  // KOREKSI user 30 Nov 10:30 WIB (membatalkan gimmick mini-vs-normal):
  // semua fighter proporsi NORMAL yang konsisten; perbedaan tinggi yang
  // sudah ada di fighters.js (108 Wukong .. 152 Thor) dibiarkan apa adanya
  // lewat h/w data saja — TANPA dilebih-lebihkan. Faktor di bawah ini
  // sengaja netral (=1) supaya tidak ada yang terbaca "mini" atau "raksasa".
  const shoulderF = 1;
  const limbW = 1;
  const headF = 1;

  const flash = (f.state === 'hitstun' && f.stateT < 5) || f.flash > 0;
  const body = flash ? 0xffffff : main;
  const skinC = flash ? 0xffffff : skin;
  const secondC = flash ? 0xffffff : second;
  const accentC = flash ? 0xffffff : accent;

  // ---- pose: one owner per property, driven by gameplay state ----
  const st = f.state;
  const idle = st === 'idle';
  const breathe = idle ? Math.sin(time * 0.08 + f.x * 0.01) : 0;
  const sway = idle ? Math.sin(time * 0.05 + f.x * 0.013) * 2 : 0;
  const bob = idle ? breathe * 2.5 : 0;
  let crouch = 1;
  let lean = 0;          // px shift of the upper body (forward +)
  let armReach = 0.35;   // 0 = guard, 1 = full extension
  let armLift = 0;       // px, negative = raised
  let armBack = 0;       // back-arm pull-back px
  let legF = 0; let legB = 0;   // foot x offsets (front / back leg)
  let liftF = 0; let liftB = 0; // foot raise px (positive = off the floor)
  let chest = 1 + (idle ? breathe * 0.03 : 0); // breathing chest expansion
  let spin = false;      // multihit spin blur
  let ghost = false;     // dash / teleport afterimage
  let castGlow = false;  // projectile / storm hand glow

  // Chibi guard stance (idle): knees bent, fists up at chin/chest, body
  // slightly sideways — the RCR brawler ready pose, not a flat stand.
  if (idle) {
    crouch = 0.94; lean = 4;
    armReach = 0.28; armLift = -s * 14;
    legF = s * 12; legB = -s * 12;
  }
  if (st === 'walk') {
    const ph = f.walkPhase;
    legF = Math.sin(ph) * s * 9;
    legB = -Math.sin(ph) * s * 9;
    liftF = Math.max(0, Math.cos(ph)) * s * 5;
    liftB = Math.max(0, -Math.cos(ph)) * s * 5;
    armReach = 0.3;
    armBack = Math.sin(ph) * s * 6;
    lean = 3;
  } else if (!f.onGround) { // jump / airborne attack: tucked legs, one knee up
    legF = s * 10; liftF = s * 16;
    legB = -s * 8; liftB = s * 8;
    lean = Math.max(-6, Math.min(6, -f.vy * 0.4));
    armReach = 0.45; armLift = -s * 8;
  }
  if (st === 'hitstun') {
    lean = -10; crouch = 0.94;
    armReach = 0.15; armLift = -s * 22; // arms flail up
    legF = -s * 4; legB = s * 6;
  } else if (st === 'blockstun') {
    lean = -5; crouch = 0.88; armReach = 0.2;
  } else if (st === 'block' || f.blocking) {
    crouch = 0.84; lean = -2; armReach = 0.15;
    legF = s * 10; legB = -s * 10;
  }
  if (f.countering) { crouch = 0.9; armReach = 0.2; armLift = -s * 6; }
  if (f.armor > 0) { crouch = 0.92; legF = s * 12; legB = -s * 12; }
  // LAUNCHED (knockdown / Sky Ribbon Lift launch: true): the victim is
  // airborne in hitstun/down — body thrown BACKWARD, limbs splayed, not
  // standing upright. Overrides the tucked jump pose and the hitstun lean.
  let launched = false;
  if (!f.onGround && (st === 'hitstun' || st === 'down')) {
    launched = true;
    lean = -18; crouch = 1;
    armLift = -s * 32; armReach = 0.2;
    legF = s * 20; legB = -s * 20; liftF = s * 16; liftB = s * 12;
  }
  void launched;

  // Attack phase: windup -> active -> recovery, pose per move kind.
  let atkKind = null; let atkPhase = null;
  if (f.attack) {
    const m = f.attack;
    atkKind = m.kind;
    const total = m.startup + m.active + m.recovery;
    void total;
    if (f.attackT < m.startup) {
      atkPhase = 'windup';
      const p = f.attackT / Math.max(1, m.startup);
      armReach = 0.15 + p * 0.2;
    } else if (f.attackT < m.startup + m.active) {
      atkPhase = 'active';
      armReach = 1;
    } else {
      atkPhase = 'recovery';
      const p = (f.attackT - m.startup - m.active) / Math.max(1, m.recovery);
      armReach = Math.max(0.3, 1 - p * 0.7);
    }
    switch (atkKind) {
      case 'strike': // SNAPPY: deep compressed windup, hard lunge on active
        lean = atkPhase === 'windup' ? -10 : atkPhase === 'active' ? 13 : 3;
        crouch = atkPhase === 'windup' ? 0.9 : 1;
        legF = atkPhase === 'active' ? s * 16 : s * 6;
        legB = -s * 10;
        break;
      case 'multihit':
        spin = true; lean = 4;
        legF = s * 14; legB = -s * 14;
        armLift = -s * 6;
        break;
      case 'somersault':
        lean = 12; crouch = 0.96;
        legF = s * 8; liftF = s * 20; legB = -s * 6; liftB = s * 14;
        armLift = -s * 26;
        break;
      case 'vault':
        lean = 10; legF = s * 16; liftF = s * 10; legB = -s * 10; liftB = s * 6;
        armLift = -s * 30;
        break;
      case 'dive':
        lean = 15; legF = s * 6; liftF = s * 18; legB = -s * 14; liftB = s * 12;
        armLift = s * 6;
        break;
      case 'lift':
        lean = -5; armLift = -s * 34; armReach = 0.9;
        legF = s * 8; legB = -s * 8;
        break;
      case 'grab':
        lean = 13; armReach = 1.05; legF = s * 16; legB = -s * 12;
        break;
      case 'charge':
        lean = 15; crouch = 0.94;
        legF = Math.sin(f.attackT * 0.9) * s * 12;
        legB = -Math.sin(f.attackT * 0.9) * s * 12;
        liftF = Math.max(0, Math.cos(f.attackT * 0.9)) * s * 6;
        liftB = Math.max(0, -Math.cos(f.attackT * 0.9)) * s * 6;
        armReach = 0.5;
        break;
      case 'projectile': case 'shockwave':
        lean = atkPhase === 'active' ? 8 : -3;
        armLift = atkPhase === 'windup' ? -s * 24 : -s * 4;
        castGlow = atkPhase !== 'recovery';
        legF = s * 12; legB = -s * 10;
        break;
      case 'storm': case 'superStorm':
        lean = -7; armLift = -s * 36; armReach = 0.85; castGlow = true;
        legF = s * 8; legB = -s * 8; crouch = 0.94;
        break;
      case 'super': case 'superSlam':
        if (atkPhase === 'windup') { lean = -6; crouch = 0.88; armLift = s * 10; }
        else if (atkPhase === 'active') { lean = 12; armLift = atkKind === 'superSlam' ? s * 14 : -s * 30; }
        else { lean = 4; armLift = -s * 6; }
        legF = s * 14; legB = -s * 12;
        break;
      case 'superTeleport': case 'teleport': case 'dash': case 'feint':
        ghost = true; lean = 12; crouch = 0.94;
        legF = s * 14; legB = -s * 12; armReach = 0.6;
        break;
      case 'counter':
        lean = -2; armReach = 0.2; crouch = 0.9;
        break;
      case 'armor':
        lean = 2; crouch = 0.92; armReach = 0.25;
        legF = s * 12; legB = -s * 12;
        break;
      case 'stance':
        crouch = 0.86; lean = 6; armReach = 0.6;
        break;
      case 'trap':
        crouch = 0.86; lean = 8; armLift = s * 16; armReach = 0.9;
        break;
      case 'summon':
        lean = -4; armLift = -s * 32; armReach = 0.8; castGlow = true;
        break;
      case 'pull':
        lean = -8; armReach = 1; armLift = -s * 4; castGlow = true;
        legF = s * 12; legB = -s * 10;
        break;
      default: break;
    }
    if (atkPhase === 'windup') {
      // TELEGRAPHING (Revisi 1, user 10:38 WIB): windup must READ as
      // anticipation, distinct from idle, per kind — body pulled back /
      // weapon raised / coiled low — so the opponent sees the attack coming
      // before the active frames. Active already extends fully (armReach 1).
      crouch = Math.min(crouch, 0.9);
      armReach = 0.05;
      switch (atkKind) {
        case 'strike': case 'multihit': lean = -9; armLift = -s * 10; break;
        case 'grab': lean = -7; armLift = s * 8; legF = s * 12; legB = -s * 12; break;
        case 'projectile': case 'storm': case 'superStorm': lean = -6; armLift = -s * 30; castGlow = true; break;
        case 'super': case 'superSlam': case 'superTeleport': lean = -8; crouch = 0.84; armLift = s * 12; break;
        case 'charge': lean = -8; legF = s * 12; legB = -s * 12; break;
        case 'vault': case 'dive': case 'somersault': lean = -4; crouch = 0.85; armLift = -s * 14; break;
        case 'lift': lean = -6; crouch = 0.88; armLift = s * 10; break;
        case 'trap': case 'shockwave': lean = -5; armLift = -s * 28; break;
        case 'summon': case 'pull': lean = -6; armLift = -s * 30; castGlow = true; break;
        case 'dash': case 'teleport': case 'feint': lean = -6; ghost = true; break;
        default: lean = -6; break;
      }
    }
  }

  // CHIBI proportions (kof-pixel-sprites): same h/w bounding box as before
  // (hitboxes untouched), redistributed — big head (~3 heads tall overall),
  // short stocky torso, short bent legs. Head top stays inside -h.
  const hipY = -h * 0.46 * crouch + bob;
  const headY = -h * 0.78 * crouch + bob;
  const shoulderY = -h * 0.62 * crouch + bob;
  const chestW = w * 0.72 * chest * shoulderF;

  // ---- down / KO: lying flat, X eyes, dust, dropped weapon ----
  // Only once the body has LANDED: an airborne downed fighter is drawn by
  // the launched pose above (thrown backward, limbs splayed).
  if ((st === 'down' || st === 'ko') && f.onGround) {
    const ko = st === 'ko';
    g.fillStyle(0x8a8f96, 0.35); // dust puffs ringing the landed body
    g.fillCircle(-w * 0.9, -s * 4, s * 7);
    g.fillCircle(w * 0.9, -s * 3, s * 5);
    g.fillCircle(0, -s * 2, s * 4);
    g.fillCircle(-w * 0.55, -s * 1, s * 3.5);
    g.fillCircle(w * 0.5, -s * 1, s * 3);
    g.fillStyle(OUTLINE, 1); // body outline
    g.fillRoundedRect(-w * 0.72, -s * 18, w * 1.44, s * 22, 8);
    g.fillStyle(body, 1);
    g.fillRoundedRect(-w * 0.7, -s * 16, w * 1.4, s * 20, 7);
    g.fillStyle(mainD, 1); // shaded underside
    g.fillRoundedRect(-w * 0.7, -s * 4, w * 1.4, s * 8, 6);
    g.fillStyle(secondC, 1); // belt across the lying torso
    g.fillRect(-w * 0.1, -s * 16, s * 8, s * 20);
    // Legs stretched out, one bent.
    g.fillStyle(secondD, 1);
    g.fillRoundedRect(-w * 1.25, -s * 10, w * 0.6, s * 9, 4);
    g.fillRoundedRect(-w * 1.2, -s * 16, w * 0.5, s * 9, 4);
    g.fillStyle(0x1a1a22, 1);
    g.fillEllipse(-w * 1.28, -s * 5, s * 10, s * 5);
    // Head to the side, X eyes when KO'd, shut eyes when merely down.
    g.fillStyle(OUTLINE, 1);
    g.fillCircle(w * 0.8, -s * 6, s * 21.5);
    g.fillStyle(skinC, 1);
    g.fillCircle(w * 0.8, -s * 6, s * 19);
    drawFace(g, w * 0.8, -s * 6, s, skinC, ko, !ko, 0);
    // One arm flung up, the other outstretched along the floor.
    limb(g, w * 0.3, -s * 8, w * 0.55, -s * 26, s * 7 * limbW, skinC);
    limb(g, -w * 0.5, -s * 8, -w * 0.95, -s * 14, s * 7 * limbW, skinD);
    if (ko) { // dizzy stars circling the KO'd head
      for (let k = 0; k < 3; k += 1) {
        const a = time * 0.08 + k * 2.1;
        g.fillStyle(0xffd94a, 1);
        g.fillCircle(w * 0.8 + Math.cos(a) * s * 20, -s * 6 + Math.sin(a) * s * 10 - s * 14, s * 3);
      }
    }
    // Dropped signature weapon beside the body.
    g.lineStyle(3, accentC, 1);
    g.lineBetween(-w * 0.4, -s * 24, -w * 0.1, -s * 34);
    g.fillStyle(accentC, 1);
    g.fillCircle(-w * 0.1, -s * 34, s * 4);
    return;
  }

  // Super aura behind the body.
  if (f.superFx || atkKind === 'super' || atkKind === 'superStorm' || atkKind === 'superSlam' || atkKind === 'superTeleport') {
    g.fillStyle(accentC, 0.14);
    g.fillEllipse(lean * 0.5, -h * 0.5, w * 2.2, h * 1.05);
    g.lineStyle(3, accentC, 0.8);
    g.strokeEllipse(lean * 0.5, -h * 0.5, w * 2.0 + Math.sin(time * 0.3) * 6, h * 0.95);
  }
  // Dash / teleport afterimage.
  if (ghost) {
    g.fillStyle(accentC, 0.18);
    g.fillEllipse(-s * 26 - lean, -h * 0.5, w * 1.1, h * 0.9);
  }

  silhouetteExtras(g, def, s, h, { time });

  // Windup telegraph cue: anticipation lines fanning behind the fighter +
  // a dust puff at the feet, so startup reads against idle at a glance.
  if (atkPhase === 'windup') {
    g.lineStyle(3, accentC, 0.65);
    g.lineBetween(-s * 18, shoulderY + s * 6, -s * 30, shoulderY - s * 14);
    g.lineBetween(-s * 18, shoulderY + s * 14, -s * 32, shoulderY + s * 2);
    g.fillStyle(0x8a8f96, 0.3);
    g.fillCircle(-s * 10, -s * 3, s * 5);
  }

  // ---- legs (two-segment, walk cycle / tuck / lunge) ----
  const hipX = lean * 0.35;
  // Chibi legs: thicker, knees pushed out so the bent-knee guard reads.
  legSeg(g, hipX - s * 3, hipY, hipX - s * 10 + legB * 0.5, hipY * 0.55 - liftB * 0.4, legB - s * 2, -liftB, s * 10 * limbW, secondD, 0x1a1a22);
  legSeg(g, hipX + s * 3, hipY, hipX + s * 10 + legF * 0.5, hipY * 0.55 - liftF * 0.4, legF + s * 4, -liftF, s * 10 * limbW, secondC, 0x1a1a22);
  // Thigh shading stripe on the front leg.
  limb(g, hipX + s * 2, hipY + s * 2, hipX + s * 5 + legF * 0.5, hipY * 0.55 - liftF * 0.4 + s * 4, s * 3, shade(second, 1.3));

  // ---- torso: outline, shaded body, highlight, belt, chest detail ----
  const torsoX = -chestW / 2 + lean * 0.55 + sway;
  const torsoY = shoulderY - s * 2;
  const torsoH = hipY - shoulderY + s * 8;
  g.fillStyle(OUTLINE, 1);
  g.fillRoundedRect(torsoX - 2, torsoY - 2, chestW + 4, torsoH + 4, 9);
  g.fillStyle(body, 1);
  g.fillRoundedRect(torsoX, torsoY, chestW, torsoH, 8);
  g.fillStyle(mainD, 1); // shadowed back half
  g.fillRoundedRect(torsoX, torsoY, chestW * 0.34, torsoH, { tl: 8, tr: 0, bl: 8, br: 0 });
  g.fillStyle(mainL, 0.85); // lit front edge
  g.fillRoundedRect(torsoX + chestW * 0.72, torsoY + s * 2, chestW * 0.16, torsoH - s * 4, 4);
  g.fillStyle(mainL, 0.9); // hard cel highlight across the chest top
  g.fillRoundedRect(torsoX + s * 2, torsoY, chestW - s * 4, s * 5, 4);
  // Very dark mains (Anubis black) vanish on the night stage: give them a
  // thin accent rim on the front edge so the silhouette stays readable.
  const mainLum = ((main >> 16) & 0xff) + ((main >> 8) & 0xff) + (main & 0xff);
  if (mainLum < 110) {
    g.lineStyle(2, accentC, 0.95);
    g.lineBetween(torsoX + chestW - 2, torsoY + s * 4, torsoX + chestW - 2, torsoY + torsoH - s * 4);
  }
  // Pecs / muscle line.
  g.lineStyle(2, mainD, 0.9);
  g.lineBetween(torsoX + chestW * 0.36, torsoY + torsoH * 0.42, torsoX + chestW * 0.62, torsoY + torsoH * 0.42);
  // Belt / sash.
  g.fillStyle(secondC, 1);
  g.fillRect(torsoX - 1, hipY - s * 5, chestW + 2, s * 7);
  g.fillStyle(accentC, 1);
  g.fillRect(torsoX + chestW * 0.42, hipY - s * 5, s * 7, s * 7);
  // Chest emblem per fighter.
  if (def.silhouette === 'hammer') { // Thor: belt buckle + chest plate rivets
    g.fillStyle(0x8a8f96, 1);
    g.fillRect(torsoX + chestW * 0.3, torsoY + s * 6, chestW * 0.4, s * 10);
    g.fillStyle(accentC, 1);
    g.fillCircle(torsoX + chestW * 0.5, torsoY + s * 11, s * 3);
  } else if (def.silhouette === 'spear') { // Athena: aegis medallion
    g.fillStyle(accentC, 1);
    g.fillCircle(torsoX + chestW * 0.5, torsoY + torsoH * 0.4, s * 6);
    g.fillStyle(secondC, 1);
    g.fillCircle(torsoX + chestW * 0.5, torsoY + torsoH * 0.4, s * 3);
  } else if (def.silhouette === 'wings') { // Gatotkaca: iron chest plate
    g.fillStyle(secondC, 1);
    g.fillRoundedRect(torsoX + chestW * 0.18, torsoY + s * 4, chestW * 0.64, torsoH * 0.5, 5);
    g.lineStyle(2, accentC, 1);
    g.lineBetween(torsoX + chestW * 0.3, torsoY + s * 8, torsoX + chestW * 0.7, torsoY + s * 8);
  } else if (def.silhouette === 'kanaloa') { // Kanaloa: shell plate
    g.fillStyle(0xf2e8d5, 1);
    g.fillEllipse(torsoX + chestW * 0.5, torsoY + torsoH * 0.42, chestW * 0.5, torsoH * 0.5);
  } else if (def.silhouette === 'baal') { // Baal: storm sash
    g.lineStyle(4, accentC, 1);
    g.lineBetween(torsoX + chestW * 0.15, torsoY + s * 4, torsoX + chestW * 0.75, torsoY + torsoH * 0.6);
  } else if (def.silhouette === 'mamiwata') { // Mami Wata: bead sash
    g.fillStyle(0x7fd4ff, 1);
    g.fillCircle(torsoX + chestW * 0.3, torsoY + torsoH * 0.5, s * 2.5);
    g.fillCircle(torsoX + chestW * 0.5, torsoY + torsoH * 0.55, s * 2.5);
    g.fillCircle(torsoX + chestW * 0.7, torsoY + torsoH * 0.5, s * 2.5);
  }

  // ---- head: thick outline, cel-shaded chibi head, per-fighter headgear ----
  const headCX = lean * 0.8 + s * 2 + sway;
  const headR = s * 19 * headF; // chibi head: ~3 heads tall overall
  g.fillStyle(OUTLINE, 1);
  g.fillCircle(headCX, headY, headR + 2.5);
  g.fillStyle(skinC, 1);
  g.fillCircle(headCX, headY, headR);
  g.fillStyle(skinL, 0.9); // hard cel highlight, top-left of the head
  g.fillEllipse(headCX - s * 8, headY - s * 10, s * 11, s * 6);
  g.fillStyle(skinD, 1); // jaw shadow
  g.fillEllipse(headCX - s * 3, headY + s * 9, s * 16, s * 8);
  drawFace(g, headCX, headY, s, skinC, false, launched, lean);
  const hx0 = headCX;
  if (def.silhouette === 'monkey') { // golden circlet + fur tuft
    g.fillStyle(accentC, 1);
    g.fillRect(hx0 - s * 13.5, headY - s * 17, s * 29, s * 6.5);
    g.fillCircle(hx0, headY - s * 16, s * 6);
    g.fillStyle(0x8a5a2a, 1);
    g.fillTriangle(hx0 - s * 5, headY - s * 16, hx0 + s * 3, headY - s * 29, hx0 + s * 11, headY - s * 16);
  } else if (def.silhouette === 'spear') { // plumed helm
    g.fillStyle(secondC, 1);
    g.fillTriangle(hx0 - s * 15, headY - s * 9, hx0 + s * 3, headY - s * 35, hx0 + s * 20, headY - s * 9);
    g.fillStyle(accentC, 1);
    g.fillTriangle(hx0 + s * 3, headY - s * 35, hx0 + s * 13, headY - s * 56, hx0 + s * 17, headY - s * 32);
    g.fillStyle(0xd23c2a, 1);
    g.fillCircle(hx0 + s * 13, headY - s * 56, s * 4);
  } else if (def.silhouette === 'hammer') { // winged helm + red beard
    g.fillStyle(0x8a8f96, 1);
    g.fillRect(hx0 - s * 15, headY - s * 16, s * 32, s * 9);
    g.fillStyle(0xf2f2f2, 1);
    g.fillTriangle(hx0 - s * 15, headY - s * 13, hx0 - s * 27, headY - s * 24, hx0 - s * 13, headY - s * 5);
    g.fillTriangle(hx0 + s * 17, headY - s * 13, hx0 + s * 29, headY - s * 24, hx0 + s * 16, headY - s * 5);
    g.fillStyle(accentC, 1);
    g.fillTriangle(hx0 - s * 9, headY + s * 5, hx0 + s * 15, headY + s * 5, hx0 + s * 3, headY + s * 29);
  } else if (def.silhouette === 'drums') { // wild hair + headband
    g.fillStyle(0x1a1a22, 1);
    g.fillCircle(hx0 - s * 3, headY - s * 11, s * 12);
    g.fillTriangle(hx0 - s * 13, headY - s * 13, hx0 - s * 5, headY - s * 32, hx0 + s * 3, headY - s * 13);
    g.fillStyle(accentC, 1);
    g.fillRect(hx0 - s * 13, headY - s * 15, s * 29, s * 5);
  } else if (def.silhouette === 'poseidon') { // coral crown + sea beard
    g.fillStyle(accentC, 1);
    g.fillTriangle(hx0 - s * 11, headY - s * 15, hx0 - s * 3, headY - s * 29, hx0 + s * 5, headY - s * 15);
    g.fillTriangle(hx0 + s * 3, headY - s * 15, hx0 + s * 11, headY - s * 29, hx0 + s * 16, headY - s * 15);
    g.fillStyle(0xf2f2f2, 1);
    g.fillTriangle(hx0 - s * 12, headY + s * 3, hx0 + s * 17, headY + s * 3, hx0 + s * 3, headY + s * 32);
  } else if (def.silhouette === 'mamiwata') { // serpent hair coils
    g.fillStyle(0x2f7a4a, 1);
    g.fillTriangle(hx0 - s * 15, headY - s * 8, hx0 - s * 4, headY - s * 27, hx0 + s * 4, headY - s * 5);
    g.fillTriangle(hx0 + s * 3, headY - s * 11, hx0 + s * 13, headY - s * 27, hx0 + s * 19, headY - s * 8);
    g.fillStyle(accentC, 1);
    g.fillCircle(hx0 + s * 5, headY - s * 19, s * 4);
  } else if (def.silhouette === 'xaman') { // jade mask
    g.fillStyle(secondC, 1);
    g.fillRoundedRect(hx0 - s * 12, headY - s * 13, s * 31, s * 19, 4);
    g.fillStyle(accentC, 1);
    g.fillCircle(hx0 + s * 11, headY - s * 4, s * 3.5);
  } else if (def.silhouette === 'jackal') { // jackal snout + gold collar
    g.fillStyle(0x1a1a22, 1);
    g.fillCircle(hx0, headY, headR);
    // Black head fill covers the face drawn above — redraw it on top.
    drawFace(g, headCX, headY, s, skinC, false, launched, lean);
    g.fillTriangle(hx0 + s * 11, headY - s * 3, hx0 + s * 35, headY + s * 3, hx0 + s * 11, headY + s * 12);
    g.fillStyle(accentC, 1);
    g.fillCircle(hx0 + s * 32, headY + s * 3, s * 3.5);
    g.fillStyle(accentC, 1);
    g.fillRect(hx0 - s * 13, headY + s * 13, s * 27, s * 5);
  } else if (def.silhouette === 'wings') { // gold crown + iron jaw guard
    g.fillStyle(accentC, 1);
    g.fillTriangle(hx0 - s * 12, headY - s * 13, hx0 - s * 4, headY - s * 29, hx0 + s * 4, headY - s * 13);
    g.fillTriangle(hx0 + s * 1, headY - s * 13, hx0 + s * 9, headY - s * 29, hx0 + s * 16, headY - s * 13);
    g.fillStyle(secondC, 1);
    g.fillRect(hx0 - s * 8, headY + s * 8, s * 21, s * 5);
  } else if (def.silhouette === 'baal') { // horned circlet + beard
    g.fillStyle(0x5e2a84, 1);
    g.fillRect(hx0 - s * 13, headY - s * 16, s * 29, s * 6.5);
    g.fillStyle(0xf2f2f2, 1);
    g.fillTriangle(hx0 - s * 13, headY - s * 13, hx0 - s * 24, headY - s * 29, hx0 - s * 5, headY - s * 13);
    g.fillTriangle(hx0 + s * 16, headY - s * 13, hx0 + s * 27, headY - s * 29, hx0 + s * 8, headY - s * 13);
    g.fillStyle(0x8a5a2a, 1);
    g.fillTriangle(hx0 - s * 8, headY + s * 5, hx0 + s * 13, headY + s * 5, hx0 + s * 3, headY + s * 24);
  } else if (def.silhouette === 'chammo') { // headband under the hat brim
    g.fillStyle(accentC, 1);
    g.fillRect(hx0 - s * 13, headY - s * 15, s * 29, s * 5);
  } else if (def.silhouette === 'kanaloa') { // coral crown
    g.fillStyle(accentC, 1);
    g.fillTriangle(hx0 - s * 11, headY - s * 15, hx0 - s * 3, headY - s * 27, hx0 + s * 5, headY - s * 15);
    g.fillTriangle(hx0 + s * 5, headY - s * 15, hx0 + s * 13, headY - s * 27, hx0 + s * 19, headY - s * 15);
  }

  // ---- arms + signature weapon (layered: back arm, front arm, weapon) ----
  const armY = shoulderY + s * 4;
  const reach = s * (24 + armReach * 40);
  const handX = s * 6 + reach * 0.72 + lean * 0.4;
  const handY = armY + s * (10 - armLift * 0.06) + armLift * 0.55 - armReach * s * 4;
  const elbowBX = -s * 10; const elbowBY = armY + s * 12;
  const elbowFX = s * 6 + reach * 0.35; const elbowFY = armY + s * 6 + armLift * 0.3;
  // Back arm (darker skin).
  armSeg(g, -s * 6 + lean * 0.4, armY, elbowBX + armBack, elbowBY, -s * 14 + armBack, armY + s * 20, s * 7 * limbW, skinD);
  if (castGlow) { // casting glow at the front hand
    g.fillStyle(accentC, 0.35);
    g.fillCircle(handX, handY, s * 14 + Math.sin(time * 0.3) * 3);
    g.fillStyle(0xffffff, 0.8);
    g.fillCircle(handX, handY, s * 5);
  }
  // Spin blur for multihit.
  if (spin) {
    g.lineStyle(4, accentC, 0.5);
    g.strokeEllipse(0, shoulderY + s * 10, s * 70, s * 26);
  }
  // Front arm.
  armSeg(g, s * 6 + lean * 0.4, armY, elbowFX, elbowFY, handX, handY, s * 7 * limbW, skinC);
  // Snappy active frames: speed streaks trailing the striking hand.
  if (atkPhase === 'active' && atkKind !== 'projectile' && atkKind !== 'storm' && atkKind !== 'superStorm') {
    g.lineStyle(3, accentC, 0.55);
    g.lineBetween(handX - s * 26, handY + s * 6, handX - s * 8, handY + s * 2);
    g.lineBetween(handX - s * 26, handY - s * 4, handX - s * 8, handY - s * 6);
  }
  // Weapon in the front hand — enlarged, per fighter.
  const wx = handX; const wy = handY;
  const ext = armReach;
  if (def.silhouette === 'monkey' || def.silhouette === 'baal') {
    limb(g, wx - s * 12, wy + s * 28, wx + s * 26, wy - s * 34 - ext * s * 10, s * 5, accentC);
    g.fillStyle(accentC, 1);
    g.fillCircle(wx + s * 26, wy - s * 34 - ext * s * 10, s * 7);
    g.fillStyle(0xffffff, 0.9);
    g.fillCircle(wx + s * 26, wy - s * 34 - ext * s * 10, s * 3);
  } else if (def.silhouette === 'hammer') {
    limb(g, wx, wy + s * 12, wx + s * 16, wy - s * 28, s * 5, 0x6b4a22);
    g.fillStyle(OUTLINE, 1);
    g.fillRect(wx + s * 2, wy - s * 40, s * 26, s * 16);
    g.fillStyle(0x8a8f96, 1);
    g.fillRect(wx + s * 4, wy - s * 38, s * 22, s * 12);
    g.fillStyle(accentC, 1);
    g.fillRect(wx + s * 4, wy - s * 38, s * 22, s * 4);
  } else if (def.silhouette === 'spear') {
    limb(g, wx - s * 18, wy + s * 32, wx + s * 38, wy - s * 36, s * 5, 0x6b4a22);
    g.fillStyle(accentC, 1);
    g.fillTriangle(wx + s * 38, wy - s * 36, wx + s * 52, wy - s * 22, wx + s * 34, wy - s * 16);
    g.fillStyle(0xffffff, 0.9);
    g.fillTriangle(wx + s * 40, wy - s * 34, wx + s * 48, wy - s * 24, wx + s * 38, wy - s * 20);
    g.fillStyle(secondC, 1); // Aegis shield on the back arm
    g.fillCircle(-s * 14 + armBack, armY + s * 20, s * 17);
    g.fillStyle(OUTLINE, 1);
    g.fillCircle(-s * 14 + armBack, armY + s * 20, s * 17);
    g.fillStyle(secondC, 1);
    g.fillCircle(-s * 14 + armBack, armY + s * 20, s * 15);
    g.lineStyle(2, accentC, 1);
    g.strokeCircle(-s * 14 + armBack, armY + s * 20, s * 15);
    g.fillStyle(accentC, 1);
    g.fillCircle(-s * 14 + armBack, armY + s * 20, s * 5);
  } else if (def.silhouette === 'jackal') { // was-sceptre
    limb(g, wx - s * 10, wy + s * 26, wx + s * 24, wy - s * 32, s * 5, accentC);
    g.fillStyle(accentC, 1);
    g.fillCircle(wx + s * 24, wy - s * 32, s * 6);
    g.fillStyle(secondC, 1);
    g.fillRect(wx + s * 20, wy - s * 44, s * 8, s * 10);
  } else if (def.silhouette === 'chammo') { // ribbon fan
    g.lineStyle(4, accentC, 1);
    g.lineBetween(wx, wy, wx + s * 40, wy - s * 10 + Math.sin(time * 0.15) * 4);
    g.lineStyle(3, 0xffffff, 0.9);
    g.lineBetween(wx, wy + s * 4, wx + s * 34, wy - s * 2 + Math.sin(time * 0.15) * 4);
    g.fillStyle(accentC, 1);
    g.fillCircle(wx + s * 40, wy - s * 10 + Math.sin(time * 0.15) * 4, s * 3.5);
  } else if (def.silhouette === 'xaman') { // star staff
    limb(g, wx - s * 10, wy + s * 24, wx + s * 18, wy - s * 28, s * 5, 0x6b4a22);
    g.fillStyle(accentC, 1);
    g.fillCircle(wx + s * 18, wy - s * 28, s * 7);
    g.fillStyle(0xffffff, 1);
    g.fillCircle(wx + s * 18, wy - s * 28, s * 3);
  } else if (def.silhouette === 'kanaloa') { // tentacle whip
    g.lineStyle(5, 0x1f7a6d, 1);
    g.lineBetween(wx, wy, wx + s * 34, wy + s * 8 + Math.sin(time * 0.2) * 4);
    g.fillStyle(accentC, 1);
    g.fillCircle(wx + s * 34, wy + s * 8 + Math.sin(time * 0.2) * 4, s * 4);
  } else if (def.silhouette === 'poseidon') { // trident: long shaft, three prongs
    limb(g, wx - s * 12, wy + s * 30, wx + s * 22, wy - s * 32, s * 5, accentC);
    g.fillStyle(accentC, 1);
    g.fillTriangle(wx + s * 22, wy - s * 32, wx + s * 36, wy - s * 18, wx + s * 28, wy - s * 12);
    g.fillTriangle(wx + s * 15, wy - s * 37, wx + s * 27, wy - s * 25, wx + s * 20, wy - s * 18);
    g.fillTriangle(wx + s * 29, wy - s * 27, wx + s * 43, wy - s * 15, wx + s * 35, wy - s * 9);
    g.fillStyle(0xffffff, 0.8);
    g.fillCircle(wx + s * 28, wy - s * 24, s * 2.5);
  } else if (def.silhouette === 'mamiwata') { // round mirror, serpent-green rim
    g.fillStyle(OUTLINE, 1);
    g.fillCircle(wx + s * 16, wy - s * 6, s * 17);
    g.fillStyle(0xd8e8f2, 1);
    g.fillCircle(wx + s * 16, wy - s * 6, s * 15);
    g.lineStyle(3, 0x2f7a4a, 1);
    g.strokeCircle(wx + s * 16, wy - s * 6, s * 15);
    g.fillStyle(0xffffff, 0.9);
    g.fillCircle(wx + s * 11, wy - s * 11, s * 5);
    g.fillStyle(accentC, 1);
    g.fillCircle(wx + s * 16, wy - s * 6, s * 4);
  } else if (def.silhouette === 'drums') { // drumstick in the front hand
    limb(g, wx - s * 6, wy + s * 18, wx + s * 16, wy - s * 22, s * 4, 0xf2b234);
    g.fillStyle(accentC, 1);
    g.fillCircle(wx + s * 16, wy - s * 22, s * 5);
  } else if (def.silhouette === 'wings') { // iron knuckle-blade
    limb(g, wx - s * 6, wy + s * 16, wx + s * 22, wy - s * 24, s * 5, 0x8a8f96);
    g.fillStyle(accentC, 1);
    g.fillTriangle(wx + s * 22, wy - s * 24, wx + s * 34, wy - s * 12, wx + s * 24, wy - s * 8);
  }

  // Block: guard wall in front + forearms crossed.
  if (st === 'block' || f.blocking || st === 'blockstun') {
    g.fillStyle(OUTLINE, 1);
    g.fillRoundedRect(s * 12, shoulderY - s * 10, s * 15, hipY - shoulderY + s * 20, 6);
    g.fillStyle(secondC, 0.92);
    g.fillRoundedRect(s * 14, shoulderY - s * 8, s * 11, hipY - shoulderY + s * 16, 5);
    g.lineStyle(2, accentC, 1);
    g.strokeRoundedRect(s * 14, shoulderY - s * 8, s * 11, hipY - shoulderY + s * 16, 5);
    limb(g, s * 4, armY + s * 2, s * 20, armY - s * 10, s * 6, skinC);
    limb(g, s * 4, armY + s * 12, s * 20, armY + s * 22, s * 6, skinD);
    if (st === 'blockstun') { // block spark
      g.fillStyle(0xffffff, 0.9);
      g.fillCircle(s * 28, shoulderY + s * 4, s * 4);
    }
  }
  // Counter stance glow (Athena) / armor shimmer (Gatotkaca, Baal Mountain).
  if (f.countering) {
    g.lineStyle(3, 0x7fd4ff, 0.9);
    g.strokeCircle(0, -h * 0.5, s * 48 + Math.sin(time * 0.2) * 4);
    g.fillStyle(0x7fd4ff, 0.12);
    g.fillCircle(0, -h * 0.5, s * 48);
  }
  if (f.armor > 0) {
    g.lineStyle(3, accentC, 0.9);
    g.strokeRect(-w * 0.42, -h * 0.97, w * 0.84, h * 0.97);
  }
  if (f.stance) { // Baal stance marker above the head
    g.fillStyle(f.stance === 'storm' ? 0xffd94a : 0xb07830, 1);
    g.fillTriangle(-s * 6, headY - s * 36, s * 6, headY - s * 36, 0, headY - s * 48);
  }
}

// Portrait bust for HUD + select screen. Larger, shaded, with a real face
// (eyes + brow + mouth), costume shoulders and the fighter's signature
// headgear — readable at 44px in the grid and at 48px in the HUD.
// selected=true draws the thin gold frame (select scene draws its own
// P1/P2 frames today, so callers pass false by default).
export function drawPortrait(g, def, size, selected = false) {
  const main = def.colors.main, second = def.colors.second;
  const accent = def.colors.accent, skin = def.colors.skin;
  const cx = size * 0.5;
  // Backdrop: dark panel + diagonal main-colour band + accent corner.
  g.fillStyle(0x1c1430, 1);
  g.fillRoundedRect(0, 0, size, size, 6);
  g.fillStyle(main, 1);
  g.fillTriangle(0, size, size * 0.55, size, size, size * 0.45);
  g.fillTriangle(size, size * 0.45, size, size, size * 0.55, size);
  g.fillStyle(accent, 0.85);
  g.fillTriangle(0, 0, size * 0.22, 0, 0, size * 0.22);
  // Thick black panel outline framing the bust.
  g.lineStyle(2, OUTLINE, 1);
  g.strokeRoundedRect(1, 1, size - 2, size - 2, 6);
  // Shoulders / costume, with outline + shade + highlight + trim.
  g.fillStyle(OUTLINE, 1);
  g.fillRoundedRect(size * 0.12, size * 0.6, size * 0.76, size * 0.42, 7);
  g.fillStyle(main, 1);
  g.fillRoundedRect(size * 0.14, size * 0.62, size * 0.72, size * 0.38, 6);
  g.fillStyle(shade(main, 0.55), 1);
  g.fillRoundedRect(size * 0.14, size * 0.62, size * 0.2, size * 0.38, 6);
  g.fillStyle(shade(main, 1.45), 0.9);
  g.fillRoundedRect(size * 0.66, size * 0.62, size * 0.2, size * 0.38, 6);
  g.fillStyle(second, 1);
  g.fillRect(size * 0.14, size * 0.62, size * 0.72, size * 0.05);
  g.fillStyle(accent, 1);
  g.fillCircle(cx, size * 0.78, size * 0.05);
  // Neck + head with thick outline + cel highlight.
  g.fillStyle(skin, 1);
  g.fillRect(size * 0.44, size * 0.5, size * 0.12, size * 0.16);
  g.fillStyle(OUTLINE, 1);
  g.fillCircle(cx, size * 0.36, size * 0.245);
  g.fillStyle(skin, 1);
  g.fillCircle(cx, size * 0.36, size * 0.22);
  g.fillStyle(shade(skin, 1.3), 0.9);
  g.fillEllipse(cx - size * 0.09, size * 0.27, size * 0.09, size * 0.05);
  g.fillStyle(shade(skin, 0.7), 1);
  g.fillEllipse(cx - size * 0.03, size * 0.52, size * 0.18, size * 0.06);
  // Eyes: white + pupil + highlight, angled brows, mouth.
  for (const ex of [cx - size * 0.085, cx + size * 0.085]) {
    g.fillStyle(0xffffff, 1);
    g.fillEllipse(ex, size * 0.34, size * 0.075, size * 0.05);
    g.fillStyle(OUTLINE, 1);
    g.fillCircle(ex + size * 0.015, size * 0.34, size * 0.02);
    g.fillStyle(0xffffff, 1);
    g.fillCircle(ex + size * 0.022, size * 0.333, size * 0.008);
  }
  g.lineStyle(2, OUTLINE, 1);
  g.lineBetween(cx - size * 0.13, size * 0.285, cx - size * 0.04, size * 0.3);
  g.lineBetween(cx + size * 0.04, size * 0.3, cx + size * 0.13, size * 0.285);
  g.lineBetween(cx - size * 0.03, size * 0.45, cx + size * 0.04, size * 0.45);
  // Signature headgear per fighter.
  if (def.silhouette === 'hammer') { // winged helm + red beard
    g.fillStyle(0x8a8f96, 1);
    g.fillRect(size * 0.26, size * 0.1, size * 0.48, size * 0.1);
    g.fillStyle(0xf2f2f2, 1);
    g.fillTriangle(size * 0.26, size * 0.14, size * 0.14, size * 0.06, size * 0.26, size * 0.22);
    g.fillTriangle(size * 0.74, size * 0.14, size * 0.86, size * 0.06, size * 0.74, size * 0.22);
    g.fillStyle(accent, 1);
    g.fillTriangle(size * 0.38, size * 0.5, size * 0.62, size * 0.5, size * 0.5, size * 0.64);
  } else if (def.silhouette === 'spear') { // plumed helm + aegis
    g.fillStyle(second, 1);
    g.fillTriangle(size * 0.28, size * 0.2, size * 0.5, size * 0.0, size * 0.72, size * 0.2);
    g.fillStyle(accent, 1);
    g.fillTriangle(size * 0.46, size * 0.02, size * 0.58, size * 0.0, size * 0.56, size * 0.16);
    g.fillStyle(0xd23c2a, 1);
    g.fillCircle(size * 0.52, size * 0.0, size * 0.03);
    g.fillStyle(second, 1);
    g.fillCircle(size * 0.8, size * 0.66, size * 0.11);
    g.fillStyle(accent, 1);
    g.fillCircle(size * 0.8, size * 0.66, size * 0.04);
  } else if (def.silhouette === 'wings') { // garuda wings + crown
    g.fillStyle(accent, 1);
    g.fillTriangle(size * 0.04, size * 0.32, size * 0.3, size * 0.1, size * 0.3, size * 0.52);
    g.fillTriangle(size * 0.96, size * 0.32, size * 0.7, size * 0.1, size * 0.7, size * 0.52);
    g.fillStyle(accent, 1);
    g.fillTriangle(size * 0.4, size * 0.16, size * 0.46, size * 0.04, size * 0.52, size * 0.16);
    g.fillTriangle(size * 0.52, size * 0.16, size * 0.58, size * 0.04, size * 0.64, size * 0.16);
  } else if (def.silhouette === 'monkey') { // circlet + fur tuft
    g.fillStyle(accent, 1);
    g.fillRect(size * 0.28, size * 0.13, size * 0.44, size * 0.07);
    g.fillCircle(size * 0.5, size * 0.14, size * 0.05);
    g.fillStyle(0x8a5a2a, 1);
    g.fillTriangle(size * 0.44, size * 0.12, size * 0.5, size * 0.0, size * 0.58, size * 0.12);
  } else if (def.silhouette === 'drums') { // horns + headband
    g.fillStyle(accent, 1);
    g.fillTriangle(size * 0.3, size * 0.2, size * 0.36, size * 0.02, size * 0.46, size * 0.2);
    g.fillTriangle(size * 0.54, size * 0.2, size * 0.64, size * 0.02, size * 0.7, size * 0.2);
    g.fillRect(size * 0.28, size * 0.18, size * 0.44, size * 0.05);
    g.fillStyle(0x1a1a22, 1);
    g.fillCircle(size * 0.5, size * 0.1, size * 0.06);
  } else if (def.silhouette === 'baal') { // bull horns + gem
    g.fillStyle(0xf2f2f2, 1);
    g.fillTriangle(size * 0.26, size * 0.22, size * 0.14, size * 0.0, size * 0.38, size * 0.16);
    g.fillTriangle(size * 0.74, size * 0.22, size * 0.86, size * 0.0, size * 0.62, size * 0.16);
    g.fillStyle(accent, 1);
    g.fillCircle(size * 0.5, size * 0.1, size * 0.05);
  } else if (def.silhouette === 'chammo') { // wide-brim hat
    g.fillStyle(second, 1);
    g.fillEllipse(size * 0.5, size * 0.17, size * 0.78, size * 0.13);
    g.fillStyle(main, 1);
    g.fillEllipse(size * 0.5, size * 0.13, size * 0.38, size * 0.16);
    g.fillStyle(accent, 1);
    g.fillRect(size * 0.32, size * 0.19, size * 0.36, size * 0.04);
  } else if (def.silhouette === 'kanaloa') { // tentacles + coral crown
    g.fillStyle(0x1f7a6d, 1);
    g.fillRect(size * 0.38, size * 0.48, size * 0.06, size * 0.2);
    g.fillRect(size * 0.56, size * 0.48, size * 0.06, size * 0.2);
    g.fillStyle(accent, 1);
    g.fillTriangle(size * 0.4, size * 0.16, size * 0.46, size * 0.04, size * 0.52, size * 0.16);
    g.fillTriangle(size * 0.52, size * 0.16, size * 0.58, size * 0.04, size * 0.64, size * 0.16);
  } else if (def.silhouette === 'xaman') { // jade mask + star
    g.fillStyle(second, 1);
    g.fillRoundedRect(size * 0.3, size * 0.26, size * 0.4, size * 0.2, 4);
    g.fillStyle(accent, 1);
    g.fillCircle(size * 0.5, size * 0.12, size * 0.05);
    g.fillStyle(0xffffff, 1);
    g.fillCircle(size * 0.5, size * 0.12, size * 0.02);
  } else if (def.silhouette === 'jackal') { // jackal ears + snout + collar
    g.fillStyle(0x1a1a22, 1);
    g.fillTriangle(size * 0.32, size * 0.2, size * 0.28, size * 0.0, size * 0.44, size * 0.18);
    g.fillTriangle(size * 0.68, size * 0.2, size * 0.72, size * 0.0, size * 0.56, size * 0.18);
    g.fillTriangle(size * 0.58, size * 0.4, size * 0.74, size * 0.44, size * 0.58, size * 0.5);
    g.fillStyle(accent, 1);
    g.fillRect(size * 0.36, size * 0.52, size * 0.28, size * 0.05);
  } else if (def.silhouette === 'poseidon') { // coral crown + sea beard + trident tip
    g.fillStyle(accent, 1);
    g.fillTriangle(size * 0.36, size * 0.16, size * 0.42, size * 0.04, size * 0.48, size * 0.16);
    g.fillTriangle(size * 0.52, size * 0.16, size * 0.58, size * 0.04, size * 0.64, size * 0.16);
    g.fillStyle(0xf2f2f2, 1);
    g.fillTriangle(size * 0.38, size * 0.5, size * 0.62, size * 0.5, size * 0.5, size * 0.66);
    g.fillRect(size * 0.78, size * 0.3, size * 0.04, size * 0.4);
    g.fillStyle(accent, 1);
    g.fillTriangle(size * 0.74, size * 0.3, size * 0.84, size * 0.3, size * 0.79, size * 0.2);
  } else if (def.silhouette === 'mamiwata') { // serpent coils + mirror
    g.fillStyle(0x2f7a4a, 1);
    g.fillTriangle(size * 0.3, size * 0.2, size * 0.38, size * 0.04, size * 0.46, size * 0.2);
    g.fillTriangle(size * 0.56, size * 0.2, size * 0.64, size * 0.04, size * 0.72, size * 0.2);
    g.fillStyle(0xd8e8f2, 1);
    g.fillCircle(size * 0.82, size * 0.3, size * 0.1);
    g.lineStyle(2, 0x2f7a4a, 1);
    g.strokeCircle(size * 0.82, size * 0.3, size * 0.1);
  }
  // Thin gold frame when selected.
  if (selected) {
    g.lineStyle(3, 0xffd94a, 1);
    g.strokeRoundedRect(2, 2, size - 4, size - 4, 5);
    g.lineStyle(1, 0xffffff, 0.7);
    g.strokeRoundedRect(5, 5, size - 10, size - 10, 4);
  }
}

// Grey locked-slot portrait: a silhouette bust + a padlock, tinted per slot
// (with the fighter's initial letter drawn as text by the select scene),
// so the 15 locked slots are distinguishable instead of identical grey busts.
export function drawLockedPortrait(g, size, tint = 0x2a2a34) {
  g.fillStyle(tint, 1);
  g.fillRoundedRect(0, 0, size, size, 6);
  g.fillStyle(shade(tint, 1.5), 1); // faint water band
  g.fillTriangle(0, size, size * 0.5, size, size, size * 0.55);
  g.fillStyle(0x1a1a22, 0.5); // base shadow
  g.fillEllipse(size * 0.5, size * 0.94, size * 0.6, size * 0.1);
  g.fillStyle(0x8b93a3, 1);
  g.fillCircle(size * 0.5, size * 0.38, size * 0.2);
  g.fillRoundedRect(size * 0.24, size * 0.6, size * 0.52, size * 0.34, 5);
  g.fillStyle(0xaab2c2, 1); // rim light on the bust
  g.fillRoundedRect(size * 0.24, size * 0.6, size * 0.1, size * 0.34, 5);
  g.fillStyle(0x8b93a3, 1);
  g.fillRect(size * 0.42, size * 0.66, size * 0.16, size * 0.14);
  g.lineStyle(3, 0x8b93a3, 1);
  g.strokeEllipse(size * 0.5, size * 0.66, size * 0.16, size * 0.12);
  g.fillStyle(0x2a2a34, 1); // keyhole
  g.fillCircle(size * 0.5, size * 0.72, size * 0.035);
  g.fillRect(size * 0.48, size * 0.72, size * 0.04, size * 0.06);
  g.lineStyle(1, 0x6a7080, 1);
  g.strokeRoundedRect(1, 1, size - 2, size - 2, 5);
}

export function drawProjectileFx(g, p, time) {
  if (p.kind === 'hammer') {
    g.fillStyle(0x8a8f96, 1);
    g.fillRect(p.x - 14, p.y - 8, 28, 16);
    g.fillStyle(0x6b4a22, 1);
    g.fillRect(p.x - 3, p.y - 4, 26, 6);
  } else if (p.kind === 'wave') {
    g.fillStyle(0x7fd4ff, 0.9);
    g.fillEllipse(p.x, p.y, 52, 18);
    g.fillStyle(0xffffff, 0.8);
    g.fillEllipse(p.x, p.y - 6, 36, 10);
  } else if (p.kind === 'vortex') {
    g.lineStyle(3, 0x2fb5d8, 0.9);
    g.strokeCircle(p.x, p.y, 12 + Math.sin(time * 0.3) * 4);
    g.lineStyle(2, 0x9fe8d8, 0.9);
    g.strokeCircle(p.x, p.y, 22);
  } else { // bolt / ribbon / star shot
    g.fillStyle(p.kind === 'ribbon' ? 0xff8fb3 : 0xffd94a, 1);
    g.fillCircle(p.x, p.y, 9);
    g.fillStyle(0xffffff, 1);
    g.fillCircle(p.x, p.y, 4);
  }
}

export function drawStarFx(g, x, y, r, color) {
  g.fillStyle(color, 1);
  g.fillCircle(x, y, r);
  g.fillStyle(0xffffff, 1);
  g.fillCircle(x, y, r * 0.4);
}

export { css };
