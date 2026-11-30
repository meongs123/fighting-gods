// FIGHTING GODS — PIXEL BAKER (branch kof-pixel-baker, pivot 30 Nov 14:04 WIB).
//
// TRUE procedural pixel-art matrix baker, replacing the old vector
// cel-band/outline fighter drawing (superseded). Style reference only:
// River City Ransom / Double Dragon compact arcade pixel-art — chibi
// brawlers, thick outlines, cel shading. All art is 100% original and
// procedural: no copied sprites, no image files.
//
// How it works:
//   1. Per-fighter PARAMETRIC definitions (palette + proportions + headgear
//      + weapon + accessory, keyed by silhouette from fighters.js) and
//      per-state POSE parameters (idle / walk / punch / heavy / special /
//      block / hurt / KO). Nothing is hand-authored per frame: ~96 sprite
//      matrices are GENERATED from these definitions.
//   2. bakeFighter() RASTERIZES a definition + pose into a pixel grid
//      (40x48, Uint8Array of palette indices, 0 = transparent), with a
//      1px-grid outer outline that becomes thick automatically when the
//      sprite is scaled up. bakePortrait() does the same for a 28x28 bust.
//   3. renderGrid() paints a baked grid through the Phaser Graphics the
//      scenes already hand art.js — run-length grouped fillRect calls, so
//      each grid cell renders as one crisp pixel square (no smoothing, no
//      vector paths). The scene contract is unchanged: drawFighter /
//      drawPortrait keep their signatures and positions.
//   4. The same grids can ALSO be baked to offscreen <canvas> (3x, image
//      smoothing off) via bakeSpriteCanvas()/bakePortraitCanvas(), and
//      registerBakedTextures() registers every fighter/state as a Phaser
//      texture (textures.addCanvas) for a future scene-level hook. That
//      hook is NOT wired today because art.js only receives a Graphics
//      object from the scenes (no scene/texture-manager access), and
//      main.js + scenes/ are off-limits to this branch — so the live render
//      path is the grid -> fillRect runs, which is pixel-identical to
//      blitting the baked canvas at the same scale.
//
// Visuals only: no hitbox/hurtbox, physics or frame-data numbers change;
// rules/ and fighters.js are untouched.
import { FIGHTERS } from './fighters.js';

export const GRID_W = 40;
export const GRID_H = 48;
export const BUST_W = 28;
export const BUST_H = 28;
export const OUTLINE = 0x14101c; // near-black contour, 1 grid px thick

export function css(hex) { return `#${hex.toString(16).padStart(6, '0')}`; }

// Multiply each channel by f (f < 1 darkens, f > 1 lightens), clamped.
export function shade(hex, f) {
  const r = Math.min(255, Math.max(0, Math.round(((hex >> 16) & 0xff) * f)));
  const g = Math.min(255, Math.max(0, Math.round(((hex >> 8) & 0xff) * f)));
  const b = Math.min(255, Math.max(0, Math.round((hex & 0xff) * f)));
  return (r << 16) | (g << 8) | b;
}

// ---- palette slots (indices into the per-fighter color table) ----
const T = 0;  // transparent
const O = 1;  // outline
const M = 2;  // main
const MD = 3; // main dark (cel shadow)
const ML = 4; // main light (cel highlight)
const S = 5;  // second
const SD = 6; // second dark
const A = 7;  // accent
const SK = 8; // skin
const SKD = 9;
const SKL = 10;
const W = 11; // white
const B = 12; // boot black
const E1 = 13; // per-silhouette extra 1
const E2 = 14; // per-silhouette extra 2
const DK = 15; // dark panel (portrait backdrop)

// Per-silhouette extra colors: [E1, E2]. Original, parametric — no copies.
const EXTRAS = {
  monkey: [0x8a5a2a, 0x6b4a22],   // fur brown / staff wood
  drums: [0x8a2a1e, 0x1a1a22],    // drum red / wild hair
  hammer: [0x8a8f96, 0xf2f2f2],   // steel / wing white
  spear: [0xd23c2a, 0xffffff],    // plume red / spear glint
  jackal: [0x1a1a22, 0x7fd4c1],    // jackal black / collar teal
  wings: [0x8a8f96, 0x1a1a22],    // iron / dark trim
  baal: [0x5e2a84, 0xf2f2f2],      // storm purple / horn white
  chammo: [0xf2f2f2, 0xff8fb3],    // hat white / ribbon pink
  kanaloa: [0x1f7a6d, 0xf2e8d5],   // deep teal / shell cream
  xaman: [0x6b4a22, 0x3fae8a],     // pack brown / jade
  poseidon: [0x1f3a5e, 0xf2f2f2],  // deep sea / beard white
  mamiwata: [0x2f7a4a, 0x7fd4ff],  // serpent green / mirror blue
};

// ---- REV7 moulds: 4 body/face moulds over the 12 silhouette keys ----
// BEAST (non-human heads) / HEAVY (wide square bruisers) / FEMALE
// (slender, long hair) / MYSTIC (elementalists). Derived from the
// silhouette key already on each fighter — no fighters.js change needed,
// no numeric field touched. Visual only; grid stays 40x48, bust 28x28.
export const BODY_TYPE = {
  monkey: 'beast', jackal: 'beast', kanaloa: 'beast',
  hammer: 'heavy', wings: 'heavy', baal: 'heavy',
  spear: 'female', mamiwata: 'female', chammo: 'female',
  drums: 'mystic', poseidon: 'mystic', xaman: 'mystic',
};
export function bodyTypeFor(def) { return BODY_TYPE[def.silhouette] ?? 'mystic'; }
// Long-hair colour (palette slot) for the FEMALE mould, per fighter.
const HAIR = { spear: A, mamiwata: B, chammo: B };

export function paletteFor(def) {
  const c = def.colors;
  const ex = EXTRAS[def.silhouette] ?? [0x8a8f96, 0xf2f2f2];
  return [
    0x000000, OUTLINE, c.main, shade(c.main, 0.55), shade(c.main, 1.4),
    c.second, shade(c.second, 0.6), c.accent, c.skin, shade(c.skin, 0.68),
    shade(c.skin, 1.25), 0xffffff, 0x1a1a22, ex[0], ex[1], 0x1c1430,
  ];
}

// ---- pixel grid + rasterizer ----
export class Grid {
  constructor(w, h) { this.w = w; this.h = h; this.c = new Uint8Array(w * h); }
  set(x, y, v) {
    x |= 0; y |= 0;
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    this.c[y * this.w + x] = v;
  }
  // Filled rect; ol=true first paints a 1px outline shell underneath.
  rect(x, y, w, h, v, ol = true) {
    if (ol) this.rect(x - 1, y - 1, w + 2, h + 2, O, false);
    for (let yy = y; yy < y + h; yy += 1) {
      for (let xx = x; xx < x + w; xx += 1) this.set(xx, yy, v);
    }
  }
  // Filled ellipse (scanline); ol=true paints a 1px-larger outline shell.
  ell(cx, cy, rx, ry, v, ol = true) {
    if (ol) this.ell(cx, cy, rx + 1, ry + 1, O, false);
    for (let dy = -ry; dy <= ry; dy += 1) {
      const t = 1 - (dy * dy) / (ry * ry);
      if (t < 0) continue;
      const dx = Math.floor(rx * Math.sqrt(t));
      for (let xx = cx - dx; xx <= cx + dx; xx += 1) this.set(xx, cy + dy, v);
    }
  }
  disc(cx, cy, r, v, ol = true) { this.ell(cx, cy, r, r, v, ol); }
  // Thick line: discs stepped along the segment. Each disc carries its own
  // 1px outline, so the tube reads as one outlined stroke.
  line(x1, y1, x2, y2, w, v, ol = true) {
    const steps = Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1)) * 2 + 1;
    const r = Math.max(1, Math.round(w / 2));
    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps;
      this.disc(Math.round(x1 + (x2 - x1) * t), Math.round(y1 + (y2 - y1) * t), r, v, ol);
    }
  }
  // Filled triangle (barycentric); ol=true paints a ~15% larger outline
  // triangle about the centroid underneath.
  tri(ax, ay, bx, by, cx, cy, v, ol = true) {
    if (ol) {
      const gx = (ax + bx + cx) / 3, gy = (ay + by + cy) / 3, k = 1.22;
      this.tri(
        Math.round(gx + (ax - gx) * k), Math.round(gy + (ay - gy) * k),
        Math.round(gx + (bx - gx) * k), Math.round(gy + (by - gy) * k),
        Math.round(gx + (cx - gx) * k), Math.round(gy + (cy - gy) * k),
        O, false,
      );
    }
    const minX = Math.min(ax, bx, cx), maxX = Math.max(ax, bx, cx);
    const minY = Math.min(ay, by, cy), maxY = Math.max(ay, by, cy);
    const d = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (!d) return;
    for (let y = minY; y <= maxY; y += 1) {
      for (let x = minX; x <= maxX; x += 1) {
        const w0 = ((bx - x) * (cy - y) - (by - y) * (cx - x)) / d;
        const w1 = ((cx - x) * (ay - y) - (cy - y) * (ax - x)) / d;
        const w2 = 1 - w0 - w1;
        if (w0 >= 0 && w1 >= 0 && w2 >= 0) this.set(x, y, v);
      }
    }
  }
  // 1px ring (outline-only ellipse): solid fill, then clear the inside.
  ring(cx, cy, rx, ry, v) {
    this.ell(cx, cy, rx, ry, v, false);
    this.ell(cx, cy, Math.max(1, rx - 1), Math.max(1, ry - 1), T, false);
  }
}

// ---- pose: one owner per property, driven by gameplay state ----
// Grid units: origin = feet centre (20, 47), y grows downward. Same state
// mapping as the old vector drawFighter (idle / walk / jump / attack phase
// per move kind / hitstun / block / down / ko / launched), re-expressed in
// grid px (lean -5..+5, armLift -9..+4, legs -6..+6).
export function poseFor(f, time) {
  const p = {
    crouch: 1, lean: 0, armReach: 0.35, armLift: 0, armBack: 0,
    legF: 0, legB: 0, liftF: 0, liftB: 0,
    ghost: false, castGlow: false, spin: false,
    atkKind: null, atkPhase: null, launched: false, bob: 0,
  };
  const st = f.state;
  if (st === 'idle') {
    p.crouch = 0.94; p.lean = 1; p.armReach = 0.28; p.armLift = -4;
    p.legF = 4; p.legB = -4;
    p.bob = Math.sin(time * 0.08 + f.x * 0.01) > 0.2 ? 1 : 0;
  }
  if (st === 'walk') {
    const ph = f.walkPhase;
    p.legF = Math.sin(ph) * 3; p.legB = -Math.sin(ph) * 3;
    p.liftF = Math.max(0, Math.cos(ph)) * 2; p.liftB = Math.max(0, -Math.cos(ph)) * 2;
    p.armReach = 0.3; p.armBack = Math.sin(ph) * 2; p.lean = 1;
  } else if (!f.onGround) { // jump / airborne: tucked legs, one knee up
    p.legF = 3; p.liftF = 5; p.legB = -3; p.liftB = 3;
    p.lean = Math.max(-2, Math.min(2, -f.vy * 0.13));
    p.armReach = 0.45; p.armLift = -2;
  }
  if (st === 'hitstun') {
    p.lean = -3; p.crouch = 0.94; p.armReach = 0.15; p.armLift = -6;
    p.legF = -1; p.legB = 2;
  } else if (st === 'blockstun') {
    p.lean = -2; p.crouch = 0.88; p.armReach = 0.2;
  } else if (st === 'block' || f.blocking) {
    p.crouch = 0.86; p.lean = -1; p.armReach = 0.15; p.legF = 3; p.legB = -3;
  }
  if (f.countering) { p.crouch = 0.9; p.armReach = 0.2; p.armLift = -2; }
  if (f.armor > 0) { p.crouch = 0.92; p.legF = 4; p.legB = -4; }
  // LAUNCHED (airborne in hitstun/down): thrown backward, limbs splayed.
  if (!f.onGround && (st === 'hitstun' || st === 'down')) {
    p.launched = true; p.lean = -5; p.crouch = 1; p.armLift = -8;
    p.armReach = 0.2; p.legF = 6; p.legB = -6; p.liftF = 5; p.liftB = 4;
  }

  if (f.attack) {
    const m = f.attack;
    p.atkKind = m.kind;
    if (f.attackT < m.startup) {
      p.atkPhase = 'windup';
      p.armReach = 0.15 + (f.attackT / Math.max(1, m.startup)) * 0.2;
    } else if (f.attackT < m.startup + m.active) {
      p.atkPhase = 'active'; p.armReach = 1;
    } else {
      p.atkPhase = 'recovery';
      p.armReach = Math.max(0.3, 1 - ((f.attackT - m.startup - m.active) / Math.max(1, m.recovery)) * 0.7);
    }
    const a = f.attackT;
    switch (m.kind) {
      case 'strike':
        p.lean = p.atkPhase === 'windup' ? -3 : p.atkPhase === 'active' ? 4 : 1;
        p.crouch = p.atkPhase === 'windup' ? 0.9 : 1;
        p.legF = p.atkPhase === 'active' ? 5 : 2; p.legB = -3; break;
      case 'multihit': p.spin = true; p.lean = 1; p.legF = 4; p.legB = -4; p.armLift = -2; break;
      case 'somersault':
        p.lean = 4; p.crouch = 0.96; p.legF = 3; p.liftF = 6; p.legB = -2; p.liftB = 4; p.armLift = -7; break;
      case 'vault':
        p.lean = 3; p.legF = 5; p.liftF = 3; p.legB = -3; p.liftB = 2; p.armLift = -8; break;
      case 'dive':
        p.lean = 5; p.legF = 2; p.liftF = 6; p.legB = -4; p.liftB = 4; p.armLift = 2; break;
      case 'lift': p.lean = -2; p.armLift = -9; p.armReach = 0.9; p.legF = 3; p.legB = -3; break;
      case 'grab': p.lean = 4; p.armReach = 1.05; p.legF = 5; p.legB = -4; break;
      case 'charge':
        p.lean = 5; p.crouch = 0.94;
        p.legF = Math.sin(a * 0.9) * 4; p.legB = -Math.sin(a * 0.9) * 4;
        p.liftF = Math.max(0, Math.cos(a * 0.9)) * 2; p.liftB = Math.max(0, -Math.cos(a * 0.9)) * 2;
        p.armReach = 0.5; break;
      case 'projectile': case 'shockwave':
        p.lean = p.atkPhase === 'active' ? 3 : -1;
        p.armLift = p.atkPhase === 'windup' ? -6 : -1;
        p.castGlow = p.atkPhase !== 'recovery'; p.legF = 4; p.legB = -3; break;
      case 'storm': case 'superStorm':
        p.lean = -2; p.armLift = -9; p.armReach = 0.85; p.castGlow = true;
        p.legF = 3; p.legB = -3; p.crouch = 0.94; break;
      case 'super': case 'superSlam':
        if (p.atkPhase === 'windup') { p.lean = -2; p.crouch = 0.88; p.armLift = 3; }
        else if (p.atkPhase === 'active') { p.lean = 4; p.armLift = m.kind === 'superSlam' ? 4 : -8; }
        else { p.lean = 1; p.armLift = -2; }
        p.legF = 4; p.legB = -4; break;
      case 'superTeleport': case 'teleport': case 'dash': case 'feint':
        p.ghost = true; p.lean = 4; p.crouch = 0.94; p.legF = 4; p.legB = -4; p.armReach = 0.6; break;
      case 'counter': p.lean = -1; p.armReach = 0.2; p.crouch = 0.9; break;
      case 'armor': p.lean = 1; p.crouch = 0.92; p.armReach = 0.25; p.legF = 4; p.legB = -4; break;
      case 'stance': p.crouch = 0.86; p.lean = 2; p.armReach = 0.6; break;
      case 'trap': p.crouch = 0.86; p.lean = 3; p.armLift = 4; p.armReach = 0.9; break;
      case 'summon': p.lean = -1; p.armLift = -8; p.armReach = 0.8; p.castGlow = true; break;
      case 'pull': p.lean = -3; p.armReach = 1; p.armLift = -1; p.castGlow = true; p.legF = 4; p.legB = -3; break;
      default: break;
    }
    if (p.atkPhase === 'windup') { // TELEGRAPHING: windup reads as anticipation
      p.crouch = Math.min(p.crouch, 0.9); p.armReach = 0.05;
      switch (m.kind) {
        case 'strike': case 'multihit': p.lean = -3; p.armLift = -3; break;
        case 'grab': p.lean = -2; p.armLift = 2; p.legF = 4; p.legB = -4; break;
        case 'projectile': case 'storm': case 'superStorm': p.lean = -2; p.armLift = -8; p.castGlow = true; break;
        case 'super': case 'superSlam': case 'superTeleport': p.lean = -3; p.crouch = 0.84; p.armLift = 3; break;
        case 'charge': p.lean = -3; p.legF = 4; p.legB = -4; break;
        case 'vault': case 'dive': case 'somersault': p.lean = -1; p.crouch = 0.85; p.armLift = -4; break;
        case 'lift': p.lean = -2; p.crouch = 0.88; p.armLift = 3; break;
        case 'trap': case 'shockwave': p.lean = -2; p.armLift = -7; break;
        case 'summon': case 'pull': p.lean = -2; p.armLift = -8; p.castGlow = true; break;
        case 'dash': case 'teleport': case 'feint': p.lean = -2; p.ghost = true; break;
        default: p.lean = -2; break;
      }
    }
  }
  // ---- REV7 mould posture (visual only, no frame data touched) ----
  // Grapplers hunch forward; zoners hover with a raised casting arm;
  // rushdown Wukong crouches low, ready to lunge.
  const sil = f.def?.silhouette;
  if (sil) {
    const bt = BODY_TYPE[sil];
    if (st === 'idle' && !f.attack) {
      if (bt === 'heavy') { p.lean = 2; p.crouch = 0.9; p.armReach = 0.32; }
      else if (bt === 'female') { p.lean = 0; p.crouch = 0.96; }
      else if (sil === 'monkey') { p.crouch = 0.88; p.lean = 3; p.armReach = 0.32; }
      else if (sil === 'drums' || sil === 'poseidon') { p.bob = 1; p.armLift = -6; }
      else if (sil === 'kanaloa') { p.crouch = 0.9; p.lean = 1; }
    }
    if ((sil === 'drums' || sil === 'poseidon')
      && (p.atkKind === 'projectile' || p.atkKind === 'storm' || p.atkKind === 'superStorm')) {
      p.bob = 1; // zoners float while casting
    }
    if (bt === 'heavy' && p.atkKind === 'grab') p.lean = 5; // grappler lunge-in
    if (sil === 'monkey' && p.atkKind === 'multihit') p.crouch = 0.9;
  }
  return p;
}

// ---- silhouette extras (back layer, drawn before the body) ----
function silhouetteExtras(g, def, p, Y, time) {
  const sil = def.silhouette;
  const lean = p.lean;
  const bt = BODY_TYPE[sil];
  // ---- REV7 mould back-layers (drawn before the body) ----
  if (bt === 'female') { // long hair flowing down the back, both sides
    const hair = HAIR[sil] ?? B;
    g.line(14 + lean, Y(8), 13, Y(31), 2, hair, false);
    g.line(26 + lean, Y(8), 27, Y(31), 2, hair, false);
    g.disc(13, Y(31), 1, hair, false);
    g.disc(27, Y(31), 1, hair, false);
  }
  if (sil === 'baal') { // dark storm cloak flaring behind the shoulders
    g.tri(14 + lean, Y(19), 7, Y(44), 26 + lean, Y(44), E1);
    g.line(20 + lean, Y(20), 20 + lean, Y(43), 1, MD, false);
  }
  if (sil === 'drums') { // lightning crackling around the back drums
    g.line(6, Y(16), 9, Y(19), 1, A, false);
    g.line(9, Y(19), 6, Y(22), 1, A, false);
    g.line(15, Y(17), 17, Y(20), 1, A, false);
    g.line(17, Y(20), 15, Y(23), 1, A, false);
  }
  if (sil === 'xaman') { // guiding stars glinting around the mask
    g.disc(29, Y(7), 1, A, false);
    g.disc(11, Y(5), 1, A, false);
    g.disc(30, Y(14), 1, W, false);
  }
  if (sil === 'kanaloa') { // head tentacles + extra arm tentacle
    const wob = Math.sin(time * 0.08) > 0 ? 1 : 0;
    g.line(15, Y(10), 13 + wob, Y(17), 1, E1, false);
    g.line(25, Y(10), 27 - wob, Y(17), 1, E1, false);
    g.disc(13 + wob, Y(17), 1, E1, false);
    g.disc(27 - wob, Y(17), 1, E1, false);
  }
  if (sil === 'monkey') { // curved tail + staff slung on the back
    g.line(17, Y(30), 10, Y(26), 2, E1);
    g.line(10, Y(26), 11, Y(18), 2, E1);
    g.disc(11, Y(18), 1, E1);
    g.line(16, Y(28), 18, Y(12), 2, E2);
    g.disc(18, Y(12), 2, A);
  } else if (sil === 'drums') { // thunder drums on the back + drumsticks
    g.disc(10, Y(24), 4, E1); g.disc(10, Y(24), 3, W);
    g.disc(11, Y(29), 3, E1); g.disc(11, Y(29), 2, W);
    g.line(9, Y(20), 7, Y(14), 1, A);
    g.line(12, Y(21), 14, Y(14), 1, A);
    g.tri(18, Y(13), 19, Y(8), 21, Y(13), A, false);
    g.tri(22, Y(13), 23, Y(9), 25, Y(13), A, false);
  } else if (sil === 'wings') { // garuda wings spread behind, layered feathers
    g.tri(18, Y(22), 4, Y(14), 17, Y(30), A);
    g.tri(18, Y(24), 6, Y(18), 17, Y(32), M);
    g.tri(18, Y(26), 9, Y(21), 17, Y(33), S);
    g.line(14, Y(19), 16, Y(27), 1, O, false);
    g.line(11, Y(20), 14, Y(28), 1, O, false);
  } else if (sil === 'baal') { // lightning club slung on the back
    g.line(15, Y(28), 18, Y(12), 2, E2);
    g.disc(18, Y(12), 2, A);
    g.disc(20, Y(8), 1, A);
  } else if (sil === 'chammo') { // wide-brim hat + trailing prayer ribbons
    const wave = Math.sin(time * 0.12) > 0 ? 1 : 0;
    g.ell(20 + lean, Y(4) - 1, 9, 2, S);
    g.ell(20 + lean, Y(4) - 2, 4, 3, M);
    g.line(16, Y(30), 7, Y(28) + wave, 1, A, false);
    g.line(16, Y(33), 8, Y(31) - wave, 1, A, false);
    g.disc(7, Y(28) + wave, 1, A);
  } else if (sil === 'kanaloa') { // tentacle beard + big shoulder shell
    const wob = Math.sin(time * 0.08) > 0 ? 1 : 0;
    g.line(21, Y(16), 22 + wob, Y(22), 1, E1, false);
    g.line(23, Y(16), 24, Y(22), 1, E1, false);
    g.ell(13, Y(26), 4, 5, E2);
    g.line(10, Y(26), 16, Y(26), 1, E1, false);
  } else if (sil === 'xaman') { // merchant pack on the back
    g.rect(9, Y(22), 5, 9, E2);
    g.rect(9, Y(26), 5, 1, S, false);
    g.disc(11, Y(21), 1, A);
  } else if (sil === 'poseidon') { // flowing sea robe + trident glint
    g.tri(16, Y(30), 9, Y(44), 18, Y(44), E1);
    g.line(14, Y(30), 16, Y(12), 1, A, false);
    g.tri(16, Y(12), 18, Y(8), 19, Y(12), A, false);
  } else if (sil === 'mamiwata') { // serpent coiled at the waist
    g.line(14, Y(30), 9, Y(33), 2, E1);
    g.line(9, Y(33), 14, Y(36), 2, E1);
    g.disc(9, Y(33), 1, A);
  }
}

// ---- headgear (drawn over the head) ----
function headgear(g, def, hx, hy) {
  const sil = def.silhouette;
  if (sil === 'monkey') { // golden circlet + fur tuft + monkey ears/cheeks
    g.rect(hx - 5, hy - 6, 11, 2, A, false);
    g.disc(hx, hy - 6, 2, A);
    g.tri(hx - 2, hy - 6, hx + 1, hy - 11, hx + 4, hy - 6, E1, false);
    g.disc(hx - 7, hy - 2, 2, E1); g.disc(hx + 8, hy - 2, 2, E1); // round ears
    g.disc(hx - 6, hy + 2, 2, E1, false); g.disc(hx + 7, hy + 2, 2, E1, false); // fur cheeks
    g.disc(hx - 6, hy + 2, 1, SKL, false); g.disc(hx + 7, hy + 2, 1, SKL, false);
  } else if (sil === 'drums') { // wild spiked hair + headband
    g.disc(hx - 1, hy - 4, 4, E2);
    g.tri(hx - 5, hy - 5, hx - 2, hy - 12, hx + 1, hy - 5, E2, false);
    g.tri(hx + 1, hy - 6, hx + 4, hy - 13, hx + 7, hy - 5, E2, false);
    g.tri(hx - 7, hy - 4, hx - 9, hy - 10, hx - 4, hy - 4, E2, false);
    g.rect(hx - 5, hy - 5, 11, 2, A, false);
  } else if (sil === 'hammer') { // winged helm + thick red beard + moustache
    g.rect(hx - 5, hy - 6, 11, 3, E1, false);
    g.tri(hx - 5, hy - 5, hx - 10, hy - 9, hx - 5, hy - 2, E2, false);
    g.tri(hx + 6, hy - 5, hx + 11, hy - 9, hx + 6, hy - 2, E2, false);
    g.tri(hx - 4, hy + 2, hx + 6, hy + 2, hx + 1, hy + 13, A, false);
    g.line(hx - 3, hy + 2, hx + 5, hy + 2, 1, O, false); // moustache
    g.line(hx - 1, hy + 7, hx + 3, hy + 7, 1, O, false); // beard split
  } else if (sil === 'spear') { // crested helm + cheek guards
    g.tri(hx - 5, hy - 3, hx + 1, hy - 12, hx + 7, hy - 3, S, false);
    g.tri(hx + 1, hy - 12, hx + 5, hy - 18, hx + 6, hy - 11, A, false);
    g.disc(hx + 5, hy - 18, 1, E1);
    g.tri(hx - 1, hy - 12, hx + 3, hy - 19, hx + 4, hy - 11, A, false);
    g.rect(hx - 8, hy - 2, 2, 6, S, false); g.rect(hx + 7, hy - 2, 2, 6, S, false);
  } else if (sil === 'jackal') { // tall ears + long pointed snout + gold collar
    g.tri(hx - 4, hy - 6, hx - 7, hy - 15, hx - 1, hy - 7, B, false);
    g.tri(hx + 3, hy - 6, hx + 7, hy - 15, hx + 6, hy - 6, B, false);
    g.tri(hx - 5, hy - 6, hx - 6, hy - 12, hx - 2, hy - 7, E1, false);
    g.tri(hx + 4, hy - 1, hx + 14, hy + 1, hx + 4, hy + 4, B, false);
    g.disc(hx + 13, hy + 1, 1, A);
    g.line(hx + 6, hy + 1, hx + 13, hy + 1, 1, O, false); // snout ridge
    g.rect(hx - 5, hy + 5, 10, 2, A, false);
  } else if (sil === 'wings') { // tall sharp wayang crown + iron jaw guard
    g.tri(hx - 4, hy - 5, hx - 1, hy - 11, hx + 2, hy - 5, A, false);
    g.tri(hx + 1, hy - 5, hx + 4, hy - 11, hx + 6, hy - 5, A, false);
    g.tri(hx - 1, hy - 5, hx + 1, hy - 14, hx + 3, hy - 5, A, false);
    g.disc(hx + 1, hy - 14, 1, A, false);
    g.rect(hx - 3, hy + 3, 8, 2, S, false);
  } else if (sil === 'baal') { // great bull horns + beard
    g.rect(hx - 5, hy - 6, 11, 2, E1, false);
    g.tri(hx - 5, hy - 5, hx - 13, hy - 13, hx - 2, hy - 5, E2, false);
    g.tri(hx + 6, hy - 5, hx + 14, hy - 13, hx + 3, hy - 5, E2, false);
    g.tri(hx - 6, hy - 5, hx - 11, hy - 10, hx - 3, hy - 5, E2, false);
    g.tri(hx + 7, hy - 5, hx + 12, hy - 10, hx + 4, hy - 5, E2, false);
    g.tri(hx - 3, hy + 2, hx + 5, hy + 2, hx + 1, hy + 9, E1, false);
  } else if (sil === 'chammo') { // headband + topknot under the hat brim
    g.rect(hx - 5, hy - 5, 11, 2, A, false);
    g.disc(hx, hy - 6, 2, B, false);
  } else if (sil === 'kanaloa') { // coral crown + head scales + tentacle fringe
    g.tri(hx - 4, hy - 5, hx - 1, hy - 10, hx + 2, hy - 5, A, false);
    g.tri(hx + 2, hy - 5, hx + 5, hy - 10, hx + 7, hy - 5, A, false);
    g.disc(hx - 3, hy - 3, 1, E1, false); g.disc(hx + 4, hy - 3, 1, E1, false);
    g.disc(hx, hy - 5, 1, E1, false);
    g.line(hx - 6, hy + 1, hx - 7, hy + 5, 1, E1, false);
    g.line(hx + 7, hy + 1, hx + 8, hy + 5, 1, E1, false);
  } else if (sil === 'xaman') { // glowing jaguar-star mask + ears
    g.rect(hx - 4, hy - 4, 11, 6, S, false);
    g.disc(hx + 4, hy - 1, 1, A);
    g.tri(hx - 4, hy - 5, hx - 6, hy - 10, hx - 1, hy - 5, E2, false);
    g.tri(hx + 5, hy - 5, hx + 7, hy - 10, hx + 2, hy - 5, E2, false);
    g.disc(hx - 1, hy - 7, 1, A, false); g.disc(hx + 5, hy - 8, 1, A, false);
    g.line(hx - 4, hy + 3, hx + 6, hy + 3, 1, A, false); // mask glow rim
  } else if (sil === 'poseidon') { // coral crown + long white beard + sea foam
    g.tri(hx - 4, hy - 5, hx - 1, hy - 10, hx + 2, hy - 5, A, false);
    g.tri(hx + 1, hy - 5, hx + 4, hy - 10, hx + 6, hy - 5, A, false);
    g.tri(hx - 5, hy + 1, hx + 7, hy + 1, hx + 1, hy + 14, E2, false);
    g.line(hx - 2, hy + 6, hx + 4, hy + 6, 1, O, false);
    g.line(hx - 1, hy + 10, hx + 3, hy + 10, 1, O, false);
    g.disc(hx - 7, hy - 3, 1, W, false); g.disc(hx + 8, hy - 4, 1, W, false);
  } else if (sil === 'mamiwata') { // serpent-wave crown + serpent coils
    g.tri(hx - 5, hy - 3, hx - 1, hy - 10, hx + 2, hy - 2, E1, false);
    g.tri(hx + 1, hy - 4, hx + 5, hy - 10, hx + 7, hy - 3, E1, false);
    g.disc(hx + 2, hy - 7, 1, A);
    g.disc(hx - 2, hy - 8, 1, E2, false); g.disc(hx + 6, hy - 8, 1, E2, false);
    g.disc(hx - 7, hy + 1, 1, E1, false); // wave curl at the temple
  }
}

// ---- signature weapon in the front hand ----
function weapon(g, def, hx, hy, ext, time) {
  const sil = def.silhouette;
  if (sil === 'monkey' || sil === 'baal') { // staff / thunder club (long, shouldered)
    g.line(hx - 4, hy + 9, hx + 11, hy - 13 - Math.round(ext * 3), 2, A);
    g.disc(hx + 11, hy - 13 - Math.round(ext * 3), 2, A);
    g.disc(hx + 11, hy - 13 - Math.round(ext * 3), 1, W, false);
  } else if (sil === 'hammer') { // great war hammer (heavy mould: bigger head)
    g.line(hx, hy + 4, hx + 6, hy - 9, 2, E2);
    g.rect(hx + 1, hy - 14, 11, 6, E1);
    g.rect(hx + 1, hy - 14, 11, 1, A, false);
    g.disc(hx + 6, hy - 11, 1, A, false);
  } else if (sil === 'spear') { // spear + aegis shield on the back arm
    g.line(hx - 6, hy + 11, hx + 13, hy - 12, 2, E2);
    g.tri(hx + 13, hy - 12, hx + 18, hy - 7, hx + 12, hy - 5, A, false);
    g.disc(hx + 15, hy - 9, 1, W, false);
    g.disc(13, 27, 5, S);
    g.disc(13, 27, 2, A, false);
  } else if (sil === 'jackal') { // was-sceptre
    g.line(hx - 3, hy + 9, hx + 8, hy - 11, 2, A);
    g.disc(hx + 8, hy - 11, 2, A);
    g.rect(hx + 7, hy - 15, 3, 3, S, false);
  } else if (sil === 'chammo') { // ribbon fan
    const wv = Math.sin(time * 0.15) > 0 ? 1 : -1;
    g.line(hx, hy, hx + 13, hy - 3 + wv, 1, A, false);
    g.line(hx, hy + 1, hx + 11, hy + wv, 1, W, false);
    g.disc(hx + 13, hy - 3 + wv, 1, A);
  } else if (sil === 'xaman') { // star staff
    g.line(hx - 3, hy + 8, hx + 6, hy - 9, 2, E2);
    g.disc(hx + 6, hy - 9, 2, A);
    g.disc(hx + 6, hy - 9, 1, W, false);
  } else if (sil === 'kanaloa') { // tentacle whip
    const wv = Math.sin(time * 0.2) > 0 ? 1 : -1;
    g.line(hx, hy, hx + 11, hy + 3 + wv, 2, E1);
    g.disc(hx + 11, hy + 3 + wv, 1, A);
  } else if (sil === 'poseidon') { // great trident: thick shaft + three prongs
    g.line(hx - 4, hy + 10, hx + 7, hy - 11, 3, A);
    g.tri(hx + 7, hy - 11, hx + 12, hy - 6, hx + 9, hy - 4, A, false);
    g.tri(hx + 5, hy - 12, hx + 9, hy - 8, hx + 7, hy - 6, A, false);
    g.tri(hx + 10, hy - 9, hx + 14, hy - 5, hx + 12, hy - 3, A, false);
    g.disc(hx + 9, hy - 8, 1, W, false);
  } else if (sil === 'mamiwata') { // round mirror, serpent-green rim
    g.disc(hx + 5, hy - 2, 5, O, false);
    g.disc(hx + 5, hy - 2, 4, W, false);
    g.ring(hx + 5, hy - 2, 4, 4, E1);
    g.disc(hx + 3, hy - 4, 2, W, false);
    g.disc(hx + 5, hy - 2, 1, A);
  } else if (sil === 'drums') { // drumstick
    g.line(hx - 2, hy + 6, hx + 5, hy - 7, 1, A, false);
    g.disc(hx + 5, hy - 7, 2, A);
  } else if (sil === 'wings') { // iron knuckle-blade
    g.line(hx - 2, hy + 5, hx + 7, hy - 8, 2, E1);
    g.tri(hx + 7, hy - 8, hx + 11, hy - 4, hx + 8, hy - 2, A, false);
  }
}

// ---- down / KO: lying flat, X eyes, dust, dropped weapon ----
function drawLying(g, def, ko, time) {
  // REV7: the downed body keeps its mould width (heavy sprawls wide).
  const bt = bodyTypeFor(def);
  const bw = bt === 'heavy' ? 30 : bt === 'female' ? 22 : 26;
  const bx = bt === 'heavy' ? 5 : bt === 'female' ? 9 : 7;
  // Dust puffs ringing the landed body.
  g.disc(6, 44, 2, B, false); g.disc(34, 45, 2, B, false);
  g.disc(20, 46, 1, B, false); g.disc(12, 46, 1, B, false);
  // Body, shaded underside, belt.
  g.rect(bx, 40, bw, 7, M);
  g.rect(bx, 44, bw, 3, MD, false);
  g.rect(bx + Math.round(bw / 2) - 1, 40, 3, 7, S, false);
  // Legs stretched out, one bent; boots.
  g.rect(1, 41, 7, 3, SD, false);
  g.rect(1, 38, 6, 3, SD, false);
  g.disc(1, 44, 2, B, false);
  // Head to the side.
  g.disc(36, 42, 6, SK);
  if (ko) { // X eyes
    g.line(37, 40, 40, 43, 1, O, false);
    g.line(40, 40, 37, 43, 1, O, false);
  } else { // shut eyes
    g.line(37, 41, 40, 41, 1, O, false);
  }
  g.line(37, 45, 40, 45, 1, O, false); // mouth
  // One arm flung up, the other outstretched.
  g.line(28, 42, 32, 34, 2, SK);
  g.line(10, 42, 4, 44, 2, SKD);
  if (ko) { // dizzy stars circling the KO'd head
    for (let k = 0; k < 3; k += 1) {
      const a = time * 0.08 + k * 2.1;
      g.disc(Math.round(36 + Math.cos(a) * 8), Math.round(42 + Math.sin(a) * 4 - 6), 1, A, false);
    }
  }
  // Dropped signature weapon beside the body.
  g.line(14, 38, 17, 33, 1, A, false);
  g.disc(17, 33, 1, A);
}

// ---- main bake: definition + pose -> pixel grid ----
export function bakeFighter(def, f, time) {
  const colors = paletteFor(def);
  const g = new Grid(GRID_W, GRID_H);
  const p = poseFor(f, time);
  const st = f.state;
  if ((st === 'down' || st === 'ko') && f.onGround) {
    drawLying(g, def, st === 'ko', time);
    return { grid: g, colors, pose: p };
  }
  // Crouch-aware vertical mapping: feet stay planted at y=47.
  const Y = (y) => Math.round(47 - (47 - y) * p.crouch) - p.bob;
  const lean = Math.round(p.lean);
  const shoulderY = Y(19);
  const hipY = Y(33);
  const headCX = 20 + Math.round(p.lean * 0.8);
  const headCY = Y(9);

  // Super aura ring behind the body.
  const superKind = p.atkKind === 'super' || p.atkKind === 'superStorm'
    || p.atkKind === 'superSlam' || p.atkKind === 'superTeleport';
  if (f.superFx || superKind) g.ring(20, 24, 17, 22, A);

  silhouetteExtras(g, def, p, Y, time);

  // Windup telegraph: anticipation lines fanning behind + dust at the feet.
  if (p.atkPhase === 'windup') {
    g.line(14, shoulderY + 2, 8, shoulderY - 5, 1, A, false);
    g.line(14, shoulderY + 5, 6, shoulderY + 1, 1, A, false);
    g.disc(16, 45, 1, B, false);
  }

  // ---- REV7 mould body (visual only, same 40x48 grid, same hitbox) ----
  const bt = bodyTypeFor(def);
  const heavy = bt === 'heavy';
  const slender = bt === 'female';
  const legW = heavy ? 4 : slender ? 2 : 3;
  const armW = heavy ? 3 : 2;
  const headRX = heavy ? 8 : slender ? 6 : 7;
  const headRY = heavy ? 8 : slender ? 7 : 8;

  // ---- legs (back, then front) ----
  const leg = (hipX, kneeX, footX, lift, col) => {
    const fy = 47 - Math.round(lift);
    g.line(hipX, hipY, kneeX, Math.round((hipY + fy) / 2), legW, col);
    g.line(kneeX, Math.round((hipY + fy) / 2), footX, fy, legW, col);
    g.rect(footX - 1, fy - 2, legW + 2, 3, B, false); // boot
    g.rect(footX, fy - 2, 2, 1, W, false); // boot shine
  };
  leg(18 + Math.round(lean * 0.3), 16 + Math.round(p.legB * 0.4), 18 + Math.round(p.legB), p.liftB, SD);
  leg(22 + Math.round(lean * 0.3), 24 + Math.round(p.legF * 0.4), 22 + Math.round(p.legF), p.liftF, S);

  // ---- torso: outline, shaded body, highlight, belt, chest detail ----
  // Heavy: 20 wide + square shoulder pads. Slender: 10 wide + hip flare.
  const torsoX = (heavy ? 10 : slender ? 15 : 13) + Math.round(lean * 0.5);
  const torsoW = heavy ? 20 : slender ? 10 : 14;
  const torsoH = hipY - shoulderY + 2;
  g.rect(torsoX, shoulderY, torsoW, torsoH, M);
  g.rect(torsoX, shoulderY, 5, torsoH, MD, false); // shadowed back half
  g.rect(torsoX + torsoW - 2, shoulderY + 1, 2, torsoH - 2, ML, false); // lit front edge
  g.rect(torsoX + 1, shoulderY, torsoW - 2, 1, ML, false); // hard cel highlight
  if (heavy) { // square muscle shoulder pads
    g.rect(torsoX - 2, shoulderY - 2, 6, 5, S);
    g.rect(torsoX + torsoW - 4, shoulderY - 2, 6, 5, S);
    g.disc(torsoX + 1, shoulderY, 1, A, false);
    g.disc(torsoX + torsoW - 1, shoulderY, 1, A, false);
  }
  if (slender) g.rect(torsoX - 2, hipY - 4, torsoW + 4, 4, S, false); // sash / hip flare
  // Very dark mains vanish on the night stage: accent rim on the front edge.
  const main = def.colors.main;
  const mainLum = ((main >> 16) & 0xff) + ((main >> 8) & 0xff) + (main & 0xff);
  if (mainLum < 110) g.line(torsoX + torsoW - 1, shoulderY + 2, torsoX + torsoW - 1, shoulderY + torsoH - 2, 1, A, false);
  g.line(torsoX + 5, shoulderY + Math.round(torsoH * 0.45), torsoX + 9, shoulderY + Math.round(torsoH * 0.45), 1, MD, false); // muscle line
  g.rect(torsoX - 1, hipY - 1, torsoW + 2, 3, S, false); // belt / sash
  g.rect(torsoX + 6, hipY - 1, 3, 3, A, false); // buckle
  // Chest emblem per fighter.
  if (def.silhouette === 'hammer') {
    g.rect(torsoX + 4, shoulderY + 2, 6, 3, E1, false);
    g.disc(torsoX + 7, shoulderY + 3, 1, A, false);
  } else if (def.silhouette === 'spear') {
    g.disc(torsoX + 7, shoulderY + 6, 2, A, false);
    g.disc(torsoX + 7, shoulderY + 6, 1, S, false);
  } else if (def.silhouette === 'wings') {
    g.rect(torsoX + 3, shoulderY + 2, 9, 7, S, false);
    g.line(torsoX + 4, shoulderY + 3, torsoX + 10, shoulderY + 3, 1, A, false);
  } else if (def.silhouette === 'kanaloa') {
    g.ell(torsoX + 7, shoulderY + 6, 4, 4, E2, false);
  } else if (def.silhouette === 'baal') {
    g.line(torsoX + 2, shoulderY + 1, torsoX + 11, shoulderY + 8, 1, A, false);
  } else if (def.silhouette === 'mamiwata') {
    g.disc(torsoX + 4, shoulderY + 7, 1, E2, false);
    g.disc(torsoX + 7, shoulderY + 8, 1, E2, false);
    g.disc(torsoX + 10, shoulderY + 7, 1, E2, false);
  }

  // ---- head: thick outline, cel-shaded chibi head, face, headgear ----
  g.ell(headCX, headCY, headRX, headRY, SK); // chibi head, outlined (mould-sized)
  g.ell(headCX - 3, headCY - 4, 3, 2, SKL, false); // cel highlight
  g.ell(headCX, headCY + 5, 5, 2, SKD, false); // jaw shadow
  // Face: one eye looking toward the opponent, brow, mouth.
  if (p.launched) { // shut eyes when thrown
    g.line(headCX + 1, headCY - 1, headCX + 5, headCY - 1, 1, O, false);
  } else {
    g.rect(headCX + 2, headCY - 1, 3, 2, W, false);
    g.rect(headCX + 3, headCY - 1, 1, 2, O, false);
    g.set(headCX + 4, headCY - 1, W);
    g.line(headCX - 1, headCY - 3, headCX + 5, headCY - 2, 1, O, false);
  }
  g.line(headCX + 1, headCY + 4, headCX + 4, headCY + 4, 1, O, false);
  headgear(g, def, headCX, headCY);

  // ---- arms + signature weapon ----
  const armY = shoulderY + 1;
  const reach = p.armReach;
  const handX = Math.round(24 + reach * 11 + lean * 0.4);
  const handY = Math.round(21 + p.armLift * 0.55 - reach * 2);
  const elbowFX = Math.round(23 + reach * 4);
  const elbowFY = Math.round(23 + p.armLift * 0.25);
  // Back arm (darker skin).
  g.line(19 + Math.round(lean * 0.4), armY, 15 + Math.round(p.armBack), armY + 4, armW, SKD);
  g.line(15 + Math.round(p.armBack), armY + 4, 13 + Math.round(p.armBack), armY + 7, armW, SKD);
  g.disc(13 + Math.round(p.armBack), armY + 7, 2, SKD);
  if (p.castGlow) { // casting glow at the front hand
    g.disc(handX, handY, 4, A, false);
    g.disc(handX, handY, 1, W, false);
  }
  if (p.spin) g.ring(20, shoulderY + 4, 18, 7, A); // multihit spin blur
  // Front arm.
  g.line(21 + Math.round(lean * 0.4), armY, elbowFX, elbowFY, armW, SK);
  g.line(elbowFX, elbowFY, handX, handY, armW, SK);
  g.disc(handX, handY, 2, SK);
  // Snappy active frames: speed streaks trailing the striking hand.
  if (p.atkPhase === 'active' && p.atkKind !== 'projectile' && p.atkKind !== 'storm' && p.atkKind !== 'superStorm') {
    g.line(handX - 8, handY + 2, handX - 2, handY + 1, 1, A, false);
    g.line(handX - 8, handY - 1, handX - 2, handY - 2, 1, A, false);
  }
  weapon(g, def, handX, handY, reach, time);

  // Block: guard wall in front + forearms crossed.
  if (st === 'block' || f.blocking || st === 'blockstun') {
    g.rect(30, shoulderY - 1, 4, hipY - shoulderY + 6, S);
    g.line(33, shoulderY, 33, hipY + 4, 1, A, false);
    g.line(21, armY + 1, 28, armY - 3, 2, SK);
    g.line(21, armY + 4, 28, armY + 7, 2, SKD);
    if (st === 'blockstun') g.disc(32, shoulderY + 1, 1, W, false); // block spark
  }
  if (f.countering) g.ring(20, 24, 15, 20, A); // counter stance glow
  if (f.armor > 0) { // armor shimmer frame
    g.line(12, 2, 29, 2, 1, A, false);
    g.line(12, 46, 29, 46, 1, A, false);
    g.line(12, 2, 12, 46, 1, A, false);
    g.line(29, 2, 29, 46, 1, A, false);
  }
  if (f.stance) { // Baal stance marker above the head
    g.tri(headCX - 2, headCY - 12, headCX + 2, headCY - 12, headCX, headCY - 16,
      f.stance === 'storm' ? A : E1, false);
  }
  return { grid: g, colors, pose: p };
}

// ---- portrait bust bake (28x28, backdrop + shoulders + head + headgear) ----
export function bakePortrait(def, selected = false) {
  const colors = paletteFor(def);
  const g = new Grid(BUST_W, BUST_H);
  const sil = def.silhouette;
  // Backdrop: dark panel + diagonal main-colour band + accent corner.
  g.rect(0, 0, 28, 28, DK, false);
  g.tri(0, 28, 15, 28, 28, 12, M, false);
  g.tri(28, 12, 28, 28, 15, 28, M, false);
  g.tri(0, 0, 6, 0, 0, 6, A, false);
  const bt = bodyTypeFor(def);
  const heavy = bt === 'heavy';
  const slender = bt === 'female';
  // REV7 LOCK (portrait = sprite, satu sumber kebenaran): the same
  // silhouetteExtras() that dresses the in-game sprite dresses the bust —
  // 48-grid coords scaled to the 28-grid (x0.58), lean -6 recentres the
  // wide-brim hat / cloak on the bust's head centre (14, not 20).
  const Yp = (y) => Math.round(y * 0.58);
  silhouetteExtras(g, def, { lean: -6 }, Yp, 0);
  // Shoulders / costume, shade + highlight + trim + medallion (mould width).
  const shX = heavy ? 1 : slender ? 6 : 3;
  const shW = heavy ? 26 : slender ? 16 : 22;
  g.rect(shX, 17, shW, 11, M);
  g.rect(shX, 17, heavy ? 7 : slender ? 4 : 6, 11, MD, false);
  g.rect(shX + shW - (heavy ? 7 : slender ? 4 : 6), 17, heavy ? 7 : slender ? 4 : 6, 11, ML, false);
  g.rect(shX, 17, shW, 2, S, false);
  g.disc(14, 22, 2, A, false);
  // Neck + head + cel highlight + jaw shadow (mould-sized head).
  const hr = heavy ? 8 : slender ? 6 : 7;
  g.rect(12, 14, 4, 4, SK, false);
  g.disc(14, 10, hr, SK); // round chibi head, outlined
  g.ell(11, 7, 3, 2, SKL, false);
  g.ell(14, 15, 5, 2, SKD, false);
  if (heavy) g.rect(11, 14, 6, 3, SK, false); // square jaw
  if (slender) { // long hair framing the face, same colour as the sprite's
    const hair = HAIR[sil] ?? B;
    g.rect(14 - hr - 2, 8, 3, 12, hair, false);
    g.rect(14 + hr - 1, 8, 3, 12, hair, false);
  }
  // FIX7 (portrait-only): Kanaloa's shoulder shell redrawn AFTER shoulders
  // + head. silhouetteExtras() runs before them (back layer), so its shell
  // ell(13, Y(26)) lands dead-centre of the bust and is buried entirely
  // under the head disc + shoulders rect (portrait E14 was 0 px vs 53 in
  // the sprite). Redrawn here on the left shoulder, with the same teal
  // groove the sprite's shell carries. Sprite path untouched.
  if (sil === 'kanaloa') {
    g.ell(8, 20, 4, 5, E2);
    g.line(5, 20, 11, 20, 1, E1, false);
  }
  // Eyes + brows + mouth (positions follow the mould head radius).
  const eyeX1 = 14 - hr + 2, eyeX2 = 14 + hr - 5;
  for (const ex of [eyeX1, eyeX2]) {
    g.rect(ex, 9, 3, 2, W, false);
    g.rect(ex + 1, 9, 1, 2, O, false);
    g.set(ex + 2, 9, W);
  }
  g.line(eyeX1 - 1, 7, eyeX1 + 2, 8, 1, O, false);
  g.line(eyeX2, 8, eyeX2 + 3, 7, 1, O, false);
  g.line(13, 13, 16, 13, 1, O, false);
  // REV7 LOCK: headgear + signature weapon come from the SAME functions
  // the in-game sprite uses — headgear(g, def, 14, 10) at the bust's head
  // centre, weapon held at the bust's side. No duplicated head logic.
  headgear(g, def, 14, 10);
  weapon(g, def, 20, 18, 0, 0);
  // Panel outline; selected busts get the gold frame.
  g.rect(0, 0, 28, 1, selected ? A : O, false);
  g.rect(0, 27, 28, 1, selected ? A : O, false);
  g.rect(0, 0, 1, 28, selected ? A : O, false);
  g.rect(27, 0, 1, 28, selected ? A : O, false);
  return { grid: g, colors, pose: null };
}

// ---- render a baked grid through a Phaser Graphics object ----
// Run-length grouped fillRect calls: each grid cell becomes one crisp
// pixel square of size px (px+0.6 overlap kills hairline gaps from float
// rounding). originGX/originGY = the grid cell that sits at local (0,0).
export function renderGrid(g, baked, px, originGX, originGY, opts = {}) {
  const { grid, colors } = baked;
  const alpha = opts.alpha ?? 1;
  const ox = opts.ox ?? 0;
  const oy = opts.oy ?? 0;
  for (let y = 0; y < grid.h; y += 1) {
    let x = 0;
    while (x < grid.w) {
      const v = grid.c[y * grid.w + x];
      if (!v) { x += 1; continue; }
      let x2 = x + 1;
      while (x2 < grid.w && grid.c[y * grid.w + x2] === v) x2 += 1;
      // A tint (hit flash / ghost) recolours the body but NEVER the
      // outline: a fully white silhouette would read as a formless blob.
      // Outline cells (palette index 1) always keep their own colour.
      g.fillStyle(v === 1 ? colors[1] : (opts.tint ?? colors[v]), alpha);
      g.fillRect((x - originGX) * px + ox, (y - originGY) * px + oy, (x2 - x) * px + 0.6, px + 0.6);
      x = x2;
    }
  }
}

// ---- offscreen-canvas baking (3x-4x, smoothing off) ----
// Same grids, same source of truth — ready for textures.addCanvas the
// moment a scene-level hook exists. Returns null outside a browser.
export function gridToCanvas(baked, scale = 3) {
  if (typeof document === 'undefined') return null;
  const { grid, colors } = baked;
  const cv = document.createElement('canvas');
  cv.width = grid.w * scale;
  cv.height = grid.h * scale;
  const ctx = cv.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  for (let y = 0; y < grid.h; y += 1) {
    for (let x = 0; x < grid.w; x += 1) {
      const v = grid.c[y * grid.w + x];
      if (!v) continue;
      ctx.fillStyle = css(colors[v]);
      ctx.fillRect(x * scale, y * scale, scale, scale);
    }
  }
  return cv;
}

export function bakeSpriteCanvas(def, f, time, scale = 3) {
  return gridToCanvas(bakeFighter(def, f, time), scale);
}

export function bakePortraitCanvas(def, scale = 3, selected = false) {
  return gridToCanvas(bakePortrait(def, selected), scale);
}

// Opt-in texture registration for a future scene hook (NOT called by
// art.js today — scenes are off-limits to this branch). Registers one
// Phaser texture per fighter x state (idle / walk / punch / heavy /
// special / block / hurt / down / ko) plus one portrait bust per fighter.
// Returns the number of textures registered (0 when no texture manager).
const BAKE_STATES = [
  { key: 'idle', state: 'idle', onGround: true },
  { key: 'walk', state: 'walk', onGround: true, walkPhase: 1.2 },
  { key: 'punch', state: 'attack', onGround: true, attack: { kind: 'strike', startup: 4, active: 2, recovery: 6 }, attackT: 4 },
  { key: 'heavy', state: 'attack', onGround: true, attack: { kind: 'strike', startup: 8, active: 3, recovery: 10 }, attackT: 8 },
  { key: 'special', state: 'attack', onGround: true, attack: { kind: 'projectile', startup: 12, active: 2, recovery: 16 }, attackT: 12 },
  { key: 'block', state: 'block', onGround: true, blocking: true },
  { key: 'hurt', state: 'hitstun', onGround: true, stateT: 0 },
  { key: 'down', state: 'down', onGround: true },
  { key: 'ko', state: 'ko', onGround: true },
];

export function registerBakedTextures(scene, scale = 3) {
  if (!scene || !scene.textures || typeof scene.textures.addCanvas !== 'function') return 0;
  let n = 0;
  for (const def of FIGHTERS) {
    for (const s of BAKE_STATES) {
      const f = {
        def, x: 0, state: s.state, stateT: s.stateT ?? 99, flash: 0,
        onGround: s.onGround, vy: 0, walkPhase: s.walkPhase ?? 0,
        attack: s.attack ?? null, attackT: s.attackT ?? 0,
        blocking: s.blocking ?? false, countering: false, armor: 0, stance: null,
      };
      const cv = bakeSpriteCanvas(def, f, 0, scale);
      if (cv) { scene.textures.addCanvas(`pb-${def.id}-${s.key}`, cv); n += 1; }
    }
    const pcv = bakePortraitCanvas(def, scale);
    if (pcv) { scene.textures.addCanvas(`pb-${def.id}-bust`, pcv); n += 1; }
  }
  return n; // 12 fighters x 9 states + 12 busts = 120
}
