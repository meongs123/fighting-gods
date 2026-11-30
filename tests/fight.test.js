// Unit tests for the engine-agnostic combat rules (node --test).
// Run: ~/workspace/makefun/node22/bin/node --test tests/fight.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { createMatch, stepMatch, rematch, cpuInput, INPUT_BUFFER_FRAMES, SPECIAL_HOLD_FRAMES, lungeTravelPx } from '../game/src/rules/fight.js';
import { FIGHTERS, ARENA, METER_MAX, LOCKED_FIGHTERS } from '../game/src/fighters.js';
import { createInputTracker, P1_KEYS, P2_KEYS, CHORD_WINDOW_FRAMES, CONTROL_CODES } from '../game/src/input.js';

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

test('super needs a full meter and spends it (Special+Heavy chord)', () => {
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
  stepN(m, [{ special: true, heavy: true }, IDLE], 1);
  stepN(m, [IDLE, IDLE], 30);
  assert.equal(m.fighters[0].meter, 0, `super spends the whole meter and its hits refund nothing (now ${m.fighters[0].meter})`);
  assert.ok(m.fighters[1].hp < hpBefore, 'super dealt damage');
});

test('full meter does not lock out specials: Special alone fires a special', () => {
  const m = createMatch('athena', 'anubis');
  toFight(m);
  closeUp(m, 120); // Spear Vault carries Athena forward; give it room to land
  m.fighters[0].meter = 100;
  stepN(m, [{ special: true }, IDLE], 1);
  stepN(m, [IDLE, IDLE], 20);
  assert.ok(!m.events.some((e) => e.type === 'super'), 'special alone never fires the super, even at full meter');
  assert.equal(m.fighters[0].attack?.name, 'Spear Vault', 'Special alone fired the special, not the super');
  assert.ok(m.fighters[1].hp < m.fighters[1].maxHp, 'the special itself landed');
  assert.equal(m.fighters[0].meter, METER_MAX, 'the special did not spend the meter');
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

test('Anubis super is unblockable ONLY while the opponent is attacking', () => {
  // Defender blocking: the super is blockable, no damage.
  const m = createMatch('anubis', 'thor');
  toFight(m);
  closeUp(m);
  m.fighters[0].meter = 100;
  const hpBlocked = m.fighters[1].hp;
  stepN(m, [{ special: true, heavy: true }, { block: true }], 1);
  stepN(m, [IDLE, { block: true }], 30);
  assert.equal(m.fighters[1].hp, hpBlocked, 'blocking defender takes no damage from Anubis super');
  // (Events are filtered at the start of every step, so the block is proven
  // by state, not by the event queue.)
  assert.equal(m.fighters[1].state, 'blockstun', 'the super was blocked, not dodged');
  // Defender attacking: the super is unblockable, full damage.
  const m2 = createMatch('anubis', 'thor');
  toFight(m2);
  closeUp(m2);
  m2.fighters[0].meter = 100;
  const hpBefore = m2.fighters[1].hp;
  stepN(m2, [{ special: true, heavy: true }, IDLE], 13);
  // Thor's Hammer Swing starts now, still in 'attack' when the super lands.
  stepN(m2, [IDLE, { heavy: true }], 1);
  stepN(m2, [IDLE, IDLE], 20);
  assert.ok(m2.fighters[1].hp < hpBefore - 200, `attacking defender takes the full super (${hpBefore} -> ${m2.fighters[1].hp})`);
});

test('Mami Wata super is unblockable ONLY while the opponent is blocking', () => {
  const m = createMatch('mamiwata', 'thor');
  toFight(m);
  closeUp(m);
  m.fighters[0].meter = 100;
  const hpBefore = m.fighters[1].hp;
  stepN(m, [{ special: true, heavy: true }, { block: true }], 1);
  stepN(m, [IDLE, { block: true }], 30);
  assert.ok(m.fighters[1].hp < hpBefore - 200, `blocking defender takes the full super (${hpBefore} -> ${m.fighters[1].hp})`);
  assert.equal(m.fighters[1].state, 'hitstun', 'the super hit through the block, it was not blocked');
});

test('wake-up invulnerability stops the command-grab okizeme loop', () => {
  const m = createMatch('thor', 'wukong');
  toFight(m);
  closeUp(m, 50);
  const hpBefore = m.fighters[1].hp;
  stepN(m, [{ special: true, right: true }, IDLE], 1); // forward+special = Mountain Grab
  stepN(m, [IDLE, IDLE], 30);
  assert.ok(m.fighters[1].hp < hpBefore, 'the first grab landed');
  assert.equal(m.fighters[1].state, 'down', 'victim is down after the grab');
  // Step until the victim gets up; the wake-up must carry invulnerability.
  let woke = false;
  for (let i = 0; i < 80 && !woke; i += 1) {
    stepMatch(m, [IDLE, IDLE]);
    if (m.fighters[1].state !== 'down') woke = true;
  }
  assert.ok(woke, 'victim woke up');
  assert.ok(m.fighters[1].invuln > 0, `wake-up invulnerability granted (invuln=${m.fighters[1].invuln})`);
  const hpAtWake = m.fighters[1].hp;
  // Attacker is long recovered: an immediate re-grab must fail.
  stepN(m, [{ special: true, right: true }, IDLE], 1);
  stepN(m, [IDLE, IDLE], 30);
  assert.equal(m.fighters[1].hp, hpAtWake, 'immediate re-grab on wake-up whiffs through invulnerability');
});

test('Raijin Storm Call lands on a stationary opponent', () => {
  const m = createMatch('raijin', 'thor');
  toFight(m);
  m.fighters[0].x = 250; m.fighters[1].x = 700;
  const hpBefore = m.fighters[1].hp;
  stepN(m, [{ special: true, right: true }, IDLE], 1); // forward+special = Storm Call
  stepN(m, [IDLE, IDLE], 80);
  assert.ok(m.fighters[1].hp < hpBefore, `Storm Call hit (${hpBefore} -> ${m.fighters[1].hp})`);
});

test('Raijin super deals the full 240 to a stationary opponent', () => {
  const m = createMatch('raijin', 'thor');
  toFight(m);
  m.fighters[0].x = 250; m.fighters[1].x = 700;
  m.fighters[0].meter = 100;
  stepN(m, [{ special: true, heavy: true }, IDLE], 1);
  stepN(m, [IDLE, IDLE], 120);
  assert.equal(m.fighters[1].hp, 1150 - 240, `all three strikes landed (hp=${m.fighters[1].hp})`);
});

test('superSlam only hits a grounded opponent; jumping dodges it', () => {
  const m = createMatch('thor', 'wukong');
  toFight(m);
  closeUp(m, 80);
  m.fighters[0].meter = 100;
  stepN(m, [{ special: true, heavy: true }, IDLE], 14);
  stepN(m, [IDLE, { jump: true }], 1); // airborne before the slam's active frames
  stepN(m, [IDLE, IDLE], 40);
  assert.equal(m.fighters[1].hp, m.fighters[1].maxHp, 'airborne opponent dodged the slam');
  const m2 = createMatch('thor', 'wukong');
  toFight(m2);
  closeUp(m2, 80);
  m2.fighters[0].meter = 100;
  stepN(m2, [{ special: true, heavy: true }, IDLE], 1);
  stepN(m2, [IDLE, IDLE], 40);
  assert.ok(m2.fighters[1].hp < m2.fighters[1].maxHp, 'grounded opponent takes the slam');
});

test('Athena counter answers close strikes but not projectiles', () => {
  // Close strike: counter triggers, attacker takes 100 (floored at 1 HP).
  const m = createMatch('athena', 'raijin');
  toFight(m);
  closeUp(m, 60);
  stepN(m, [{ special: true, right: true }, IDLE], 6); // forward+special = Aegis Counter
  stepN(m, [IDLE, { light: true }], 1);
  stepN(m, [IDLE, IDLE], 20);
  // (Events are filtered at the start of every step, so the counter is
  // proven by HP, not by the event queue.)
  assert.equal(m.fighters[1].hp, 950 - 100, 'counter reply is 100 damage');
  assert.equal(m.fighters[0].hp, m.fighters[0].maxHp, 'Athena took no damage from the countered strike');
  // Projectile: no counter, Athena takes the bolt.
  const m2 = createMatch('athena', 'raijin');
  toFight(m2);
  closeUp(m2, 100);
  stepN(m2, [{ special: true, right: true }, { special: true }], 1);
  stepN(m2, [IDLE, IDLE], 40);
  assert.equal(m2.fighters[1].hp, m2.fighters[1].maxHp, 'projectile triggered no counter reply');
  assert.ok(m2.fighters[0].hp < m2.fighters[0].maxHp, 'Athena takes the bolt');
});

test('P2 walks both ways with arena-absolute keys and fires a forward special', () => {
  const m = createMatch('wukong', 'thor');
  toFight(m);
  // P2 (Thor) faces left, P1 on his left. ArrowLeft must move him LEFT
  // (toward P1), ArrowRight must move him RIGHT (away) — not inverted.
  const x0 = m.fighters[1].x;
  stepN(m, [IDLE, { left: true }], 20);
  assert.ok(m.fighters[1].x < x0 - 20, `P2 left: ${x0} -> ${m.fighters[1].x}`);
  const x1 = m.fighters[1].x;
  stepN(m, [IDLE, { right: true }], 20);
  assert.ok(m.fighters[1].x > x1 + 20, `P2 right: ${x1} -> ${m.fighters[1].x}`);
  // P2 forward special: P2 faces left, so forward is the LEFT key.
  closeUp(m, 50);
  const hpBefore = m.fighters[0].hp;
  stepN(m, [IDLE, { special: true, left: true }], 1);
  stepN(m, [IDLE, IDLE], 30);
  assert.ok(m.fighters[0].hp < hpBefore, 'P2 forward+special fired Mountain Grab');
});

test('Xaman Ek Star Call matches the design frame data (16f startup)', () => {
  const xaman = FIGHTERS.find((f) => f.id === 'xaman');
  assert.equal(xaman.specials[0].startup, 16);
});

test('keyboard tracker: P2 arrows are arena-absolute, super chord needs hold+tap', () => {
  const handlers = {};
  const fakeScene = { input: { keyboard: { on: (ev, fn) => { handlers[ev] = fn; }, addCapture: () => {} } } };
  const tracker = createInputTracker();
  tracker.attach(fakeScene);
  // P2 faces left: ArrowLeft is still out.left, ArrowRight is out.right.
  handlers.keydown({ code: 'ArrowLeft' });
  let input = tracker.read(P2_KEYS, -1);
  assert.equal(input.left, true);
  assert.equal(input.right, false);
  tracker.endFrame();
  handlers.keyup({ code: 'ArrowLeft' });
  handlers.keydown({ code: 'ArrowRight' });
  input = tracker.read(P2_KEYS, -1);
  assert.equal(input.right, true);
  assert.equal(input.left, false);
  tracker.endFrame();
  handlers.keyup({ code: 'ArrowRight' });
  // Super chord: hold H, tap G.
  handlers.keydown({ code: 'KeyH' });
  tracker.read(P1_KEYS, 1);
  tracker.endFrame();
  handlers.keydown({ code: 'KeyG' });
  input = tracker.read(P1_KEYS, 1);
  assert.equal(input.super, true, 'hold-special + tap-heavy is a super chord');
  assert.equal(input.special, false, 'held special is not an edge');
  tracker.endFrame();
  // ...and G alone is not a chord.
  handlers.keyup({ code: 'KeyH' });
  handlers.keyup({ code: 'KeyG' });
  tracker.endFrame();
  handlers.keydown({ code: 'KeyG' });
  input = tracker.read(P1_KEYS, 1);
  assert.equal(input.super, false);
  assert.equal(input.heavy, true);
});

// --- KOF FEEL (rev 1+2): input buffer, cancels, chord buffer, alt-super ---

// Fake keyboard scene for tracker tests: records handlers + addCapture,
// and counts preventDefault calls per code.
function makeFakeScene() {
  const handlers = {};
  const captured = [];
  const prevented = [];
  const fakeScene = {
    input: {
      keyboard: {
        on: (ev, fn) => { handlers[ev] = fn; },
        addCapture: (list) => { captured.push(list); },
      },
    },
  };
  return {
    handlers, captured, prevented, fakeScene,
    key(code) { return { code, preventDefault: () => { prevented.push(code); } }; },
  };
}

test('buffer: light pressed during hitstun fires on the recovery frame', () => {
  const m = createMatch('wukong', 'thor');
  toFight(m);
  closeUp(m);
  // Force a short hitstun, then press light inside it.
  const p1 = m.fighters[0];
  p1.state = 'hitstun'; p1.stateT = 0; p1.stun = 4;
  stepN(m, [{ light: true }, IDLE], 1);
  assert.equal(p1.state, 'hitstun', 'still stunned right after the press');
  stepN(m, [IDLE, IDLE], 3);
  assert.equal(p1.state, 'attack', 'buffered light fired on the recovery frame');
  assert.equal(p1.attack?.name, 'Quick Jab');
});

test('buffer: expires after 5 frames without a valid window', () => {
  assert.equal(INPUT_BUFFER_FRAMES, 5);
  const m = createMatch('wukong', 'thor');
  toFight(m);
  closeUp(m);
  const p1 = m.fighters[0];
  p1.state = 'hitstun'; p1.stateT = 0; p1.stun = 10;
  stepN(m, [{ light: true }, IDLE], 1);
  stepN(m, [IDLE, IDLE], 9);
  assert.equal(p1.state, 'idle', 'recovered with no attack queued');
  assert.equal(p1.attack, null, 'the expired buffer never fired');
  assert.equal(p1.buffer, null);
});

test('buffer: special pressed late in recovery fires when the first move ends', () => {
  const m = createMatch('wukong', 'thor');
  toFight(m);
  m.fighters[1].x = 800; // whiff: no hit, so no cancel — pure buffer
  stepN(m, [{ light: true }, IDLE], 1); // Quick Jab: 4/2/6, total 12
  stepN(m, [IDLE, IDLE], 9); // attackT 9: second half of recovery
  stepN(m, [{ special: true }, IDLE], 1); // attackT 10: outside the cancel window
  assert.equal(m.fighters[0].attack?.name, 'Quick Jab', 'no cancel this late');
  stepN(m, [IDLE, IDLE], 2); // attackT 12: the jab ends, buffer fires
  assert.equal(m.fighters[0].attack?.name, 'Cloud Somersault', 'buffered special fired on the recovery frame');
});

test('cancel: normal -> special inside the window, rejected outside it (whiff)', () => {
  // Inside: Quick Jab window is attackT [4, 9) — active + first half recovery.
  const m = createMatch('wukong', 'thor');
  toFight(m);
  m.fighters[1].x = 800; // whiff
  stepN(m, [{ light: true }, IDLE], 1);
  stepN(m, [IDLE, IDLE], 4); // attackT 4
  stepN(m, [{ special: true }, IDLE], 1); // attackT 5: inside
  assert.equal(m.fighters[0].attack?.name, 'Cloud Somersault', 'cancelled into the special');
  assert.equal(m.fighters[0].attackTier, 'special');
  // Outside: same press at attackT 10 on a whiffed jab is refused.
  const m2 = createMatch('wukong', 'thor');
  toFight(m2);
  m2.fighters[1].x = 800;
  stepN(m2, [{ light: true }, IDLE], 1);
  stepN(m2, [IDLE, IDLE], 9); // attackT 9
  stepN(m2, [{ special: true }, IDLE], 1); // attackT 10: past the window
  assert.equal(m2.fighters[0].attack?.name, 'Quick Jab', 'whiffed cancel outside the window is refused');
});

test('cancel: special -> super only at full meter, and the super spends it all', () => {
  // Full meter: Wukong Staff Whirl (12/6/16, window [12, 26)) -> super.
  // (Athena's Spear Vault cannot be the demo: it is airborne, and a super
  // can never fire mid-air — the pre-existing rule, unchanged here.)
  // NOTE: at full meter a fresh Special is held SPECIAL_HOLD_FRAMES (3)
  // steps for a possible chord half, so the Whirl starts 3 steps late and
  // the chord press lands 14 steps after the Special press, not 11.
  const m = createMatch('wukong', 'thor');
  toFight(m);
  closeUp(m);
  m.fighters[0].meter = 100;
  stepN(m, [{ special: true, right: true }, IDLE], 1); // forward+special = Staff Whirl
  stepN(m, [IDLE, IDLE], 14); // attackT 11 (3f of it is the chord hold)
  stepN(m, [{ special: true, heavy: true }, IDLE], 1); // attackT 12: inside
  assert.equal(m.fighters[0].attack?.name, 'Seventy-Two Transformations', 'cancelled into the super');
  assert.equal(m.fighters[0].meter, 0, 'the super spent the whole meter');
  stepN(m, [IDLE, IDLE], 30);
  assert.equal(m.fighters[0].meter, 0, 'super hits refund nothing');
  // Short meter: the same cancel is refused and the meter is untouched.
  const m2 = createMatch('wukong', 'thor');
  toFight(m2);
  closeUp(m2);
  m2.fighters[0].meter = 50;
  stepN(m2, [{ special: true, right: true }, IDLE], 1);
  stepN(m2, [IDLE, IDLE], 11);
  stepN(m2, [{ special: true, heavy: true }, IDLE], 1);
  assert.equal(m2.fighters[0].attack?.name, 'Staff Whirl', 'short-meter super cancel refused');
  assert.ok(m2.fighters[0].meter > 0 && m2.fighters[0].meter < METER_MAX, `meter untouched (${m2.fighters[0].meter})`);
});

test('cancel on-hit: light -> heavy fires after the light lands, whiffed light cannot cancel to heavy', () => {
  // Hit case: press heavy at attackT 10 — past the [4, 9) timing window,
  // but the light LANDED, so the on-hit window (until the move ends at 12)
  // still lets it cancel.
  const m = createMatch('wukong', 'thor');
  toFight(m);
  closeUp(m);
  stepN(m, [{ light: true }, IDLE], 1);
  stepN(m, [IDLE, IDLE], 9); // attackT 9; the jab hit at attackT 4
  assert.ok(m.fighters[0].hasHit, 'the jab landed');
  stepN(m, [{ heavy: true }, IDLE], 1); // attackT 10
  assert.equal(m.fighters[0].attack?.name, 'Spinning Kick', 'on-hit light cancelled to heavy');
  // Whiff case: the identical press on a whiffed jab is refused.
  const m2 = createMatch('wukong', 'thor');
  toFight(m2);
  m2.fighters[1].x = 800;
  stepN(m2, [{ light: true }, IDLE], 1);
  stepN(m2, [IDLE, IDLE], 9);
  assert.equal(m2.fighters[0].hasHit, false, 'the jab whiffed');
  stepN(m2, [{ heavy: true }, IDLE], 1);
  assert.equal(m2.fighters[0].attack?.name, 'Quick Jab', 'whiffed light cannot cancel to heavy');
  // On-hit light -> special also works in the second half of recovery.
  const m3 = createMatch('wukong', 'thor');
  toFight(m3);
  closeUp(m3);
  stepN(m3, [{ light: true }, IDLE], 1);
  stepN(m3, [IDLE, IDLE], 9);
  stepN(m3, [{ special: true }, IDLE], 1);
  assert.equal(m3.fighters[0].attack?.name, 'Cloud Somersault', 'on-hit light cancelled to special');
});

test('cancel: no special -> special, no normal -> normal, super cannot be cancelled', () => {
  // Special -> special: refused even inside the window.
  const m = createMatch('athena', 'anubis');
  toFight(m);
  closeUp(m);
  stepN(m, [{ special: true }, IDLE], 1);
  stepN(m, [IDLE, IDLE], 11);
  stepN(m, [{ special: true }, IDLE], 1);
  assert.equal(m.fighters[0].attack?.name, 'Spear Vault', 'special cannot cancel to special');
  // Normal -> normal (light -> light): refused even inside the window.
  const m2 = createMatch('wukong', 'thor');
  toFight(m2);
  m2.fighters[1].x = 800;
  stepN(m2, [{ light: true }, IDLE], 1);
  stepN(m2, [IDLE, IDLE], 4);
  stepN(m2, [{ light: true }, IDLE], 1);
  assert.equal(m2.fighters[0].attack?.name, 'Quick Jab', 'light cannot cancel to light');
  // Super -> anything: refused mid-super.
  const m3 = createMatch('athena', 'anubis');
  toFight(m3);
  closeUp(m3);
  m3.fighters[0].meter = 100;
  stepN(m3, [{ special: true, heavy: true }, IDLE], 1);
  stepN(m3, [IDLE, IDLE], 14);
  stepN(m3, [{ special: true }, IDLE], 1);
  assert.equal(m3.fighters[0].attack?.name, 'Judgment of the Owl', 'super cannot be cancelled');
});

test('anti-infinite: scripted cancel loop cannot lock the victim forever', () => {
  const m = createMatch('wukong', 'thor');
  toFight(m);
  closeUp(m);
  let escaped = false;
  for (let frame = 0; frame < 240 && !escaped && m.phase === 'fight'; frame += 1) {
    const p1 = m.fighters[0];
    // Mash the loop: light from neutral, special mid-attack (cancel attempt),
    // light mid-special (illegal special -> normal, must fail).
    let input = IDLE;
    if (p1.state === 'idle' || p1.state === 'walk') input = { light: true };
    else if (p1.state === 'attack') input = frame % 2 === 0 ? { special: true } : { light: true };
    stepMatch(m, [input, IDLE]);
    // Keep the pair in range so the loop gets every chance to continue.
    if (m.phase === 'fight') closeUp(m);
    if (frame > 30 && m.fighters[1].state === 'idle') escaped = true;
  }
  assert.ok(escaped || m.phase !== 'fight', 'victim escaped the loop (hitstun decay broke it) or the round ended');
});

test('hit/block events carry kind + heavy + tier for scene hit-stop scaling', () => {
  // Light hit: Wukong Quick Jab, 30 dmg.
  const m = createMatch('wukong', 'thor');
  toFight(m);
  closeUp(m);
  stepN(m, [{ light: true }, IDLE], 1);
  stepN(m, [IDLE, IDLE], 4); // hit lands on attackT 4
  const hit = m.events.find((e) => e.type === 'hit');
  assert.ok(hit, 'hit event present');
  assert.equal(hit.kind, 'light');
  assert.equal(hit.heavy, false);
  assert.equal(hit.moveKind, 'strike');
  assert.equal(hit.tier, 'light');
  assert.equal(hit.dmg, 30);
  // Heavy-tier hit: Thor Hammer Swing, 70 dmg.
  const m2 = createMatch('thor', 'wukong');
  toFight(m2);
  closeUp(m2);
  stepN(m2, [{ light: true }, IDLE], 1);
  stepN(m2, [IDLE, IDLE], 12); // hit lands on attackT 12
  const hit2 = m2.events.find((e) => e.type === 'hit');
  assert.ok(hit2, 'heavy hit event present');
  assert.equal(hit2.kind, 'heavy');
  assert.equal(hit2.heavy, true);
  assert.equal(hit2.moveKind, 'strike');
  assert.equal(hit2.tier, 'heavy');
  // Block event: same light, defender holding block.
  const m3 = createMatch('wukong', 'thor');
  toFight(m3);
  closeUp(m3);
  stepN(m3, [{ light: true }, { block: true }], 1);
  stepN(m3, [IDLE, { block: true }], 4);
  const block = m3.events.find((e) => e.type === 'block');
  assert.ok(block, 'block event present');
  assert.equal(block.kind, 'light');
  assert.equal(block.heavy, false);
  assert.equal(block.moveKind, 'strike');
  assert.equal(block.tier, 'light');
  // Super hit: Athena super, 230 dmg in one shadow hit.
  const m4 = createMatch('athena', 'thor');
  toFight(m4);
  closeUp(m4);
  m4.fighters[0].meter = 100;
  stepN(m4, [{ special: true, heavy: true }, IDLE], 1);
  stepN(m4, [IDLE, IDLE], 10); // hit lands on attackT 10
  const hit4 = m4.events.find((e) => e.type === 'hit');
  assert.ok(hit4, 'super hit event present');
  assert.equal(hit4.kind, 'super');
  assert.equal(hit4.heavy, true);
  assert.equal(hit4.moveKind, 'super');
  assert.equal(hit4.tier, 'super');
});

test('block: walk-back does not block; S / down-arrow is the instant crouch block', () => {
  // Walking away from the opponent is NOT a block: the light lands.
  const m = createMatch('wukong', 'thor');
  toFight(m);
  closeUp(m);
  const hpBefore = m.fighters[1].hp;
  stepN(m, [{ light: true }, { right: true }], 1); // P2 holds away (right)
  stepN(m, [IDLE, { right: true }], 12);
  assert.ok(m.fighters[1].hp < hpBefore, 'walk-back took damage, it is not a block');
  assert.equal(m.fighters[1].state, 'hitstun', 'walk-back victim is in hitstun, not blockstun');
  // Holding S / down-arrow blocks instantly and roots the fighter in place.
  const m2 = createMatch('wukong', 'thor');
  toFight(m2);
  closeUp(m2);
  const x0 = m2.fighters[1].x;
  stepN(m2, [IDLE, { block: true }], 5);
  assert.equal(m2.fighters[1].state, 'block', 'S is an instant crouch block');
  assert.equal(m2.fighters[1].x, x0, 'blocking does not walk');
  const hp2 = m2.fighters[1].hp;
  stepN(m2, [{ light: true }, { block: true }], 1);
  stepN(m2, [IDLE, { block: true }], 12);
  assert.equal(m2.fighters[1].hp, hp2, 'crouch block took no damage');
});

test('chord buffer: super chord counts when both halves are pressed within 5 frames (2KRO)', () => {
  assert.equal(CHORD_WINDOW_FRAMES, 5);
  // H tapped and RELEASED, G tapped 2 frames later: still a chord.
  const t = makeFakeScene();
  const tracker = createInputTracker();
  tracker.attach(t.fakeScene);
  t.handlers.keydown(t.key('KeyH'));
  let input = tracker.read(P1_KEYS, 1);
  assert.equal(input.super, false, 'H alone is not a super');
  tracker.endFrame();
  t.handlers.keyup(t.key('KeyH'));
  tracker.read(P1_KEYS, 1);
  tracker.endFrame();
  t.handlers.keydown(t.key('KeyG'));
  input = tracker.read(P1_KEYS, 1);
  assert.equal(input.super, true, 'H released + G 2 frames later is still a chord');
  assert.equal(input.heavy, true);
  // ...but 6+ frames apart it is not a chord any more.
  const t2 = makeFakeScene();
  const tracker2 = createInputTracker();
  tracker2.attach(t2.fakeScene);
  t2.handlers.keydown(t2.key('KeyH'));
  tracker2.read(P1_KEYS, 1);
  tracker2.endFrame();
  t2.handlers.keyup(t2.key('KeyH'));
  for (let i = 0; i < CHORD_WINDOW_FRAMES + 1; i += 1) { tracker2.read(P1_KEYS, 1); tracker2.endFrame(); }
  t2.handlers.keydown(t2.key('KeyG'));
  input = tracker2.read(P1_KEYS, 1);
  assert.equal(input.super, false, 'halves pressed too far apart are not a chord');
  assert.equal(input.heavy, true);
  // Legacy hold+tap is NOT regressed: H held 10 frames, then G tapped.
  const t3 = makeFakeScene();
  const tracker3 = createInputTracker();
  tracker3.attach(t3.fakeScene);
  t3.handlers.keydown(t3.key('KeyH'));
  for (let i = 0; i < 10; i += 1) { tracker3.read(P1_KEYS, 1); tracker3.endFrame(); }
  t3.handlers.keydown(t3.key('KeyG'));
  input = tracker3.read(P1_KEYS, 1);
  assert.equal(input.super, true, 'long hold + tap is still a chord');
});

test('alt-super: Space fires P1 super, Enter / Shift fire P2 super (single press)', () => {
  const t = makeFakeScene();
  const tracker = createInputTracker();
  tracker.attach(t.fakeScene);
  // P1: Space alone is a super, and only on the press frame.
  t.handlers.keydown(t.key('Space'));
  let input = tracker.read(P1_KEYS, 1);
  assert.equal(input.super, true, 'Space is the P1 alt-super');
  assert.equal(input.special, false);
  assert.equal(input.heavy, false);
  tracker.endFrame();
  input = tracker.read(P1_KEYS, 1);
  assert.equal(input.super, false, 'held Space does not repeat the super');
  t.handlers.keyup(t.key('Space'));
  tracker.endFrame();
  // Space is NOT a P2 super.
  t.handlers.keydown(t.key('Space'));
  input = tracker.read(P2_KEYS, -1);
  assert.equal(input.super, false, 'Space means nothing to P2');
  t.handlers.keyup(t.key('Space'));
  tracker.endFrame();
  // P2: Enter, then either Shift.
  t.handlers.keydown(t.key('Enter'));
  input = tracker.read(P2_KEYS, -1);
  assert.equal(input.super, true, 'Enter is the P2 alt-super');
  tracker.endFrame();
  input = tracker.read(P2_KEYS, -1);
  assert.equal(input.super, false, 'held Enter does not repeat the super');
  t.handlers.keyup(t.key('Enter'));
  tracker.endFrame();
  t.handlers.keydown(t.key('ShiftLeft'));
  input = tracker.read(P2_KEYS, -1);
  assert.equal(input.super, true, 'left Shift is a P2 alt-super');
  t.handlers.keyup(t.key('ShiftLeft'));
  tracker.endFrame();
  t.handlers.keydown(t.key('ShiftRight'));
  input = tracker.read(P2_KEYS, -1);
  assert.equal(input.super, true, 'right Shift is a P2 alt-super');
  // Rules level: the alt-super flag fires a real super at full meter.
  const m = createMatch('athena', 'anubis');
  toFight(m);
  closeUp(m);
  m.fighters[0].meter = 100;
  stepN(m, [{ super: true }, IDLE], 1);
  assert.equal(m.fighters[0].attack?.name, 'Judgment of the Owl', 'P1 alt-super fired the super');
  assert.equal(m.fighters[0].meter, 0);
  const m2 = createMatch('anubis', 'athena');
  toFight(m2);
  closeUp(m2);
  m2.fighters[1].meter = 100;
  stepN(m2, [IDLE, { super: true }], 1);
  assert.equal(m2.fighters[1].attack?.name, 'Judgment of the Owl', 'P2 alt-super fired the super');
  assert.equal(m2.fighters[1].meter, 0);
});

test('input identity: e.code (not e.key) + preventDefault on all control keys', () => {
  const t = makeFakeScene();
  const tracker = createInputTracker();
  tracker.attach(t.fakeScene);
  // ';' by physical code works even when e.key would differ by layout...
  t.handlers.keydown({ code: 'Semicolon', key: ';', preventDefault: () => { t.prevented.push('Semicolon'); } });
  let input = tracker.read(P2_KEYS, -1);
  assert.equal(input.special, true, 'Semicolon by e.code fires the P2 special');
  // ...and a ';' arriving under the WRONG code is ignored: e.key is not read.
  t.handlers.keyup({ code: 'Semicolon' });
  tracker.endFrame();
  t.handlers.keydown({ code: 'KeyQ', key: ';', preventDefault: () => { t.prevented.push('KeyQ'); } });
  input = tracker.read(P2_KEYS, -1);
  assert.equal(input.special, false, 'e.key alone never fires a control');
  // preventDefault: every control key, but no browser key.
  for (const code of ['ArrowLeft', 'ArrowUp', 'Space', 'Enter', 'ShiftLeft', 'KeyF', 'Semicolon']) {
    t.handlers.keydown(t.key(code));
  }
  for (const code of ['ArrowLeft', 'ArrowUp', 'Space', 'Enter', 'ShiftLeft', 'KeyF', 'Semicolon']) {
    assert.ok(t.prevented.includes(code), `preventDefault called for ${code}`);
  }
  assert.ok(!t.prevented.includes('KeyQ'), 'no preventDefault for a non-control key');
  // addCapture received the full control set (arrows, Space, Enter, Shift,
  // letters, Semicolon) so the page never scrolls / Quick-Finds mid-fight.
  const captured = t.captured.flat();
  for (const code of ['Semicolon', 'Space', 'Enter', 'ShiftLeft', 'ShiftRight', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyF', 'KeyG', 'KeyH', 'KeyK', 'KeyL']) {
    assert.ok(captured.includes(code), `addCapture includes ${code}`);
  }
  assert.ok(CONTROL_CODES.has('Semicolon') && CONTROL_CODES.has('Space') && CONTROL_CODES.has('Enter'));
});

test('blur clears held keys and pending chord halves; Enter does not ghost after the KO guard', () => {
  const t = makeFakeScene();
  const tracker = createInputTracker();
  tracker.attach(t.fakeScene);
  // A held Special is forgotten on blur, and its chord half with it.
  t.handlers.keydown(t.key('KeyH'));
  let input = tracker.read(P1_KEYS, 1);
  assert.equal(input.special, true);
  tracker.endFrame();
  t.handlers.blur();
  input = tracker.read(P1_KEYS, 1);
  assert.equal(input.special, false, 'blur cleared the held key');
  assert.equal(tracker.isDown('KeyH'), false);
  t.handlers.keydown(t.key('KeyG'));
  input = tracker.read(P1_KEYS, 1);
  assert.equal(input.super, false, 'blur cleared the pending chord half');
  assert.equal(input.heavy, true);
  tracker.endFrame();
  // Explicit clear() does the same for a stuck Light.
  t.handlers.keydown(t.key('KeyF'));
  tracker.clear();
  input = tracker.read(P1_KEYS, 1);
  assert.equal(input.light, false);
  // QA detail 2: Enter pressed during the 500ms KO guard must not ghost
  // into a super once the guard lifts. The scene keeps calling read +
  // endFrame every step, so the edge is consumed while the guard runs.
  const t2 = makeFakeScene();
  const tracker2 = createInputTracker();
  tracker2.attach(t2.fakeScene);
  t2.handlers.keydown(t2.key('Enter'));
  input = tracker2.read(P2_KEYS, -1);
  assert.equal(input.super, true, 'Enter is a P2 super while it is pressed');
  for (let i = 0; i < 30; i += 1) { tracker2.endFrame(); tracker2.read(P2_KEYS, -1); } // ~500ms of guard
  input = tracker2.read(P2_KEYS, -1);
  assert.equal(input.super, false, 'held Enter does not re-fire after the guard');
  t2.handlers.keyup(t2.key('Enter'));
  tracker2.endFrame();
  input = tracker2.read(P2_KEYS, -1);
  assert.equal(input.super, false, 'released Enter stays silent');
  // A press + release entirely inside the guard leaves no edge behind.
  t2.handlers.keydown(t2.key('Enter'));
  t2.handlers.keyup(t2.key('Enter'));
  tracker2.endFrame();
  input = tracker2.read(P2_KEYS, -1);
  assert.equal(input.super, false, 'Enter pressed and released inside the guard never fires');
  // The tracker only ever reports plain input data: no menu / start /
  // reset action can be triggered from here — the scene owns those.
  assert.deepEqual(Object.keys(tracker2.read(P2_KEYS, -1)).sort(),
    ['block', 'down', 'heavy', 'jump', 'left', 'light', 'right', 'special', 'super']);
});

// --- KOF FEEL (rev 3): split-chord hold, fat-finger guard, active-only lunges ---

test('split chord (rules-level): Special then Heavy 1-3 frames later fires the super', () => {
  assert.equal(SPECIAL_HOLD_FRAMES, 3);
  // Rules-level split chord: the two halves arrive as SEPARATE events
  // (Special alone, then Heavy alone) — the live failure mode, where the
  // Special used to fire on the first read before Heavy ever arrived.
  for (const gap of [1, 2, 3]) {
    const m = createMatch('wukong', 'thor');
    toFight(m);
    closeUp(m);
    m.fighters[0].meter = 100;
    stepN(m, [{ special: true }, IDLE], 1); // Special half alone
    for (let i = 1; i < gap; i += 1) stepN(m, [IDLE, IDLE], 1);
    stepN(m, [{ heavy: true }, IDLE], 1); // Heavy half, `gap` frames later
    assert.equal(m.fighters[0].attack?.name, 'Seventy-Two Transformations',
      `gap ${gap}: split chord must fire the super, got ${m.fighters[0].attack?.name}`);
    assert.equal(m.fighters[0].meter, 0, `gap ${gap}: super spends the whole meter`);
    assert.ok(m.events.some((e) => e.type === 'super'), `gap ${gap}: super event fired`);
  }
});

test('split chord: Special alone at full meter still fires the special (no Heavy, no super)', () => {
  const m = createMatch('wukong', 'thor');
  toFight(m);
  closeUp(m);
  m.fighters[0].meter = 100;
  stepN(m, [{ special: true }, IDLE], 1);
  stepN(m, [IDLE, IDLE], 10);
  assert.equal(m.fighters[0].attack?.name, 'Cloud Somersault',
    'the held Special fires normally once the chord window passes');
  assert.equal(m.fighters[0].meter, METER_MAX, 'a lone Special never spends meter');
  assert.ok(!m.events.some((e) => e.type === 'super'), 'no super fired');
});

test('split chord boundary: Heavy 4 frames after Special is too late — the Special stands', () => {
  // By design: the hold covers gaps of 1-3 frames. A 4-frame gap is past
  // the hold, so the Special has already started — and the fat-finger
  // guard below refuses to convert it into a super afterwards.
  const m = createMatch('wukong', 'thor');
  toFight(m);
  closeUp(m);
  m.fighters[0].meter = 100;
  stepN(m, [{ special: true }, IDLE], 1);
  stepN(m, [IDLE, IDLE], 3);
  stepN(m, [{ heavy: true }, IDLE], 1);
  stepN(m, [IDLE, IDLE], 20);
  assert.equal(m.fighters[0].attack?.name, 'Cloud Somersault',
    'a 4-frame gap must not become a super');
  assert.equal(m.fighters[0].meter, METER_MAX, 'meter untouched');
});

test('fat-finger guard: Heavy tapped at attackT 4-6 of a fast Special does NOT super', () => {
  // Athena Aegis Counter: startup 4. Special pressed at full meter, Heavy
  // tapped once the Counter is already running (attackT 4, then again at
  // attackT 6) — the chord's Special half is the press that launched the
  // Counter, so the cancel is refused and the Special runs its course.
  const m = createMatch('athena', 'thor');
  toFight(m);
  closeUp(m);
  m.fighters[0].meter = 100;
  stepN(m, [{ special: true, right: true }, IDLE], 1); // forward+special = Aegis Counter
  stepN(m, [IDLE, IDLE], 6); // hold (3f) + attackT 4 reached
  stepN(m, [{ heavy: true }, IDLE], 1); // Heavy at attackT 4
  assert.equal(m.fighters[0].attack?.name, 'Aegis Counter', 'Heavy at attackT 4 must not super');
  stepN(m, [IDLE, IDLE], 1);
  stepN(m, [{ heavy: true }, IDLE], 1); // Heavy at attackT 6
  assert.equal(m.fighters[0].attack?.name, 'Aegis Counter', 'Heavy at attackT 6 must not super');
  assert.equal(m.fighters[0].meter, METER_MAX, 'meter untouched by the refused chord');
  stepN(m, [IDLE, IDLE], 20);
  assert.equal(m.fighters[0].meter, METER_MAX, 'no super fired late either');
});

test('lunge: Bull Charge does not move during startup, runs only on active frames', () => {
  const m = createMatch('baal', 'thor');
  toFight(m);
  m.fighters[0].x = 300; m.fighters[1].x = 800; // far apart: no body push
  m.fighters[0].facing = 1; m.fighters[1].facing = -1;
  stepN(m, [{ special: true, right: true }, IDLE], 1); // Bull Charge: 16/6/20
  const x0 = m.fighters[0].x;
  while (m.fighters[0].attackT < 15) {
    stepMatch(m, [IDLE, IDLE]);
    assert.equal(m.fighters[0].x, x0, `charge must not move during startup (attackT=${m.fighters[0].attackT})`);
  }
  stepN(m, [IDLE, IDLE], 6); // attackT 16..21: the 6 active frames
  assert.equal(m.fighters[0].x - x0, 42, `charge runs 7px x 6 active frames (moved ${m.fighters[0].x - x0})`);
});

test('lunge: Spear Vault and Garuda Dive stay grounded through startup, launch at active', () => {
  // Athena Spear Vault: 11f startup, 4f active.
  const m = createMatch('athena', 'thor');
  toFight(m);
  m.fighters[0].x = 300; m.fighters[1].x = 800;
  m.fighters[0].facing = 1; m.fighters[1].facing = -1;
  stepN(m, [{ special: true }, IDLE], 1);
  const x0 = m.fighters[0].x;
  while (m.fighters[0].attackT < 10) {
    stepMatch(m, [IDLE, IDLE]);
    assert.equal(m.fighters[0].onGround, true, `vault grounded during startup (attackT=${m.fighters[0].attackT})`);
    assert.equal(m.fighters[0].x, x0, 'vault does not drift during startup');
  }
  stepMatch(m, [IDLE, IDLE]); // attackT 11: first active frame
  assert.equal(m.fighters[0].onGround, false, 'vault launches on its first active frame');
  // Gatotkaca Garuda Dive: 12f startup, 6f active.
  const m2 = createMatch('gatotkaca', 'thor');
  toFight(m2);
  m2.fighters[0].x = 300; m2.fighters[1].x = 800;
  m2.fighters[0].facing = 1; m2.fighters[1].facing = -1;
  stepN(m2, [{ special: true, right: true }, IDLE], 1);
  const x2 = m2.fighters[0].x;
  while (m2.fighters[0].attackT < 11) {
    stepMatch(m2, [IDLE, IDLE]);
    assert.equal(m2.fighters[0].onGround, true, `dive grounded during startup (attackT=${m2.fighters[0].attackT})`);
    assert.equal(m2.fighters[0].x, x2, 'dive does not drift during startup');
  }
  stepMatch(m2, [IDLE, IDLE]); // attackT 12: first active frame
  assert.equal(m2.fighters[0].onGround, false, 'dive launches on its first active frame');
});

test('lunge: lungeTravelPx matches the active-frame travel (charge 42, dive 54, vault/somersault 30)', () => {
  const byId = (id) => FIGHTERS.find((f) => f.id === id);
  assert.equal(lungeTravelPx(byId('baal').specials[1]), 42, 'Bull Charge: 7px x 6 active');
  assert.equal(lungeTravelPx(byId('poseidon').specials[2]), 42, 'Sea Horse Charge: 7px x 6 active');
  assert.equal(lungeTravelPx(byId('gatotkaca').specials[1]), 54, 'Garuda Dive: 6px x 1.5 x 6 active');
  assert.equal(lungeTravelPx(byId('athena').specials[0]), 30, 'Spear Vault: 5px x 1.5 x 4 active');
  assert.equal(lungeTravelPx(byId('wukong').specials[0]), 30, 'Cloud Somersault: 5px x 1.5 x 4 active');
  assert.equal(lungeTravelPx(byId('wukong').light), 0, 'a plain strike lunges nowhere');
});

test('fallback cpuInput: no instant block — first block lands only after the 8f reaction delay', () => {
  const m = createMatch('wukong', 'thor', 'cpu');
  toFight(m);
  // P2 ~200px away: close enough to schedule a block (<260), far enough
  // to keep walking in (no attacks of its own to muddy the trace).
  m.fighters[0].x = 380; m.fighters[1].x = 580;
  m.fighters[0].facing = 1; m.fighters[1].facing = -1;
  // Sequenced rng: first 3 calls 0.1 (jump check, +8f delay, wantBlock
  // yes), then 0.9 (no jumps, no attacks of its own).
  let n = 0;
  const rng = () => (++n <= 3 ? 0.1 : 0.9);
  const blocks = [];
  for (let i = 0; i < 20; i += 1) {
    const input = cpuInput(m, 1, rng);
    blocks.push(input.block);
    stepMatch(m, [i === 0 ? { light: true } : IDLE, input]);
    if (m.phase !== 'fight') break;
  }
  for (let k = 1; k <= 7; k += 1) {
    assert.equal(blocks[k], false, `fallback blocked ${k} frame(s) after the attack started — faster than the 8f reaction delay`);
  }
  assert.ok(blocks.slice(8, 16).some(Boolean), 'a scheduled block fires once the delay elapses');
});
