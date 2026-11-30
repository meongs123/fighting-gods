// FIGHTING GODS — all art is procedural: every fighter, the stage, the crowd
// and every effect is drawn from code (Phaser Graphics shapes + per-fighter
// palettes). No image files, no copied sprites. Origin: the fighter's feet,
// facing right; the scene mirrors the container by facing.
import { ARENA } from './fighters.js';

function css(hex) { return `#${hex.toString(16).padStart(6, '0')}`; }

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

// ---- fighters ----
function silhouetteExtras(g, def, s, pose) {
  const h = def.height;
  switch (def.silhouette) {
    case 'monkey': { // curved tail + long staff held high
      g.lineStyle(4, 0x8a5a2a, 1);
      g.lineBetween(-s * 0.42, -h * 0.42, -s * 0.62, -h * 0.62);
      g.lineBetween(-s * 0.62, -h * 0.62, -s * 0.5, -h * 0.8);
      break;
    }
    case 'drums': { // thunder drums on the back + small horns
      g.fillStyle(0x8a2a1e, 1);
      g.fillCircle(-s * 0.34, -h * 0.62, s * 0.3);
      g.fillCircle(-s * 0.3, -h * 0.38, s * 0.24);
      g.fillStyle(0xf2f2f2, 1);
      g.fillCircle(-s * 0.34, -h * 0.62, s * 0.2);
      g.fillTriangle(-s * 0.1, -h * 0.94, -s * 0.02, -h * 1.06, s * 0.08, -h * 0.94);
      break;
    }
    case 'wings': { // garuda wings spread behind
      g.fillStyle(def.colors.accent, 1);
      g.fillTriangle(-s * 0.2, -h * 0.72, -s * 0.95, -h * 0.95, -s * 0.3, -h * 0.42);
      g.fillStyle(def.colors.second, 1);
      g.fillTriangle(-s * 0.18, -h * 0.66, -s * 0.8, -h * 0.78, -s * 0.28, -h * 0.36);
      break;
    }
    case 'jackal': { // long jackal ears
      g.fillStyle(0x1a1a22, 1);
      g.fillTriangle(-s * 0.08, -h * 0.92, -s * 0.16, -h * 1.14, s * 0.02, -h * 0.94);
      g.fillTriangle(s * 0.1, -h * 0.92, s * 0.2, -h * 1.12, s * 0.26, -h * 0.9);
      break;
    }
    case 'baal': { // bull-horn crown + long lightning club on the back
      g.fillStyle(0xf2f2f2, 1);
      g.fillTriangle(-s * 0.14, -h * 0.9, -s * 0.34, -h * 1.08, -s * 0.04, -h * 0.86);
      g.fillTriangle(s * 0.14, -h * 0.9, s * 0.34, -h * 1.08, s * 0.04, -h * 0.86);
      g.fillStyle(0xf2b234, 1);
      g.fillCircle(0, -h * 0.98, s * 0.1);
      break;
    }
    case 'chammo': { // wide-brim hat + long prayer ribbons trailing
      g.fillStyle(def.colors.second, 1);
      g.fillEllipse(0, -h * 0.9, s * 0.72, s * 0.12);
      g.fillStyle(def.colors.main, 1);
      g.fillEllipse(0, -h * 0.94, s * 0.34, s * 0.16);
      g.lineStyle(3, def.colors.accent, 1);
      const wave = Math.sin(pose.time * 0.12) * 6;
      g.lineBetween(-s * 0.2, -h * 0.5, -s * 0.7, -h * 0.34 + wave);
      g.lineBetween(-s * 0.2, -h * 0.42, -s * 0.66, -h * 0.24 - wave);
      break;
    }
    case 'kanaloa': { // octopus-beard tentacles + big shoulder shell
      g.lineStyle(4, 0x1f7a6d, 1);
      for (let k = 0; k < 3; k += 1) {
        const wob = Math.sin(pose.time * 0.08 + k) * 5;
        g.lineBetween(s * (0.05 + k * 0.09), -h * 0.82, s * (0.1 + k * 0.09) + wob, -h * 0.6);
      }
      g.fillStyle(0xf2e8d5, 1);
      g.fillEllipse(-s * 0.34, -h * 0.68, s * 0.42, s * 0.34);
      g.lineStyle(2, 0xb07830, 1);
      g.strokeEllipse(-s * 0.34, -h * 0.68, s * 0.42, s * 0.34);
      break;
    }
    case 'xaman': { // merchant pack + star staff tip
      g.fillStyle(0x6b4a22, 1);
      g.fillRoundedRect(-s * 0.62, -h * 0.72, s * 0.34, s * 0.5, 6);
      g.fillStyle(def.colors.accent, 1);
      g.fillCircle(-s * 0.45, -h * 0.74, s * 0.08);
      break;
    }
    case 'poseidon': { // flowing sea robe + trident glint on the back
      g.fillStyle(0x1f3a5e, 1);
      g.fillTriangle(-s * 0.3, -h * 0.4, -s * 0.55, -h * 0.1, -s * 0.2, -h * 0.08);
      break;
    }
    case 'mamiwata': { // serpent coiled at the waist
      g.lineStyle(4, 0x2f7a4a, 1);
      g.lineBetween(-s * 0.3, -h * 0.44, -s * 0.5, -h * 0.3);
      g.lineBetween(-s * 0.5, -h * 0.3, -s * 0.3, -h * 0.18);
      g.fillStyle(0xffd94a, 1);
      g.fillCircle(-s * 0.5, -h * 0.3, s * 0.05);
      break;
    }
    default: break;
  }
}

export function drawFighter(g, f, time) {
  const def = f.def;
  const h = def.height;
  const s = h / 132; // scale relative to the reference fighter
  const w = def.width;
  const main = def.colors.main;
  const second = def.colors.second;
  const accent = def.colors.accent;
  const skin = def.colors.skin;
  const flash = f.state === 'hitstun' && f.stateT < 5;
  const body = flash ? 0xffffff : main;
  const bob = f.state === 'idle' ? Math.sin(time * 0.08 + f.x * 0.01) * 2.5 : 0;
  const crouch = (f.state === 'block' || f.blocking) ? 0.86 : 1;
  const lean = f.state === 'hitstun' ? -7 : f.state === 'blockstun' ? -4 : 0;
  const hipY = -h * 0.52 * crouch + bob;
  const headY = -h * 0.88 * crouch + bob;
  const shoulderY = -h * 0.68 * crouch + bob;

  if (f.state === 'down' || f.state === 'ko') {
    // Lying flat: torso horizontal, head to the side.
    g.fillStyle(body, 1);
    g.fillRoundedRect(-w * 0.7, -s * 16, w * 1.4, s * 20, 6);
    g.fillStyle(skin, 1);
    g.fillCircle(w * 0.78, -s * 6, s * 11);
    g.fillStyle(second, 1);
    g.fillRect(-w * 0.4, -s * 16, s * 8, s * 20);
    return;
  }

  silhouetteExtras(g, def, s, { time });

  // Legs (walk cycle offsets).
  const step = f.state === 'walk' ? Math.sin(f.walkPhase) * s * 7 : 0;
  g.fillStyle(second, 1);
  g.fillRect(-s * 10 + step, hipY, s * 9, -hipY - s * 2);
  g.fillRect(s * 2 - step, hipY, s * 9, -hipY - s * 2);
  g.fillStyle(0x1a1a22, 1); // boots
  g.fillRect(-s * 11 + step, -s * 6, s * 12, s * 6);
  g.fillRect(s * 1 - step, -s * 6, s * 12, s * 6);

  // Torso.
  g.fillStyle(body, 1);
  g.fillRoundedRect(-w * 0.32 + lean * 0.4, shoulderY, w * 0.64, hipY - shoulderY + s * 4, 7);
  g.fillStyle(second, 1); // belt / sash
  g.fillRect(-w * 0.32 + lean * 0.4, hipY - s * 6, w * 0.64, s * 7);

  // Head.
  g.fillStyle(flash ? 0xffffff : skin, 1);
  g.fillCircle(lean * 0.8 + s * 2, headY, s * 12);
  // Silhouette headgear.
  if (def.silhouette === 'monkey') {
    g.fillStyle(accent, 1);
    g.fillRect(lean * 0.8 - s * 8, headY - s * 14, s * 22, s * 5);
    g.fillCircle(lean * 0.8 + s * 2, headY - s * 12, s * 4);
  } else if (def.silhouette === 'spear') {
    g.fillStyle(second, 1);
    g.fillTriangle(lean * 0.8 - s * 10, headY - s * 8, lean * 0.8 + s * 2, headY - s * 26, lean * 0.8 + s * 14, headY - s * 8);
    g.fillStyle(accent, 1);
    g.fillTriangle(lean * 0.8 + s * 2, headY - s * 26, lean * 0.8 + s * 10, headY - s * 40, lean * 0.8 + s * 12, headY - s * 24);
  } else if (def.silhouette === 'hammer') {
    g.fillStyle(accent, 1); // red beard
    g.fillTriangle(lean * 0.8 - s * 6, headY + s * 4, lean * 0.8 + s * 10, headY + s * 4, lean * 0.8 + s * 2, headY + s * 20);
  } else if (def.silhouette === 'poseidon') {
    g.fillStyle(0xf2f2f2, 1); // sea beard
    g.fillTriangle(lean * 0.8 - s * 8, headY + s * 2, lean * 0.8 + s * 12, headY + s * 2, lean * 0.8 + s * 2, headY + s * 22);
  } else if (def.silhouette === 'mamiwata') {
    g.fillStyle(0x2f7a4a, 1); // serpent hair
    g.fillTriangle(lean * 0.8 - s * 10, headY - s * 6, lean * 0.8 - s * 2, headY - s * 18, lean * 0.8 + s * 4, headY - s * 4);
  } else if (def.silhouette === 'xaman') {
    g.fillStyle(second, 1); // jade mask
    g.fillRoundedRect(lean * 0.8 - s * 8, headY - s * 10, s * 22, s * 14, 4);
  } else if (def.silhouette === 'jackal') {
    g.fillStyle(0x1a1a22, 1);
    g.fillCircle(lean * 0.8 + s * 2, headY, s * 12);
    g.fillTriangle(lean * 0.8 + s * 10, headY - s * 2, lean * 0.8 + s * 24, headY + s * 2, lean * 0.8 + s * 10, headY + s * 8);
  }

  // Arms + weapon. Attack extension peaks during the active frames.
  let ext = 0;
  let lift = 0;
  if (f.attack) {
    const m = f.attack;
    const total = m.startup + m.active + m.recovery;
    const p = f.attackT / total;
    if (f.attackT >= m.startup && f.attackT < m.startup + m.active) ext = 1;
    else if (f.attackT < m.startup) ext = f.attackT / Math.max(1, m.startup);
    else ext = Math.max(0, 1 - (f.attackT - m.startup - m.active) / Math.max(1, m.recovery));
    if (m.kind === 'vault' || m.kind === 'dive' || m.kind === 'lift') lift = -1;
    void p;
  }
  const armY = shoulderY + s * 4;
  const reach = s * (26 + ext * 34);
  // Back arm.
  g.lineStyle(s * 7, flash ? 0xffffff : skin, 1);
  g.lineBetween(-s * 6, armY, -s * 14, armY + s * 18);
  // Front arm.
  g.lineStyle(s * 7, flash ? 0xffffff : skin, 1);
  g.lineBetween(s * 6, armY, s * 6 + reach * 0.7, armY + s * (10 + lift * 22) - ext * s * 6);
  // Weapon in the front hand.
  const hx = s * 6 + reach * 0.7;
  const hy = armY + s * (10 + lift * 22) - ext * s * 6;
  g.lineStyle(s * 5, accent, 1);
  if (def.silhouette === 'monkey' || def.silhouette === 'baal') {
    g.lineBetween(hx - s * 10, hy + s * 26, hx + s * 22, hy - s * 30 - ext * s * 10);
    g.fillStyle(accent, 1);
    g.fillCircle(hx + s * 22, hy - s * 30 - ext * s * 10, s * 6);
  } else if (def.silhouette === 'hammer') {
    g.lineBetween(hx, hy + s * 10, hx + s * 14, hy - s * 26);
    g.fillStyle(0x8a8f96, 1);
    g.fillRect(hx + s * 2, hy - s * 40, s * 26, s * 16);
  } else if (def.silhouette === 'spear') {
    g.lineBetween(hx - s * 16, hy + s * 30, hx + s * 34, hy - s * 34);
    g.fillStyle(accent, 1);
    g.fillTriangle(hx + s * 34, hy - s * 34, hx + s * 46, hy - s * 22, hx + s * 30, hy - s * 18);
    g.fillStyle(second, 1); // Aegis shield on the back arm
    g.fillCircle(-s * 14, armY + s * 18, s * 13);
    g.fillStyle(accent, 1);
    g.fillCircle(-s * 14, armY + s * 18, s * 5);
  } else if (def.silhouette === 'jackal') {
    g.lineBetween(hx - s * 8, hy + s * 24, hx + s * 20, hy - s * 28);
    g.fillStyle(accent, 1);
    g.fillCircle(hx + s * 20, hy - s * 28, s * 5);
  } else if (def.silhouette === 'chammo') {
    g.lineStyle(3, accent, 1);
    g.lineBetween(hx, hy, hx + s * 34, hy - s * 8 + Math.sin(time * 0.15) * 4);
  } else if (def.silhouette === 'xaman') {
    g.lineBetween(hx - s * 8, hy + s * 22, hx + s * 16, hy - s * 26);
    g.fillStyle(accent, 1);
    g.fillCircle(hx + s * 16, hy - s * 26, s * 6);
  } else if (def.silhouette === 'kanaloa') {
    g.lineStyle(4, 0x1f7a6d, 1);
    g.lineBetween(hx, hy, hx + s * 30, hy + s * 6);
  } else if (def.silhouette === 'poseidon') {
    // Trident: long shaft, three prongs.
    g.lineBetween(hx - s * 10, hy + s * 28, hx + s * 20, hy - s * 30);
    g.fillStyle(accent, 1);
    g.fillTriangle(hx + s * 20, hy - s * 30, hx + s * 32, hy - s * 18, hx + s * 26, hy - s * 12);
    g.fillTriangle(hx + s * 14, hy - s * 34, hx + s * 24, hy - s * 24, hx + s * 18, hy - s * 18);
    g.fillTriangle(hx + s * 26, hy - s * 26, hx + s * 38, hy - s * 16, hx + s * 32, hy - s * 10);
  } else if (def.silhouette === 'mamiwata') {
    // Round mirror in the front hand, serpent-green rim.
    g.fillStyle(0xd8e8f2, 1);
    g.fillCircle(hx + s * 14, hy - s * 6, s * 13);
    g.lineStyle(3, 0x2f7a4a, 1);
    g.strokeCircle(hx + s * 14, hy - s * 6, s * 13);
    g.fillStyle(0xffffff, 0.9);
    g.fillCircle(hx + s * 10, hy - s * 10, s * 4);
  }
  // Block: shield wall in front.
  if (f.state === 'block' || f.blocking) {
    g.fillStyle(second, 0.9);
    g.fillRoundedRect(s * 12, shoulderY - s * 6, s * 10, hipY - shoulderY + s * 14, 4);
  }
  // Counter stance glow (Athena) / armor shimmer (Gatotkaca, Baal Mountain).
  if (f.countering) {
    g.lineStyle(3, 0x7fd4ff, 0.9);
    g.strokeCircle(0, -h * 0.5, s * 46 + Math.sin(time * 0.2) * 4);
  }
  if (f.armor > 0) {
    g.lineStyle(3, accent, 0.9);
    g.strokeRect(-w * 0.4, -h * 0.95, w * 0.8, h * 0.95);
  }
  if (f.stance) { // Baal stance marker above the head
    g.fillStyle(f.stance === 'storm' ? 0xffd94a : 0xb07830, 1);
    g.fillTriangle(-s * 6, headY - s * 34, s * 6, headY - s * 34, 0, headY - s * 46);
  }
}

// Portrait bust for HUD + select screen.
export function drawPortrait(g, def, size) {
  const s = size / 64;
  g.fillStyle(0x1c1430, 1);
  g.fillRoundedRect(0, 0, size, size, 6);
  g.fillStyle(def.colors.main, 1);
  g.fillRoundedRect(size * 0.14, size * 0.62, size * 0.72, size * 0.38, 6);
  g.fillStyle(def.colors.skin, 1);
  g.fillCircle(size * 0.5, size * 0.36, size * 0.22);
  g.fillStyle(def.colors.accent, 1);
  if (def.silhouette === 'hammer') { // Mjolnir head above + red beard below
    g.fillStyle(0x8a8f96, 1);
    g.fillRect(size * 0.28, size * 0.04, size * 0.44, size * 0.14);
    g.fillStyle(def.colors.accent, 1);
    g.fillTriangle(size * 0.38, size * 0.52, size * 0.62, size * 0.52, size * 0.5, size * 0.68);
  }
  if (def.silhouette === 'spear') { // plumed helm + spear tip
    g.fillStyle(def.colors.second, 1);
    g.fillTriangle(size * 0.3, size * 0.2, size * 0.5, size * 0.0, size * 0.7, size * 0.2);
    g.fillStyle(def.colors.accent, 1);
    g.fillTriangle(size * 0.46, size * 0.02, size * 0.56, size * 0.0, size * 0.54, size * 0.14);
    g.fillStyle(def.colors.second, 1);
    g.fillCircle(size * 0.78, size * 0.62, size * 0.12);
  }
  if (def.silhouette === 'wings') { // garuda wings spread behind the head
    g.fillStyle(def.colors.accent, 1);
    g.fillTriangle(size * 0.06, size * 0.3, size * 0.3, size * 0.12, size * 0.3, size * 0.5);
    g.fillTriangle(size * 0.94, size * 0.3, size * 0.7, size * 0.12, size * 0.7, size * 0.5);
  }
  if (def.silhouette === 'monkey') g.fillRect(size * 0.3, size * 0.12, size * 0.4, size * 0.08);
  if (def.silhouette === 'drums') { g.fillTriangle(size * 0.32, size * 0.2, size * 0.38, size * 0.02, size * 0.46, size * 0.2); g.fillTriangle(size * 0.54, size * 0.2, size * 0.62, size * 0.02, size * 0.68, size * 0.2); }
  if (def.silhouette === 'baal') { g.fillTriangle(size * 0.26, size * 0.22, size * 0.16, size * 0.02, size * 0.36, size * 0.16); g.fillTriangle(size * 0.74, size * 0.22, size * 0.84, size * 0.02, size * 0.64, size * 0.16); }
  if (def.silhouette === 'chammo') g.fillEllipse(size * 0.5, size * 0.18, size * 0.72, size * 0.12);
  if (def.silhouette === 'kanaloa') { g.fillStyle(0x1f7a6d, 1); g.fillRect(size * 0.4, size * 0.5, size * 0.06, size * 0.2); g.fillRect(size * 0.54, size * 0.5, size * 0.06, size * 0.2); }
  if (def.silhouette === 'xaman') { g.fillStyle(def.colors.second, 1); g.fillRoundedRect(size * 0.32, size * 0.26, size * 0.36, size * 0.2, 4); }
  if (def.silhouette === 'jackal') { g.fillTriangle(size * 0.34, size * 0.2, size * 0.3, size * 0.0, size * 0.44, size * 0.18); g.fillTriangle(size * 0.66, size * 0.2, size * 0.7, size * 0.0, size * 0.56, size * 0.18); }
  if (def.silhouette === 'poseidon') { g.fillStyle(0xf2f2f2, 1); g.fillTriangle(size * 0.38, size * 0.5, size * 0.62, size * 0.5, size * 0.5, size * 0.66); g.fillStyle(def.colors.accent, 1); g.fillRect(size * 0.48, size * 0.1, size * 0.04, size * 0.4); }
  if (def.silhouette === 'mamiwata') { g.fillStyle(0xd8e8f2, 1); g.fillCircle(size * 0.5, size * 0.34, size * 0.13); g.lineStyle(2, 0x2f7a4a, 1); g.strokeCircle(size * 0.5, size * 0.34, size * 0.13); }
  void s;
}

// Grey locked-slot portrait: a silhouette bust + a padlock, tinted per slot
// (with the fighter's initial letter drawn as text by the select scene),
// so the 15 locked slots are distinguishable instead of identical grey busts.
export function drawLockedPortrait(g, size, tint = 0x2a2a34) {
  g.fillStyle(tint, 1);
  g.fillRoundedRect(0, 0, size, size, 6);
  g.fillStyle(0x8b93a3, 1);
  g.fillCircle(size * 0.5, size * 0.38, size * 0.2);
  g.fillRoundedRect(size * 0.24, size * 0.6, size * 0.52, size * 0.34, 5);
  g.fillStyle(0x8b93a3, 1);
  g.fillRect(size * 0.42, size * 0.66, size * 0.16, size * 0.14);
  g.lineStyle(2, 0x8b93a3, 1);
  g.strokeEllipse(size * 0.5, size * 0.66, size * 0.16, size * 0.12);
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
