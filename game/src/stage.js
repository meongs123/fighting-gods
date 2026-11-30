// FIGHTING GODS — stages (KOF-max: 3 maps, data-driven).
// One MAPS table + one painter: drawStageRich(g, mapId, time) reads the
// map's palette/params, so a new map is a table row, not a new function.
// Maps are VISUAL ONLY: ARENA / groundY / hitboxes / gameplay never change.
// All procedural, no image files, no copied assets. Depth order (back→front):
// sky bands → orb (sun/moon) → far landforms → drifting clouds → temple
// silhouette → banners → torches / lava vents → warm glow strip → floor
// (slabs + perspective) → per-map weather (embers / rain + lightning).
import { ARENA } from './fighters.js';

// Deterministic per-index hash in [0, 1): same figure, same look every frame.
function hash01(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

export const MAPS = [
  {
    id: 'sky-palace', name: 'SKY PALACE',
    sky: [0x3a2a6e, 0x6a4a8a, 0xb0705a, 0xe89a5a, 0xffd98a],
    cloud: 0xffffff, cloudAlpha: 0.16,
    orb: { x: 770, y: 92, halo: 0xffe9a8, disc: 0xffe9a8, core: 0xf2b234, haloA: 0.1 },
    ridgeBack: 0x2c2350, ridgeFront: 0x3d2f60, snow: true,
    temple: 0x241a3e, pillarCarve: 0x352a58, torii: 0x4a2a4a,
    banners: [0x8a2a1e, 0x2b5aa6, 0xa86a1e, 0x3fae8a],
    floor: 0x4a3a2c, floorTop: 0x5d4a38, floorDark: 0x2e2419, floorLight: 0x5d4c36,
    glow: 0xff8c1a, glowAlpha: 0.1, strip: 0xffe9a8,
    heat: 'torch', extra: 'gold',
    crowd: [0xd23c2a, 0x2b5aa6, 0xf2b234, 0x7fd4c1, 0xb05a8a, 0x6a3fb5, 0x3fae8a, 0xe87a2a],
  },
  {
    id: 'volcano', name: 'VOLCANO',
    sky: [0x160a12, 0x2a1218, 0x471d1a, 0x6b2a18, 0x8a3d16],
    cloud: 0x2a1a1a, cloudAlpha: 0.25,
    orb: { x: 770, y: 92, halo: 0xff5a2a, disc: 0xff8a4a, core: 0xc23a1a, haloA: 0.14 },
    ridgeBack: 0x1c0e14, ridgeFront: 0x2a1418, snow: false,
    temple: 0x1e0f16, pillarCarve: 0x2e1a22, torii: 0x3a1a22,
    banners: [0x8a2a1e, 0x6b1a1a, 0xa86a1e, 0x5a1a1a],
    floor: 0x2e2018, floorTop: 0x45301f, floorDark: 0x1a120c, floorLight: 0x4a3423,
    glow: 0xff5a1a, glowAlpha: 0.22, strip: 0xff7a2a,
    heat: 'vent', extra: 'embers',
    crowd: [0x8a2a1e, 0xb05a1e, 0xd23c2a, 0x6b2a1a, 0xe87a2a, 0x5a1a1a, 0xc2702a, 0x7a3a1a],
  },
  {
    id: 'storm-ocean', name: 'STORM OCEAN',
    sky: [0x081826, 0x0f2c40, 0x163e52, 0x1f5a68, 0x2a7a7e],
    cloud: 0x9fb8c8, cloudAlpha: 0.22,
    orb: { x: 770, y: 92, halo: 0xcfe8f2, disc: 0xd8ecf2, core: 0x9fb8c8, haloA: 0.08 },
    ridgeBack: 0x0c1e2c, ridgeFront: 0x12303e, snow: false,
    temple: 0x12222e, pillarCarve: 0x1d323e, torii: 0x1e3a48,
    banners: [0x1f7a6d, 0x2b5aa6, 0x2a6a8a, 0x3fae8a],
    floor: 0x2c3638, floorTop: 0x3d4c50, floorDark: 0x1a2224, floorLight: 0x4a5c60,
    glow: 0x2a9ab0, glowAlpha: 0.14, strip: 0x9fe8ff,
    heat: 'torch', extra: 'rain',
    crowd: [0x2b5aa6, 0x1f7a6d, 0x7fd4c1, 0x3a6a8a, 0x9fe8ff, 0x2a6a8a, 0x5a8ab0, 0x1e4a6a],
  },
];

export const MAP_IDS = MAPS.map((m) => m.id);

export function getMap(mapId) {
  return MAPS.find((m) => m.id === mapId) || MAPS[0];
}

export function isValidMapId(mapId) {
  return MAP_IDS.includes(mapId);
}

export function pickRandomMap() {
  return MAPS[Math.floor(Math.random() * MAPS.length)].id;
}

// ---- rich stage ----
// time is ms (Phaser update clock). time=0 draws the still frame (title).
export function drawStageRich(g, mapId, time = 0) {
  const m = getMap(mapId);
  const W = ARENA.width, H = ARENA.height, GY = ARENA.groundY;
  const t = time / 1000; // seconds, for drift / flicker / weather

  // Sky bands.
  for (let i = 0; i < m.sky.length; i += 1) {
    g.fillStyle(m.sky[i], 1);
    g.fillRect(0, i * 52, W, 54);
  }

  // Orb: golden sun (sky palace), blood moon (volcano), pale moon (storm).
  g.fillStyle(m.orb.halo, m.orb.haloA); g.fillCircle(m.orb.x, m.orb.y, 74);
  g.fillStyle(m.orb.halo, m.orb.haloA + 0.05); g.fillCircle(m.orb.x, m.orb.y, 52);
  g.fillStyle(m.orb.disc, 1); g.fillCircle(m.orb.x, m.orb.y, 34);
  g.fillStyle(m.orb.core, 1); g.fillCircle(m.orb.x, m.orb.y, 26);
  g.fillStyle(m.orb.disc, 0.7);
  g.fillCircle(m.orb.x - 8, m.orb.y - 8, 5); g.fillCircle(m.orb.x + 8, m.orb.y + 6, 4);

  // Far landforms: mountain ridges (sky palace / storm cliffs) or volcano cones.
  if (m.id === 'volcano') {
    g.fillStyle(m.ridgeBack, 1);
    g.fillTriangle(-20, 260, 140, 170, 300, 260);
    g.fillTriangle(560, 260, 760, 180, 960, 260);
    // Erupting cone, centre: crater glow + lava trickle down the slope.
    g.fillStyle(m.ridgeFront, 1);
    g.fillTriangle(330, 262, 480, 110, 630, 262);
    g.fillStyle(0xff5a1a, 1);
    g.fillEllipse(480, 118, 46, 12); // crater glow
    g.fillStyle(0xff8a2a, 1);
    g.fillTriangle(472, 120, 488, 120, 480, 190); // lava flow
    g.fillTriangle(486, 122, 498, 122, 492, 168);
  } else {
    g.fillStyle(m.ridgeBack, 1);
    g.fillTriangle(-20, 260, 140, 150, 300, 260);
    g.fillTriangle(220, 260, 420, 130, 620, 260);
    g.fillTriangle(560, 260, 760, 160, 960, 260);
    g.fillStyle(m.ridgeFront, 1);
    g.fillTriangle(60, 262, 220, 190, 380, 262);
    g.fillTriangle(420, 262, 620, 200, 820, 262);
    if (m.snow) {
      g.fillStyle(0xe8ddf2, 0.85);
      g.fillTriangle(398, 152, 420, 130, 442, 152);
      g.fillTriangle(738, 182, 760, 160, 782, 182);
    }
    if (m.id === 'storm-ocean') {
      // Restless sea at the horizon: layered wave humps behind the temple.
      g.fillStyle(0x1d4a5e, 1);
      for (let wx = -20; wx < W; wx += 90) {
        g.fillEllipse(wx + 45, 262, 110, 22);
      }
      g.fillStyle(0x2a6a72, 1);
      for (let wx = -40; wx < W; wx += 110) {
        g.fillEllipse(wx + 55, 268, 120, 18);
      }
      g.fillStyle(0x9fe8ff, 0.5); // foam flecks
      for (let fxI = 0; fxI < 10; fxI += 1) {
        g.fillEllipse(hash01(fxI * 7 + 5) * W, 258 + hash01(fxI * 3 + 9) * 12, 14, 3);
      }
    }
  }

  // Drifting clouds (smoke on volcano, storm cloud on storm-ocean).
  g.fillStyle(m.cloud, m.cloudAlpha);
  const clouds = [[140, 70, 42], [330, 110, 56], [560, 60, 38], [880, 150, 48], [40, 130, 30]];
  for (const [cx, cy, r] of clouds) {
    const drift = ((cx + t * 6) % (W + 240)) - 120;
    g.fillEllipse(drift, cy, r * 2.2, r * 0.7);
  }

  // Far temple silhouette: pillars + torii + candi roofs.
  g.fillStyle(m.temple, 1);
  g.fillRect(0, 250, W, 120);
  for (let x = 60; x < W; x += 110) {
    g.fillRect(x, 210, 26, 160);
    g.fillRect(x - 8, 200, 42, 12);
    g.fillRect(x - 8, 358, 42, 12);
    // Pillar carving: vertical grooves + a carved band near the top.
    g.fillStyle(m.pillarCarve, 1);
    g.fillRect(x + 6, 216, 3, 138);
    g.fillRect(x + 16, 216, 3, 138);
    g.fillRect(x - 2, 226, 30, 6);
    g.fillStyle(m.temple, 1);
  }
  // Torii gate, centre-left.
  g.fillStyle(m.torii, 1);
  g.fillRect(392, 190, 14, 180); g.fillRect(554, 190, 14, 180);
  g.fillRect(372, 178, 224, 16); g.fillRect(388, 204, 192, 10);
  g.fillStyle(m.pillarCarve, 1);
  g.fillRect(372, 178, 224, 4); // torii top highlight
  // Hanging banners between the pillars, with emblem + hem detail.
  for (let b = 0; b < 4; b += 1) {
    const bx = 115 + b * 220;
    g.fillStyle(m.banners[b % m.banners.length], 1);
    g.fillRect(bx, 216, 54, 96);
    g.fillStyle(0x000000, 0.18); // side shading so the cloth reads folded
    g.fillRect(bx, 216, 8, 96);
    g.fillRect(bx + 46, 216, 8, 96);
    g.fillStyle(0xffe9a8, 1);
    g.fillCircle(bx + 27, 252, 11);
    g.lineStyle(2, 0xffe9a8, 0.9);
    g.strokeCircle(bx + 27, 252, 16);
    g.fillStyle(0xffe9a8, 0.9);
    g.fillRect(bx + 6, 292, 42, 3); // hem stripe
    g.fillStyle(m.temple, 1);
    g.fillTriangle(bx, 312, bx + 54, 312, bx + 27, 292);
  }
  // Candi roof, right, with tier lines.
  g.fillStyle(m.temple, 1);
  g.fillTriangle(820, 250, 880, 180, 940, 250);
  g.fillRect(830, 250, 100, 120);
  g.fillStyle(m.pillarCarve, 1);
  g.fillRect(836, 226, 88, 4);
  g.fillRect(844, 206, 72, 4);

  // Heat sources at both edges: torches (sky palace / storm) or lava vents
  // (volcano), with animated flickering flames / glow.
  for (const x of [36, W - 36]) {
    const fl = 1 + 0.16 * Math.sin(t * 9 + x) + 0.08 * Math.sin(t * 23 + x * 2);
    if (m.heat === 'vent') {
      g.fillStyle(0xff5a1a, 0.22 + 0.06 * fl);
      g.fillCircle(x, GY - 30, 34 * fl);
      g.fillStyle(0x1a120c, 1); // rock mound
      g.fillEllipse(x, GY - 8, 44, 20);
      g.fillStyle(0xff5a1a, 1); // glowing lava crack
      g.fillTriangle(x - 12, GY - 12, x + 12, GY - 12, x, GY - 30 * fl);
      g.fillStyle(0xffd94a, 1);
      g.fillTriangle(x - 5, GY - 12, x + 5, GY - 12, x, GY - 22 * fl);
    } else {
      g.fillStyle(0xff8c1a, 0.12 + 0.04 * fl);
      g.fillCircle(x, GY - 72, 30 * fl);
      g.fillStyle(0x6b4a22, 1); g.fillRect(x - 4, GY - 58, 8, 58);
      g.fillStyle(0x8a5f2a, 1); g.fillRect(x - 4, GY - 58, 3, 58); // pole highlight
      g.fillStyle(0xff8c1a, 1);
      g.fillTriangle(x - 9, GY - 56, x + 9, GY - 56, x, GY - 86 * fl);
      g.fillStyle(0xffe9a8, 1);
      g.fillTriangle(x - 4, GY - 58, x + 4, GY - 58, x, GY - 76 * fl);
    }
  }

  // Light strip just above the floor, grounding the fighters (per-map hue).
  g.fillStyle(m.glow, m.glowAlpha);
  g.fillRect(0, GY - 34, W, 34);
  g.fillStyle(m.strip, 0.12);
  g.fillRect(0, GY - 6, W, 6);

  // Floor: stone slabs + cracks + sheen + perspective lines.
  g.fillStyle(m.floor, 1); g.fillRect(0, GY, W, H - GY);
  g.fillStyle(m.floorTop, 1); g.fillRect(0, GY, W, 10);
  for (let rIdx = 0; rIdx < 14; rIdx += 1) {
    const rx = hash01(rIdx * 3 + 41) * (W - 90) + 10;
    const ry = GY + 12 + hash01(rIdx * 7 + 53) * (H - GY - 26);
    const rw = 26 + hash01(rIdx * 5 + 67) * 58;
    const rh = 6 + hash01(rIdx * 11 + 71) * 10;
    g.fillStyle(hash01(rIdx * 13 + 83) > 0.5 ? m.floorDark : m.floorLight, 0.9);
    g.fillRoundedRect(rx, ry, rw, rh, 3);
    g.fillStyle(0xffffff, m.id === 'storm-ocean' ? 0.12 : 0.06); // lit top edge
    g.fillRect(rx + 2, ry, rw - 4, 2);
  }
  // Cracks: thin dark zig-zags between the slabs.
  g.lineStyle(1, 0x241a10, 0.9);
  for (let cIdx = 0; cIdx < 7; cIdx += 1) {
    let cx = hash01(cIdx * 3 + 97) * W;
    let cy = GY + 14 + hash01(cIdx * 7 + 101) * 20;
    for (let seg = 0; seg < 4; seg += 1) {
      const nx = cx + (hash01(cIdx * 17 + seg * 5 + 113) - 0.5) * 46;
      const ny = cy + 4 + hash01(cIdx * 19 + seg * 7 + 127) * 10;
      g.lineBetween(cx, cy, nx, ny);
      cx = nx; cy = ny;
    }
  }
  if (m.id === 'volcano') {
    // Glowing lava cracks across the floor — kept in the upper floor band
    // so they never cross the HUD super meters at y=500.
    g.lineStyle(3, 0xff5a1a, 0.85);
    for (let cIdx = 0; cIdx < 4; cIdx += 1) {
      const lx = 120 + cIdx * 220 + hash01(cIdx * 7 + 201) * 60;
      g.lineBetween(lx, GY + 12, lx + 40, GY + 22);
      g.lineBetween(lx + 40, GY + 22, lx + 18, GY + 28);
    }
    g.lineStyle(2, 0xffd94a, 0.9);
    g.lineBetween(200, GY + 14, 236, GY + 26);
  }
  // Sheen: a soft diagonal highlight across the floor.
  g.fillStyle(m.strip, m.id === 'storm-ocean' ? 0.1 : 0.05);
  g.fillTriangle(180, GY + 4, 560, GY + 4, 340, H);
  g.fillStyle(0xffffff, 0.04);
  g.fillTriangle(480, GY + 4, 700, GY + 4, 560, H);
  g.lineStyle(2, 0x2e2118, 1);
  for (let i = -4; i <= 4; i += 1) {
    g.lineBetween(480 + i * 40, GY + 8, 480 + i * 160, H);
  }
  g.lineStyle(3, 0x2e2118, 1);
  g.lineBetween(0, GY + 34, W, GY + 34);
  g.lineBetween(0, GY + 56, W, GY + 56);
  g.lineStyle(1, 0x6b543a, 0.6);
  g.lineBetween(0, GY + 18, W, GY + 18);
  // Floor tile seams: short vertical ticks on the two horizontal joints.
  g.fillStyle(0x3a2c20, 0.8);
  for (let x = 40; x < W; x += 90) {
    g.fillRect(x, GY + 34, 2, 22);
  }

  // Per-map weather, drawn last so it sits over the stage (under fighters).
  if (m.extra === 'embers') {
    // Embers rising from the lava, drifting with the heat.
    for (let e = 0; e < 18; e += 1) {
      const rise = ((t * 22 + hash01(e * 3 + 301) * 260) % 260);
      const ex = hash01(e * 7 + 307) * W + Math.sin(t * 1.5 + e) * 12;
      const ey = GY - 10 - rise;
      const ea = 0.35 + 0.45 * Math.abs(Math.sin(t * 3 + e * 2));
      g.fillStyle(e % 3 === 0 ? 0xffd94a : 0xff7a2a, ea);
      g.fillCircle(ex, ey, 1.5 + hash01(e * 5 + 311) * 1.5);
    }
  } else if (m.extra === 'rain') {
    // Slanted rain streaks + a lightning flash every ~6 s.
    g.lineStyle(1, 0x9fe8ff, 0.28);
    for (let rI = 0; rI < 42; rI += 1) {
      const rx = (hash01(rI * 3 + 401) * (W + 120) + t * 320) % (W + 120) - 60;
      const ry = (hash01(rI * 7 + 407) * (H + 60) + t * 700) % (H + 60) - 30;
      g.lineBetween(rx, ry, rx - 7, ry + 16);
    }
    const cycle = Math.floor(t / 6);
    const phase = t % 6;
    if (phase < 0.14) {
      // Lightning bolt + sky flash. Bolt path is fixed per cycle (hash-seeded).
      const bx = 240 + hash01(cycle * 13 + 501) * 480;
      g.fillStyle(0xffffff, 0.1);
      g.fillRect(0, 0, W, GY);
      g.lineStyle(4, 0xfff6a8, 0.95);
      let lx = bx, ly = 0;
      g.lineBetween(lx, ly, lx - 14, 60);
      lx -= 14; ly = 60;
      g.lineBetween(lx, ly, lx + 22, 130);
      lx += 22; ly = 130;
      g.lineBetween(lx, ly, lx - 10, 210);
      lx -= 10; ly = 210;
      g.lineBetween(lx, ly, lx + 8, 262);
      g.lineStyle(2, 0xffffff, 0.9);
      g.lineBetween(bx, 0, bx - 14, 60);
    }
  }
}

// ---- rich crowd ----
// 24 figures with varied height / colour / pose; some wave. excitement
// (0..1) makes them jump; waveAge >= 0 is seconds since a big hit / super /
// KO — a cheer wave spreads outward from centre stage as it grows.
// Palette comes from the map (robes / lava-lit / sailors).
export function drawCrowdRich(g, mapId, excitement, time, waveAge = -1) {
  const m = getMap(mapId);
  const GY = ARENA.groundY;
  const cols = m.crowd;
  const N = 24;
  for (let i = 0; i < N; i += 1) {
    const x = 28 + i * 39 + (hash01(i * 3 + 1) - 0.5) * 14;
    const hgt = 0.85 + hash01(i * 7 + 2) * 0.45; // height variety
    const c = cols[i % cols.length];
    const waving = hash01(i * 5 + 3) > 0.62; // some figures wave even at rest
    // Cheer wave: front reaches figure i when waveAge covers its distance
    // from centre; the wave adds a big jump that decays over ~1.2 s.
    let waveJump = 0;
    if (waveAge >= 0) {
      const dist = Math.abs(x - 480) / 480; // 0 centre → 1 edge
      const local = waveAge - dist * 0.55;
      if (local > 0 && local < 1.2) waveJump = Math.sin((local / 1.2) * Math.PI) * 26;
    }
    const jump = excitement > 0.15
      ? Math.abs(Math.sin(time * 0.09 + i * 1.7)) * 22 * excitement
      : 0;
    const y = GY - 6 - jump - waveJump;
    const headR = 7 * hgt;
    const bodyH = 22 * hgt;
    const bodyW = 18 * hgt;
    g.fillStyle(c, 0.9);
    g.fillCircle(x, y - 26 * hgt, headR); // head
    g.fillRoundedRect(x - bodyW / 2, y - 20 * hgt, bodyW, bodyH, 4); // body
    // Hair / headband accent on some figures.
    if (hash01(i * 11 + 4) > 0.6) {
      g.fillStyle(0x1a1a22, 0.9);
      g.fillRect(x - headR, y - 32 * hgt, headR * 2, 4);
    }
    const armsUp = excitement > 0.4 || waveJump > 4;
    if (armsUp || waving) {
      g.lineStyle(3, c, 0.95);
      const wave = waving ? Math.sin(time * 0.25 + i) * 6 : 0;
      g.lineBetween(x - 8 * hgt, y - 16 * hgt, x - 16 * hgt, y - 34 * hgt + wave);
      g.lineBetween(x + 8 * hgt, y - 16 * hgt, x + 16 * hgt, y - 34 * hgt - wave);
    } else if (excitement > 0.15) {
      // Idle bounce: arms pumping at the sides.
      g.lineStyle(3, c, 0.7);
      const pump = Math.sin(time * 0.09 + i * 1.7) * 4;
      g.lineBetween(x - 8 * hgt, y - 16 * hgt, x - 14 * hgt, y - 6 * hgt + pump);
      g.lineBetween(x + 8 * hgt, y - 16 * hgt, x + 14 * hgt, y - 6 * hgt - pump);
    }
  }
}
