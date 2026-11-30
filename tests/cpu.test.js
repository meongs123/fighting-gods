// Unit tests for the VS CPU brain (rules/cpu.js).
// Run: ~/workspace/makefun/node22/bin/node --test tests/cpu.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { createCpuController, INPUT_FIELDS } from '../game/src/rules/cpu.js';
import { createMatch, stepMatch } from '../game/src/rules/fight.js';
import { FIGHTERS, METER_MAX } from '../game/src/fighters.js';

const IDLE = {};
const KNOWN = new Set(INPUT_FIELDS);

// Deterministic RNG (mulberry32) so behaviour tests are reproducible.
// The returned function carries .reseed(s): reset() clears the brain, but
// the injected RNG stream is the caller's — reseed it alongside reset()
// when you need an exact replay.
function mulberry32(seed) {
  let a = seed >>> 0;
  const rng = () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  rng.reseed = (s) => { a = s >>> 0; };
  return rng;
}

function toFight(m) {
  for (let i = 0; i < 80; i += 1) stepMatch(m, [IDLE, IDLE]);
  assert.equal(m.phase, 'fight');
}

function assertValidInput(input) {
  assert.equal(typeof input, 'object');
  for (const [k, v] of Object.entries(input)) {
    assert.ok(KNOWN.has(k), `unknown input field: ${k}`);
    assert.equal(typeof v, 'boolean', `field ${k} must be boolean, got ${v}`);
  }
}

// Scripted dummy opponent: walks in, then mashes light in range.
function dummyP1(m, frame) {
  const p1 = m.fighters[0];
  const p2 = m.fighters[1];
  const dist = Math.abs(p2.x - p1.x);
  if (dist > 70) return p2.x > p1.x ? { right: true } : { left: true };
  return frame % 15 === 0 ? { light: true } : IDLE;
}

test('nextInput returns a neutral input outside the fight phase', () => {
  const m = createMatch('wukong', 'thor', 'cpu'); // still in intro
  const cpu = createCpuController(mulberry32(1));
  const input = cpu.nextInput(m, 1);
  assertValidInput(input);
  assert.deepEqual(input, { left: false, right: false, jump: false, block: false, down: false, light: false, heavy: false, special: false, super: false });
});

test('nextInput returns a valid input for every playable fighter', () => {
  for (const f of FIGHTERS) {
    const m = createMatch(f.id, 'wukong', 'cpu');
    toFight(m);
    // Start close so even the slowest fighter reaches attack range.
    m.fighters[0].x = 400; m.fighters[1].x = 560;
    const cpu = createCpuController(mulberry32(42));
    let attacked = 0;
    for (let i = 0; i < 300; i += 1) {
      const input = cpu.nextInput(m, 1);
      assertValidInput(input);
      if (input.light || input.heavy || input.special) attacked += 1;
      stepMatch(m, [IDLE, input]);
    }
    assert.ok(attacked > 0, `${f.id} never attacked in 300 frames`);
  }
});

test('CPU vs CPU: a round finishes without exceptions and damage is dealt', () => {
  const m = createMatch('wukong', 'thor', 'cpu');
  toFight(m);
  const cpu1 = createCpuController(mulberry32(11));
  const cpu2 = createCpuController(mulberry32(22));
  let steps = 0;
  const MAX_STEPS = 15000;
  while (m.phase !== 'roundEnd' && m.phase !== 'matchEnd' && steps < MAX_STEPS) {
    const inputs = [cpu1.nextInput(m, 0), cpu2.nextInput(m, 1)];
    assertValidInput(inputs[0]);
    assertValidInput(inputs[1]);
    stepMatch(m, inputs);
    steps += 1;
  }
  assert.ok(m.phase === 'roundEnd' || m.phase === 'matchEnd', `round never ended (phase=${m.phase}, steps=${steps})`);
  assert.ok(m.fighters[0].hp < m.fighters[0].maxHp || m.fighters[1].hp < m.fighters[1].maxHp,
    'no damage dealt in a full CPU-vs-CPU round');
});

test('CPU attacks sometimes AND blocks sometimes against an aggressive dummy', () => {
  const m = createMatch('athena', 'thor', 'cpu');
  toFight(m);
  const cpu = createCpuController(mulberry32(5));
  let attackFrames = 0;
  let blockFrames = 0;
  for (let i = 0; i < 900; i += 1) {
    const p1 = dummyP1(m, i);
    const input = cpu.nextInput(m, 1);
    assertValidInput(input);
    if (input.light || input.heavy || input.special) attackFrames += 1;
    if (input.block) blockFrames += 1;
    stepMatch(m, [p1, input]);
    if (m.phase !== 'fight') break;
  }
  assert.ok(attackFrames > 0, 'CPU never attacked in 900 frames');
  assert.ok(blockFrames > 0, 'CPU never blocked in 900 frames');
});

test('CPU never supers while meter is below 100', () => {
  for (const [p1Id, p2Id, seed] of [['wukong', 'thor', 3], ['raijin', 'athena', 4]]) {
    const m = createMatch(p1Id, p2Id, 'cpu');
    toFight(m);
    const cpu = createCpuController(mulberry32(seed));
    for (let i = 0; i < 1200; i += 1) {
      // Clamp the CPU meter below full every frame: whatever it does, it
      // must never answer with a super chord.
      m.fighters[1].meter = 50;
      const input = cpu.nextInput(m, 1);
      assertValidInput(input);
      assert.equal(input.super, false, `super fired at meter 50 (frame ${i}, ${p2Id})`);
      assert.ok(!(input.special && input.heavy),
        `special+heavy chord at meter 50 (frame ${i}, ${p2Id})`);
      stepMatch(m, [dummyP1(m, i), input]);
      if (m.phase !== 'fight') break;
    }
  }
});

test('CPU approaches from range instead of standing still', () => {
  const m = createMatch('wukong', 'thor', 'cpu');
  toFight(m);
  m.fighters[0].x = 200; m.fighters[1].x = 800;
  const startDist = Math.abs(m.fighters[1].x - m.fighters[0].x);
  const cpu = createCpuController(mulberry32(9));
  let minDist = startDist;
  let attacked = false;
  for (let i = 0; i < 180; i += 1) {
    const input = cpu.nextInput(m, 1);
    if (input.light || input.heavy || input.special) attacked = true;
    stepMatch(m, [IDLE, input]);
    minDist = Math.min(minDist, Math.abs(m.fighters[1].x - m.fighters[0].x));
  }
  assert.ok(minDist < startDist - 20 || attacked,
    `CPU never closed the gap (start ${startDist}, min ${minDist})`);
});

test('CPU never blocks inside the first 7 frames after an attack starts (reaction delay 8-12f)', () => {
  const m = createMatch('wukong', 'thor', 'cpu');
  toFight(m);
  const cpu = createCpuController(mulberry32(5));
  let attackStartFrame = -1;
  let prevP1State = m.fighters[0].state;
  const blocks = [];
  for (let i = 0; i < 400; i += 1) {
    const p1 = dummyP1(m, i);
    const input = cpu.nextInput(m, 1);
    blocks.push(input.block);
    stepMatch(m, [p1, input]);
    const p1State = m.fighters[0].state;
    if (attackStartFrame < 0 && prevP1State !== 'attack' && p1State === 'attack') {
      attackStartFrame = i;
    }
    prevP1State = p1State;
    // Keep stepping 8 frames past the first attack start so the window
    // after it is actually observed.
    if (attackStartFrame >= 0 && i >= attackStartFrame + 8) break;
  }
  assert.ok(attackStartFrame >= 0, 'dummy never started an attack');
  // The CPU input fed into the step AFTER the attack started is blocks[i+1];
  // none of the first 7 of those may be a block.
  for (let k = 1; k <= 7; k += 1) {
    assert.equal(blocks[attackStartFrame + k], false,
      `CPU blocked ${k} frame(s) after the attack started — faster than the 8f reaction delay`);
  }
});

test('reset() restores a fresh brain: a reset controller replays exactly like a fresh one', () => {
  // Two identical matches, two same-seed controllers, stepped in lockstep.
  // At frame 100 one controller is reset() and the other is replaced by a
  // fresh same-seed controller: from then on their inputs must match
  // frame-for-frame (identical brain state + identical match state).
  const mA = createMatch('wukong', 'thor', 'cpu');
  const mB = createMatch('wukong', 'thor', 'cpu');
  toFight(mA);
  toFight(mB);
  const rngA = mulberry32(7);
  let cpuA = createCpuController(rngA);
  let cpuB = createCpuController(mulberry32(7));
  for (let i = 0; i < 200; i += 1) {
    if (i === 100) {
      cpuA.reset();
      rngA.reseed(7); // reset() clears the brain; the RNG stream is the caller's
      cpuB = createCpuController(mulberry32(7));
    }
    const inA = cpuA.nextInput(mA, 1);
    const inB = cpuB.nextInput(mB, 1);
    assert.deepEqual(inA, inB, `inputs diverged at frame ${i}`);
    stepMatch(mA, [dummyP1(mA, i), inA]);
    stepMatch(mB, [dummyP1(mB, i), inB]);
    assert.equal(mA.fighters[1].hp, mB.fighters[1].hp, `matches diverged at frame ${i}`);
  }
});

test('CPU fires its super at full meter in close range (and only then)', () => {
  const m = createMatch('athena', 'thor', 'cpu');
  toFight(m);
  m.fighters[0].x = 430; m.fighters[1].x = 530;
  m.fighters[1].meter = 100;
  const cpu = createCpuController(mulberry32(13));
  let superFrames = 0;
  for (let i = 0; i < 300; i += 1) {
    const input = cpu.nextInput(m, 1);
    if (input.super) superFrames += 1;
    stepMatch(m, [IDLE, input]);
    if (m.fighters[1].meter < METER_MAX) m.fighters[1].meter = 100; // keep it full
    if (m.phase !== 'fight') break;
  }
  assert.ok(superFrames > 0, 'CPU never fired its super at full meter in close range');
  assert.ok(m.events.some((e) => e.type === 'super')
    || m.fighters[0].hp < m.fighters[0].maxHp, 'the super never landed or fired');
});

test('CPU matchup: slow Thor is no longer shut out by rusher Wukong (Red Team §3-A)', () => {
  // Regression guard for the 920-0 shutout: CPU Thor vs CPU Wukong used
  // to land 2 hits in 60s (Wukong jab 4f always beat Thor light 12f plus
  // the reaction delay). The brain now blocks jab strings more (70% /
  // longer hold vs a fast jabber), weights its slow jab down against a
  // faster one, prefers its faster heavy / grab, and punishes the moment
  // the foe's attack ends. Both directions must be a real fight now.
  function runCpuVsCpu(p1Id, p2Id, seedA, seedB) {
    const m = createMatch(p1Id, p2Id, 'cpu');
    toFight(m);
    const cpu1 = createCpuController(mulberry32(seedA));
    const cpu2 = createCpuController(mulberry32(seedB));
    const hpPrev = [m.fighters[0].hp, m.fighters[1].hp];
    const hits = [0, 0];
    let steps = 0;
    while (m.phase === 'fight' && steps < 3600) {
      const inputs = [cpu1.nextInput(m, 0), cpu2.nextInput(m, 1)];
      assertValidInput(inputs[0]);
      assertValidInput(inputs[1]);
      stepMatch(m, inputs);
      steps += 1;
      for (let i = 0; i < 2; i += 1) {
        if (m.fighters[i].hp < hpPrev[i]) { hits[1 - i] += 1; hpPrev[i] = m.fighters[i].hp; }
      }
    }
    return { steps, hp: [m.fighters[0].hp, m.fighters[1].hp], hits, dealt: [m.fighters[1].maxHp - m.fighters[1].hp, m.fighters[0].maxHp - m.fighters[0].hp] };
  }
  const t = runCpuVsCpu('thor', 'wukong', 11, 22);
  assert.ok(t.hits[0] >= 8, `CPU Thor landed only ${t.hits[0]} hits on Wukong (shutout regression)`);
  assert.ok(t.dealt[0] >= 400, `CPU Thor dealt only ${t.dealt[0]} damage to Wukong (shutout regression)`);
  const w = runCpuVsCpu('wukong', 'thor', 11, 22);
  assert.ok(w.hits[0] >= 8, `CPU Wukong landed only ${w.hits[0]} hits on Thor`);
  assert.ok(w.dealt[0] >= 400, `CPU Wukong dealt only ${w.dealt[0]} damage to Thor`);
});
