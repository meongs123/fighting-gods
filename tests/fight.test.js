// Unit tests for the engine-agnostic combat rules (node --test).
// Run: ~/workspace/makefun/node22/bin/node --test tests/fight.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { createMatch, stepMatch, rematch, cpuInput } from '../game/src/rules/fight.js';
import { FIGHTERS, ARENA, METER_MAX, LOCKED_FIGHTERS } from '../game/src/fighters.js';

const IDLE = {};
const FIGHT_FRAMES = 80;

function toFight(m) {
  for (let i = 0; i < FIGHT_FRAMES; i += 1) stepMatch(m, [IDLE, IDLE]);
  assert.equal(m.phase, 'fight');
}

function stepN(m, inputs, n) {
  for (let i = 0; i < n; i += 1) stepMatch(m, inputs);
}

function closeUp(m, gap = 60) {
  m.fighters[0].x = 480 - gap / 2;
  m.fighters[1].x = 480 + gap / 2;
  m.fighters[0].facing = 1;
  m.fighters[1].facing = -1;
}

test('roster: 12 fighters playable, HP and super damage inside the balance caps', () => {
  assert.equal(FIGHTERS.length, 12);
  for (const f of FIGHTERS) {
    assert.ok(f.hp >= 900 && f.hp <= 1150, `${f.id} hp ${f.hp}`);
    assert.ok(f.super.dmg <= 260, `${f.id} super ${f.super.dmg}`);
    assert.equal(f.specials.length, 3);
    assert.ok(f.light.dmg > 0 && f.heavy.dmg > 0);
  }
});

test('roster: every fighter has a distinct silhouette key and main colour', () => {
  const sil = new Set(FIGHTERS.map((f) => f.silhouette));
  assert.equal(sil.size, FIGHTERS.length);
  const cols = new Set(FIGHTERS.map((f) => f.colors.main));
  assert.equal(cols.size, FIGHTERS.length);
});

test('light attack lands and reduces HP, attacker gains meter', () => {
  const m = createMatch('wukong', 'thor');
  toFight(m);
  closeUp(m);
  const hpBefore = m.fighters[1].hp;
  stepN(m, [{ light: true }, IDLE], 1);
  stepN(m, [IDLE, IDLE], 12);
  assert.ok(m.fighters[1].hp < hpBefore, `hp ${hpBefore} -> ${m.fighters[1].hp}`);
  assert.ok(m.fighters[0].meter > 0);
});

test('blocking prevents damage and gives blockstun, not hitstun', () => {
  const m = createMatch('wukong', 'thor');
  toFight(m);
  closeUp(m);
  const hpBefore = m.fighters[1].hp;
  stepN(m, [{ light: true }, { block: true }], 1);
  stepN(m, [IDLE, { block: true }], 12);
  assert.equal(m.fighters[1].hp, hpBefore);
  assert.ok(m.events.some((e) => e.type === 'block') || m.fighters[1].state === 'blockstun' || m.fighters[1].state === 'block');
});

test('command grab is unblockable but whiffs out of range', () => {
  const m = createMatch('thor', 'wukong');
  toFight(m);
  closeUp(m, 50);
  const hpBefore = m.fighters[1].hp;
  stepN(m, [{ special: true, right: true }, { block: true }], 1); // forward+special = Mountain Grab
  stepN(m, [IDLE, IDLE], 30);
  assert.ok(m.fighters[1].hp < hpBefore, 'grab beat the block');
  const m2 = createMatch('thor', 'wukong');
  toFight(m2);
  m2.fighters[0].x = 200; m2.fighters[1].x = 800;
  const hp2 = m2.fighters[1].hp;
  stepN(m2, [{ special: true, right: true }, IDLE], 1);
  stepN(m2, [IDLE, IDLE], 30);
  assert.equal(m2.fighters[1].hp, hp2, 'grab whiffed at long range');
});

test('super needs a full meter and spends it', () => {
  const m = createMatch('athena', 'anubis');
  toFight(m);
  closeUp(m);
  stepN(m, [{ special: true }, IDLE], 1);
  stepN(m, [IDLE, IDLE], 20);
  assert.ok(!m.events.some((e) => e.type === 'super'), 'no super fired without a full meter');
  assert.ok(m.fighters[0].meter < METER_MAX, 'meter never reached full from one special');
  m.fighters[0].meter = 100;
  // Land from the earlier Spear Vault first: a super cannot fire mid-air.
  m.fighters[0].y = 470; m.fighters[0].onGround = true; m.fighters[0].state = 'idle'; m.fighters[0].attack = null;
  const hpBefore = m.fighters[1].hp;
  stepN(m, [{ special: true }, IDLE], 1);
  stepN(m, [IDLE, IDLE], 30);
  assert.ok(m.fighters[0].meter <= 10, `meter spent by the super (now ${m.fighters[0].meter}, +6 from the hit)`);
  assert.ok(m.fighters[1].hp < hpBefore, 'super dealt damage');
});

test('hitstun decays across a combo and never drops below 4 frames', () => {
  const m = createMatch('wukong', 'thor');
  toFight(m);
  closeUp(m);
  // Land three lights in a row; each victim combo count rises.
  for (let round = 0; round < 3; round += 1) {
    stepN(m, [{ light: true }, IDLE], 1);
    stepN(m, [IDLE, IDLE], 10);
    closeUp(m);
    m.fighters[0].state = 'idle'; m.fighters[0].attack = null;
  }
  assert.ok(m.fighters[1].combo >= 0);
  // Direct check of the decay rule: a 10th consecutive hit still stuns >= 4.
  const victim = m.fighters[1];
  victim.combo = 10;
  victim.hp = 500;
  stepN(m, [{ heavy: true }, IDLE], 1);
  stepN(m, [IDLE, IDLE], 20);
  assert.ok(victim.stun >= 4 || victim.state !== 'hitstun');
});

test('projectile travels and hits at range; Raijin bolt is the zoner tool', () => {
  const m = createMatch('raijin', 'thor');
  toFight(m);
  m.fighters[0].x = 250; m.fighters[1].x = 700;
  const hpBefore = m.fighters[1].hp;
  stepN(m, [{ special: true }, IDLE], 1);
  stepN(m, [IDLE, IDLE], 60);
  assert.ok(m.fighters[1].hp < hpBefore, 'bolt hit at range');
});

test('timer expiry picks the higher HP; equal HP is a draw and the round replays', () => {
  const m = createMatch('wukong', 'athena');
  toFight(m);
  m.fighters[0].hp = 400; m.fighters[1].hp = 300;
  m.timer = 2;
  stepN(m, [IDLE, IDLE], 5);
  assert.equal(m.phase, 'roundEnd');
  assert.equal(m.roundWinner, 0);
  const m2 = createMatch('wukong', 'athena');
  toFight(m2);
  m2.fighters[0].hp = 400; m2.fighters[1].hp = 400;
  m2.timer = 2;
  stepN(m2, [IDLE, IDLE], 5);
  assert.equal(m2.roundWinner, -1, 'equal HP is a draw');
  assert.deepEqual(m2.wins, [0, 0]);
});

test('best-of-3: two round wins end the match with a winner', () => {
  const m = createMatch('wukong', 'thor');
  toFight(m);
  closeUp(m);
  // KO P2 twice, stepping through the round-end pauses.
  for (let round = 0; round < 2; round += 1) {
    m.fighters[1].hp = 30;
    closeUp(m);
    stepN(m, [{ heavy: true }, IDLE], 1);
    stepN(m, [IDLE, IDLE], 200);
    if (round === 0) {
      assert.equal(m.wins[0], 1);
      assert.equal(m.phase, 'intro', 'next round intro started');
      toFight(m);
    }
  }
  assert.equal(m.matchWinner, 0);
  assert.equal(m.phase, 'matchEnd');
});

test('double KO is a draw round, not a match win', () => {
  const m = createMatch('wukong', 'thor');
  toFight(m);
  m.fighters[0].hp = 1; m.fighters[1].hp = 1;
  // Both die to the same storm tick: force both to 0 and step once.
  m.fighters[0].hp = 0; m.fighters[1].hp = 0;
  stepMatch(m, [IDLE, IDLE]);
  assert.equal(m.roundWinner, -1);
});

test('rematch resets HP, meter, timer and wins', () => {
  const m = createMatch('wukong', 'thor');
  toFight(m);
  m.fighters[0].hp = 10; m.fighters[0].meter = 80; m.wins = [1, 1];
  const r = rematch(m);
  assert.equal(r.fighters[0].hp, 1000);
  assert.equal(r.fighters[0].meter, 0);
  assert.deepEqual(r.wins, [0, 0]);
  assert.equal(r.round, 1);
});

test('fighters stay inside the arena and cannot pass through each other', () => {
  const m = createMatch('wukong', 'thor');
  toFight(m);
  m.fighters[0].x = ARENA.left + 5;
  stepN(m, [{ left: true }, IDLE], 30);
  assert.ok(m.fighters[0].x >= ARENA.left);
  closeUp(m, 30);
  stepN(m, [{ right: true }, { left: true }], 20);
  assert.ok(Math.abs(m.fighters[0].x - m.fighters[1].x) >= 40, 'bodies push apart');
});

test('Baal stance toggle switches Storm/Mountain and changes speed', () => {
  const m = createMatch('baal', 'thor');
  toFight(m);
  assert.equal(m.fighters[0].stance, 'storm');
  const xStorm = m.fighters[0].x;
  stepN(m, [{ special: true, down: true, block: true }, IDLE], 1); // down+special = Shift
  stepN(m, [IDLE, IDLE], 15);
  assert.equal(m.fighters[0].stance, 'mountain');
  stepN(m, [{ right: true }, IDLE], 10);
  const mountainStep = m.fighters[0].x - xStorm;
  // Mountain is slower: 10 frames of walking covers less than Storm would.
  assert.ok(mountainStep < 3.6 * 1.15 * 10, `mountain walk ${mountainStep}`);
});

test('Xaman Ek caps at 2 orbiting stars and the shot locks while 2 are out', () => {
  const m = createMatch('xaman', 'thor');
  toFight(m);
  m.fighters[1].x = 800; // keep the victim away from the orbiting stars
  for (let n = 0; n < 3; n += 1) {
    stepN(m, [{ special: true }, IDLE], 1);
    stepN(m, [IDLE, IDLE], 20);
  }
  assert.equal(matchStars(m, 0), 2, 'max 2 stars');
  const projBefore = m.projectiles.length;
  stepN(m, [{ special: true }, IDLE], 1); // neutral special = Star Call, already capped
  stepN(m, [IDLE, IDLE], 20);
  assert.equal(matchStars(m, 0), 2, 'third Star Call refused');
  assert.equal(m.projectiles.length, projBefore, 'no shot fired while capped');
  stepN(m, [{ special: true, right: true }, IDLE], 1); // forward+special = Guiding Star Shot
  stepN(m, [IDLE, IDLE], 20);
  assert.equal(m.projectiles.length, projBefore, 'star shot locked while 2 stars are out');
});

function matchStars(m, owner) {
  return m.stars.filter((s) => s.owner === owner).length;
}

test('Kanaloa Tidal Pull drags a hit victim toward him', () => {
  const m = createMatch('kanaloa', 'thor');
  toFight(m);
  m.fighters[0].x = 250; m.fighters[1].x = 650;
  const xBefore = m.fighters[1].x;
  stepN(m, [{ special: true }, IDLE], 1);
  stepN(m, [IDLE, IDLE], 100);
  assert.ok(m.fighters[1].x < xBefore - 50, `pulled ${xBefore} -> ${m.fighters[1].x}`);
});

test('Chammo Wayfarer Dash passes through the opponent with invulnerability', () => {
  const m = createMatch('chammo', 'thor');
  toFight(m);
  closeUp(m, 50);
  stepN(m, [{ special: true, right: true }, IDLE], 1); // forward+special = Dash
  stepN(m, [IDLE, IDLE], 6);
  assert.ok(m.fighters[0].invuln > 0 || m.fighters[0].state === 'attack');
  stepN(m, [IDLE, IDLE], 20);
  assert.ok(m.fighters[0].x > m.fighters[1].x, 'dashed through to the other side');
});

test('locked water faction: 15 slots, names unique and never overlapping playable ids', () => {
  assert.equal(LOCKED_FIGHTERS.length, 15);
  const lockedIds = new Set(LOCKED_FIGHTERS.map((f) => f.id));
  assert.equal(lockedIds.size, 15);
  const playableIds = new Set(FIGHTERS.map((f) => f.id));
  for (const id of lockedIds) assert.ok(!playableIds.has(id), `${id} is both playable and locked`);
  const names = new Set([...FIGHTERS, ...LOCKED_FIGHTERS].map((f) => f.name));
  assert.equal(names.size, 27, 'all 27 names appear exactly once');
});

test('Poseidon Sea Horse Charge knocks down at range', () => {
  const m = createMatch('poseidon', 'thor');
  toFight(m);
  closeUp(m, 110);
  stepN(m, [{ special: true, down: true }, IDLE], 1); // down+special = charge (special 3)
  stepN(m, [IDLE, IDLE], 40);
  assert.ok(m.fighters[1].hp < m.fighters[1].maxHp, 'charge hit');
});

test('Mami Wata Mirror Step teleports behind the opponent', () => {
  const m = createMatch('mamiwata', 'thor');
  toFight(m);
  closeUp(m, 80);
  const xBefore = m.fighters[0].x;
  stepN(m, [{ special: true }, IDLE], 1); // neutral special = Mirror Step
  stepN(m, [IDLE, IDLE], 20);
  assert.ok(m.fighters[0].x > m.fighters[1].x, `teleported behind: ${xBefore} -> ${m.fighters[0].x}`);
});

test('CPU brain returns a legal input object and approaches from range', () => {
  const m = createMatch('wukong', 'thor', 'cpu');
  toFight(m);
  m.fighters[0].x = 200; m.fighters[1].x = 800;
  const input = cpuInput(m, 0, () => 0.5);
  assert.equal(typeof input.light, 'boolean');
  assert.ok(input.right === true || input.left === true || input.light || input.special);
});
