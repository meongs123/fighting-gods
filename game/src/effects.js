// FIGHTING GODS — hit / block / super / KO effects (KOF-max upgrade).
// All helpers draw into a Phaser Graphics object (or drive a scene tween /
// flash rect) and are called ONLY from real rules events in scenes/fight.js
// — never painted on for a screenshot. All procedural, no image files.
import { ARENA } from './fighters.js';

// Deterministic per-spark hash in [0, 1): debris flies the same way every
// frame of one spark's life, so a frozen screenshot frame stays coherent.
function hash01(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

// ---- guard arc: persistent block marker while a fighter holds block ----
// Drawn EVERY frame from the fighter's real 'block' state — not from a
// spark event — so a held block always reads in a still: a shimmering blue
// shield bubble on the defender's front, with a bright leading edge and
// rising motes. The 10-frame block spark stays as the impact marker; this
// is the hold marker. f: match fighter (x, y = feet, facing ±1).
export function drawGuardArc(fx, f, time) {
  const cx = f.x + f.facing * 22;
  const cy = f.y - 58;
  const rx = 34;
  const ry = 52;
  const shimmer = 0.55 + 0.25 * Math.sin(time * 0.02 + f.x * 0.05);
  // Soft shield fill.
  fx.fillStyle(0x7fd4ff, 0.10 + 0.06 * shimmer);
  fx.fillEllipse(cx, cy, rx * 2, ry * 2);
  // Shield outline + inner echo.
  fx.lineStyle(3, 0x7fd4ff, 0.75 * shimmer + 0.2);
  fx.strokeEllipse(cx, cy, rx * 2, ry * 2);
  fx.lineStyle(1, 0xbfe8ff, 0.6 * shimmer);
  fx.strokeEllipse(cx, cy, (rx - 7) * 2, (ry - 9) * 2);
  // Bright leading edge on the defender's front (the side the hit comes from).
  const ex = cx + f.facing * rx;
  fx.lineStyle(4, 0xffffff, 0.7 * shimmer + 0.25);
  fx.lineBetween(ex, cy - ry * 0.72, ex, cy + ry * 0.72);
  // Rising motes inside the shield.
  for (let k = 0; k < 3; k += 1) {
    const ph = (time * 0.0016 + k * 0.33) % 1;
    const mx = cx + (hash01(f.x + k * 17) - 0.5) * rx * 1.2;
    const my = cy + ry * 0.6 - ph * ry * 1.2;
    fx.fillStyle(0xbfe8ff, (1 - ph) * 0.8);
    fx.fillCircle(mx, my, 2);
  }
}

// ---- weapon trail: fading slash streaks behind the striking limb ----
// Drawn ONLY while the fighter is in a real 'attack' state (called from
// the fight scene's fx pass, gated on f.state === 'attack'). The trail
// follows the attack's progress: it grows through startup, is brightest
// on active frames, and fades in recovery. f: match fighter (x, y = feet,
// facing ±1, attack { startup, active, recovery, range }, attackT).
export function drawWeaponTrail(fx, f, time) {
  const a = f.attack;
  if (!a || !a.range || a.range >= 900) return; // full-screen supers skip
  const total = a.startup + a.active + a.recovery;
  const t = Math.max(0, Math.min(1, f.attackT / Math.max(1, total)));
  const active = f.attackT >= a.startup && f.attackT < a.startup + a.active;
  const alpha = active ? 0.85 : 0.35 + 0.3 * Math.sin(t * Math.PI);
  const reach = Math.min(a.range, 220);
  const hx = f.x + f.facing * 20; // hand / weapon origin
  const hy = f.y - 62;
  const tipX = f.x + f.facing * (20 + reach);
  const tipY = hy - 18 - t * 10;
  // 3 ghost slashes trailing the strike, older = fainter + shorter.
  // KOF-polish: strokes thickened (5→8 outer, 2→3 inner) + brighter core
  // so the slash arc reads at a glance in a still, not just in motion.
  for (let k = 0; k < 3; k += 1) {
    const lag = k * 0.12;
    const p = Math.max(0, t - lag);
    const px = hx + (tipX - hx) * p;
    const py = hy + (tipY - hy) * p;
    const w = (1 - k * 0.28) * (active ? 1 : 0.7);
    fx.lineStyle(Math.max(1, 8 * w), k === 0 ? 0xffffff : 0xffd94a, alpha * (1 - k * 0.3));
    fx.lineBetween(hx, hy + k * 4, px, py + k * 4);
    fx.lineStyle(Math.max(1, 3 * w), 0xfff6a8, alpha * 0.7 * (1 - k * 0.3));
    fx.lineBetween(hx, hy - 8 + k * 4, px, py - 8 + k * 4);
  }
  // Impact glint at the tip on active frames.
  if (active) {
    fx.fillStyle(0xffffff, 0.9);
    fx.fillCircle(tipX, tipY, 6);
    fx.fillStyle(0xffd94a, 0.8);
    fx.fillCircle(tipX, tipY, 10);
    void time;
  }
}

// ---- hit spark: multi-ray star + glow ring + flying debris ----
// spark: { x, y, t, life, big, color, seed }
export function drawHitSpark(fx, s) {
  const a = 1 - s.t / s.life;
  const r = 6 + s.t * (s.big ? 2.6 : 1.5);
  // Glow ring, expanding. KOF-polish: thicker + brighter (4→6 big, 3→4).
  fx.lineStyle(s.big ? 6 : 4, s.color, a * 0.9);
  fx.strokeCircle(s.x, s.y, r * 0.9);
  // Second, faster outer ring on big hits (A2: hit burst reads harder).
  if (s.big) {
    fx.lineStyle(3, 0xffffff, a * 0.7);
    fx.strokeCircle(s.x, s.y, r * 1.5);
  }
  // Multi-ray star: 8 rays for a big hit, 6 otherwise.
  const rays = s.big ? 8 : 6;
  fx.lineStyle(s.big ? 6 : 4, s.color, a);
  for (let k = 0; k < rays; k += 1) {
    const ang = (k / rays) * Math.PI * 2 + s.t * 0.2;
    const len = r * (k % 2 === 0 ? 1.15 : 0.8);
    fx.lineBetween(s.x, s.y, s.x + Math.cos(ang) * len, s.y + Math.sin(ang) * len);
  }
  // Debris: 9 shards flying outward, slowing as the spark ages.
  const seed = s.seed ?? 0;
  for (let k = 0; k < 9; k += 1) {
    const ang = hash01(seed + k * 13) * Math.PI * 2;
    const speed = 2.2 + hash01(seed + k * 29) * (s.big ? 3.4 : 2.2);
    const d = s.t * speed;
    const dx = s.x + Math.cos(ang) * d;
    const dy = s.y + Math.sin(ang) * d + s.t * s.t * 0.06; // slight gravity
    fx.fillStyle(k % 2 === 0 ? s.color : 0xffffff, a);
    fx.fillCircle(dx, dy, 3.5);
  }
  // White-hot core. KOF-polish: bigger core (6→8 big, 4→5).
  fx.fillStyle(0xffffff, a);
  fx.fillCircle(s.x, s.y, s.big ? 8 : 5);
  fx.fillStyle(s.color, a * 0.7);
  fx.fillCircle(s.x, s.y, s.big ? 4 : 3);
}

// ---- block spark: sharper blue cross + arc + bursting blue debris ----
// A blue burst, not a plain flash, so a successful block reads instantly.
export function drawBlockSpark(fx, s) {
  const a = 1 - s.t / s.life;
  const r = 5 + s.t * 1.8;
  // Expanding blue ring.
  fx.lineStyle(3, 0x7fd4ff, a * 0.9);
  fx.strokeCircle(s.x, s.y, r * 1.1);
  fx.lineStyle(4, 0x7fd4ff, a);
  fx.lineBetween(s.x - r, s.y, s.x + r, s.y);
  fx.lineBetween(s.x, s.y - r, s.x, s.y + r);
  fx.lineStyle(3, 0xffffff, a * 0.9);
  fx.lineBetween(s.x - r * 0.6, s.y - r * 0.6, s.x + r * 0.6, s.y + r * 0.6);
  fx.lineBetween(s.x - r * 0.6, s.y + r * 0.6, s.x + r * 0.6, s.y - r * 0.6);
  // Deflect arc on the defender's side.
  fx.lineStyle(2, 0xbfe8ff, a * 0.8);
  fx.strokeEllipse(s.x, s.y, r * 1.6, r * 1.1);
  // Blue debris shards bursting outward.
  const seed = s.seed ?? 0;
  for (let k = 0; k < 5; k += 1) {
    const ang = hash01(seed + k * 19) * Math.PI * 2;
    const speed = 2 + hash01(seed + k * 23) * 2.4;
    const d = s.t * speed;
    fx.fillStyle(k % 2 === 0 ? 0x7fd4ff : 0xffffff, a);
    fx.fillCircle(s.x + Math.cos(ang) * d, s.y + Math.sin(ang) * d, 2.5);
  }
  fx.fillStyle(0xffffff, a);
  fx.fillCircle(s.x, s.y, 3);
}

// ---- super flash: white flash + gold vignette that fades ----
// vignetteG is a dedicated Graphics object owned by the scene (drawn above
// the fighters, below the HUD text). A2: flash strengthened (0.6 → 0.85
// alpha, longer fade) so a Super firing reads even in a busy frame.
export function superFlash(scene, flashRect, vignetteG) {
  flashRect.setAlpha(0.85);
  scene.tweens.add({ targets: flashRect, alpha: 0, duration: 520 });
  if (!vignetteG) return;
  vignetteG.clear();
  const W = ARENA.width, H = ARENA.height, B = 26;
  vignetteG.fillStyle(0xffd94a, 0.7);
  vignetteG.fillRect(0, 0, W, B);
  vignetteG.fillRect(0, H - B, W, B);
  vignetteG.fillRect(0, 0, B, H);
  vignetteG.fillRect(W - B, 0, B, H);
  vignetteG.fillStyle(0xffd94a, 0.35);
  vignetteG.fillRect(0, B, W, 10);
  vignetteG.fillRect(0, H - B - 10, W, 10);
  scene.tweens.add({ targets: vignetteG, alpha: 0, duration: 800, onComplete: () => vignetteG.clear() });
}

// ---- KO burst: expanding double ring + debris, drawn at the KO spot ----
// burst: { x, y, t, life } — t advances in the scene update (frozen on shots).
export function drawKoBurst(fx, b) {
  const p = Math.min(1, b.t / b.life);
  const a = 1 - p;
  fx.lineStyle(6, 0xffd94a, a);
  fx.strokeCircle(b.x, b.y, 12 + p * 130);
  fx.lineStyle(3, 0xffffff, a * 0.9);
  fx.strokeCircle(b.x, b.y, 8 + p * 90);
  const seed = 777;
  for (let k = 0; k < 10; k += 1) {
    const ang = hash01(seed + k * 17) * Math.PI * 2;
    const speed = 3 + hash01(seed + k * 31) * 5;
    const d = b.t * speed;
    fx.fillStyle(k % 2 === 0 ? 0xffd94a : 0xff5a4a, a);
    fx.fillCircle(b.x + Math.cos(ang) * d, b.y + Math.sin(ang) * d + b.t * b.t * 0.05, 3);
  }
}

// ---- comic combo pop-up: bold outlined floating text ----
// River City Ransom / Double Dragon arcade style: heavy fill, thick dark
// outline, slight tilt, pop-in scale, then float up + fade. Text is a
// Phaser Text object, not Graphics — Graphics cannot draw glyphs.
// spawnComicPop owns the look + the whole life of the pop (pop-in, short
// hold, float up + fade, destroy, then opts.onDone), so the scene only
// decides WHEN one fires (a real hit event with combo >= 2). Draw-only:
// no match state, no input, no hit-stop involvement. Returns the Text,
// or null when the scene cannot add text.
export function comboPopText(combo) {
  return combo >= 3 ? `${combo} COMBO!` : `${combo} HIT!`;
}

export function spawnComicPop(scene, x, y, text, opts = {}) {
  if (!scene || !scene.add || typeof scene.add.text !== 'function') return null;
  const size = opts.size || 30;
  const pop = scene.add.text(x, y, text, {
    fontFamily: 'system-ui, sans-serif',
    fontSize: `${size}px`,
    fontStyle: '900',
    color: opts.color || '#ffd94a',
  }).setOrigin(0.5).setStroke('#1c1430', 12).setDepth(50);
  pop.setShadow(0, 4, '#000000', 6, true, true);
  pop.setRotation(-0.07);
  // Keep the whole line on screen: clamp x by the measured half-width —
  // a long "10 COMBO!" at the wall would otherwise clip at the edge.
  const halfW = pop.width / 2;
  pop.setX(Math.max(halfW + 6, Math.min(ARENA.width - halfW - 6, x)));
  // Frozen stills (opts.frozen): no pop-in, no float/fade — the pop is a
  // static stamp at full size, like the sparks frozen mid-bloom. A pop
  // created in create() with tweens killed mid-flight renders clipped in
  // this scene (verified 30 Nov: its canvas is complete but the frame
  // shows only a middle band); spawning it static, on the first update
  // like the live path does, renders it whole.
  if (opts.frozen) return pop;
  pop.setScale(0.4);
  if (!scene.tweens) {
    if (scene.time) scene.time.delayedCall(850, () => { pop.destroy(); if (opts.onDone) opts.onDone(); });
    return pop;
  }
  scene.tweens.add({ targets: pop, scaleX: 1.15, scaleY: 1.15, duration: 110, ease: 'Back.easeOut' });
  scene.tweens.add({ targets: pop, scaleX: 1, scaleY: 1, duration: 90, delay: 110, ease: 'Quad.easeOut' });
  scene.tweens.add({
    targets: pop, y: y - 34, alpha: 0, duration: 520, delay: 260,
    ease: 'Quad.easeIn', onComplete: () => { pop.destroy(); if (opts.onDone) opts.onDone(); },
  });
  return pop;
}

// ---- small KO! label above the fallen fighter ----
// In addition to the big centred K.O.! splash (untouched): a small red KO!
// that pops just above the downed body while they are down, so the KO reads
// at the fighter, not just at the screen centre. Same comic look, smaller
// type, longer hold (~2 s) to cover the KO slow-mo + round end. Anchored to
// the body (loser.y - 24), NOT standing-head height: the old anchor floated
// ~165 px above the flat-lying corpse (Red Team, bfb210e).
export function spawnKoLabel(scene, x, y, opts = {}) {
  if (!scene || !scene.add || typeof scene.add.text !== 'function') return null;
  const label = scene.add.text(x, y, 'KO!', {
    fontFamily: 'system-ui, sans-serif',
    fontSize: '28px',
    fontStyle: '900',
    color: '#ff5a4a',
  }).setOrigin(0.5).setStroke('#1c1430', 8).setDepth(50);
  label.setShadow(0, 3, '#000000', 6, true, true);
  label.setRotation(-0.06);
  label.setScale(0.4);
  // Same edge clamp as the combo pop (small text, but a wall KO must not clip).
  const halfW = label.width / 2;
  label.setX(Math.max(halfW + 6, Math.min(ARENA.width - halfW - 6, x)));
  if (!scene.tweens) {
    if (scene.time) scene.time.delayedCall(2000, () => { label.destroy(); if (opts.onDone) opts.onDone(); });
    return label;
  }
  scene.tweens.add({ targets: label, scaleX: 1.1, scaleY: 1.1, duration: 120, ease: 'Back.easeOut' });
  scene.tweens.add({ targets: label, scaleX: 1, scaleY: 1, duration: 90, delay: 120 });
  scene.tweens.add({
    targets: label, y: y - 16, alpha: 0, duration: 500, delay: 1500,
    ease: 'Quad.easeIn', onComplete: () => { label.destroy(); if (opts.onDone) opts.onDone(); },
  });
  return label;
}

// ---- super energy column + ground wave ----
// column: { x, t, life } — a glowing vertical beam that grows up from the
// ground at the super's spot, full screen height at its peak.
// wave: { x, t, life } — a blue-white shockwave spreading along the ground.
export function drawEnergyColumn(fx, c) {
  const p = Math.min(1, c.t / c.life); // 0 → 1
  const a = p < 0.7 ? 1 : 1 - (p - 0.7) / 0.3;
  const h = (ARENA.groundY - 0) * (0.25 + 0.75 * Math.min(1, p * 1.6));
  const top = ARENA.groundY - h;
  const wob = Math.sin(c.t * 0.9) * 3;
  // KOF-polish: wider + brighter beam (68→92 outer, 36→48 mid, 14→20 core).
  fx.fillStyle(0xffd94a, 0.28 * a);
  fx.fillRect(c.x - 46 + wob, top, 92, h);
  fx.fillStyle(0xfff6a8, 0.5 * a);
  fx.fillRect(c.x - 24 + wob, top, 48, h);
  fx.fillStyle(0xffffff, 0.85 * a);
  fx.fillRect(c.x - 10 + wob, top, 20, h);
  // Base flare where the column meets the ground.
  fx.fillStyle(0xffe9a8, 0.7 * a);
  fx.fillEllipse(c.x, ARENA.groundY - 4, 120, 20);
}

export function drawGroundWave(fx, w) {
  const p = Math.min(1, w.t / w.life);
  const a = 1 - p;
  const rx = 24 + p * 190;
  // KOF-polish: thicker wave rings (5→7 outer, 3→4 inner).
  fx.lineStyle(7, 0x9fe8ff, a * 0.9);
  fx.strokeEllipse(w.x, ARENA.groundY - 2, rx * 2, 26);
  fx.lineStyle(4, 0xffffff, a * 0.8);
  fx.strokeEllipse(w.x, ARENA.groundY - 2, rx * 1.6, 18);
}

// ---- knockdown impact ring + dust ----
// ring: { x, y (ground), t, life } — a yellow ring expanding on the floor
// where a fighter just went down, with dust puffs kicked up.
export function drawImpactRing(fx, r) {
  const p = Math.min(1, r.t / r.life);
  const a = 1 - p;
  const rx = 10 + p * 110;
  fx.lineStyle(5, 0xffd94a, a);
  fx.strokeEllipse(r.x, r.y - 2, rx * 2, 22);
  fx.lineStyle(2, 0xffffff, a * 0.7);
  fx.strokeEllipse(r.x, r.y - 2, rx * 1.5, 15);
  // Dust: small tan puffs drifting up and out from the impact point.
  const seed = 4242;
  for (let k = 0; k < 6; k += 1) {
    const ang = hash01(seed + k * 13) * Math.PI * 2;
    const d = r.t * (1.2 + hash01(seed + k * 29) * 1.6);
    fx.fillStyle(0xc9a06a, a * 0.8);
    fx.fillCircle(r.x + Math.cos(ang) * d, r.y - 6 - r.t * 0.8 - hash01(seed + k) * 8, 3.5);
  }
}

// ---- jump trail: fading blue streak under an airborne fighter's feet ----
export function drawJumpTrail(fx, f, time) {
  const GY = ARENA.groundY;
  const height = GY - f.y; // px above the ground
  if (height < 8) return;
  const strength = Math.min(1, height / 90);
  const sway = Math.sin(time * 0.02 + f.x * 0.05) * 3;
  fx.fillStyle(0x7fd4ff, 0.28 * strength);
  fx.fillEllipse(f.x + sway, f.y + 24, 26, 34);
  fx.fillStyle(0xbfe8ff, 0.4 * strength);
  fx.fillEllipse(f.x + sway, f.y + 16, 14, 22);
  fx.fillStyle(0xffffff, 0.5 * strength);
  fx.fillEllipse(f.x + sway, f.y + 8, 7, 12);
}
// Drawn around the meter rect (x, y, w, h) while that fighter is MAX.
// A1: glow strengthened — brighter pulse, a third outer ring, and corner
// sparks so MAX reads from across the room, not just up close.
export function drawMeterGlow(g, x, y, w, h, time) {
  const pulse = 0.55 + 0.45 * Math.sin(time * 0.02);
  g.lineStyle(4, 0xffd94a, 0.7 + 0.3 * pulse);
  g.strokeRect(x - 2, y - 2, w + 4, h + 4);
  g.lineStyle(2, 0xffffff, 0.5 + 0.4 * pulse);
  g.strokeRect(x - 4, y - 4, w + 8, h + 8);
  g.lineStyle(1, 0xffe9a8, 0.35 + 0.3 * pulse);
  g.strokeRect(x - 7, y - 7, w + 14, h + 14);
  // Corner sparks: 4 bright dots that flare with the pulse.
  const s = 2 + 2 * pulse;
  g.fillStyle(0xffffff, 0.6 + 0.4 * pulse);
  g.fillCircle(x - 2, y - 2, s);
  g.fillCircle(x + w + 2, y - 2, s);
  g.fillCircle(x - 2, y + h + 2, s);
  g.fillCircle(x + w + 2, y + h + 2, s);
  // Shine sweep: a bright band travelling left → right inside the meter.
  const sweep = ((time * 0.12) % (w + 60)) - 30;
  if (sweep >= 0 && sweep <= w - 8) {
    g.fillStyle(0xffffff, 0.4);
    g.fillRect(x + sweep, y + 1, 8, h - 2);
  }
}
