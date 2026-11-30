// FIGHTING GODS — all art is procedural: every fighter, the stage, the crowd
// and every effect is drawn from code. No image files, no copied sprites.
// Origin: the fighter's feet, facing right; the scene mirrors the container
// by facing.
//
// KOF-PIXEL-BAKER pass (branch kof-pixel-baker, pivot 30 Nov 14:04 WIB):
// fighters are TRUE procedural pixel-art matrices now — pixelbaker.js
// rasterizes each god's parametric definition + gameplay pose into a
// 40x48 pixel grid (28x28 bust), and drawFighter/drawPortrait paint that
// grid as crisp pixel squares through the Graphics object. The old vector
// cel-band/outline fighter drawing is superseded and gone; drawStage /
// drawCrowd / effects below are untouched. Style reference only: River
// City Ransom / Double Dragon compact arcade pixel-art — chibi brawlers,
// thick outlines, cel shading. 100% original shapes; nothing copied.
import { ARENA } from './fighters.js';
import { GRID_W, GRID_H, BUST_W, bakeFighter, bakePortrait, renderGrid } from './pixelbaker.js';

function css(hex) { return `#${hex.toString(16).padStart(6, '0')}`; }

// Multiply each channel by f (f < 1 darkens, f > 1 lightens), clamped.
function shade(hex, f) {
  const r = Math.min(255, Math.max(0, Math.round(((hex >> 16) & 0xff) * f)));
  const g = Math.min(255, Math.max(0, Math.round(((hex >> 8) & 0xff) * f)));
  const b = Math.min(255, Math.max(0, Math.round((hex & 0xff) * f)));
  return (r << 16) | (g << 8) | b;
}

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
// Visual scale baked into every fighter sprite (container units): the
// sprite grid is drawn def.height * FIGHTER_SPRITE_SCALE tall, and the
// fight scene multiplies it by the container scale. Exported so the scene
// can anchor the combo pop-up above the VISUAL head, not the rules height.
export const FIGHTER_SPRITE_SCALE = 1.18;
// ---- fighter: baked pixel sprite (see pixelbaker.js) ----
// Same contract as before: origin at the fighter's feet, facing right,
// internal ~1.18x visual scale (hitboxes untouched — they live in rules/).
// The 40x48 grid is painted as pixel squares; a dash/special ghost is
// painted first as a faint accent-tinted afterimage behind the body.
export function drawFighter(g, f, time) {
  const def = f.def;
  const K = FIGHTER_SPRITE_SCALE; // internal visual scale only; hitbox data untouched
  const h = def.height * K;
  const px = h / GRID_H; // one grid cell, in container units
  const baked = bakeFighter(def, f, time);
  const flash = (f.state === 'hitstun' && f.stateT < 5) || f.flash > 0;
  if (baked.pose.ghost) {
    renderGrid(g, baked, px, GRID_W / 2, GRID_H - 1,
      { tint: def.colors.accent, alpha: 0.18, ox: -8 * px });
  }
  renderGrid(g, baked, px, GRID_W / 2, GRID_H - 1,
    { tint: flash ? 0xffffff : null });
}

// Portrait bust for HUD + select screen: baked 28x28 pixel grid —
// backdrop panel, costume shoulders, face and signature headgear, all
// rasterized by the baker. selected=true draws the gold frame.
export function drawPortrait(g, def, size, selected = false) {
  const baked = bakePortrait(def, selected);
  renderGrid(g, baked, size / BUST_W, 0, 0);
}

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
