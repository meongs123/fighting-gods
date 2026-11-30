// FIGHTING GODS — VS CPU brain (rules/cpu.js).
// A fair, human-like opponent for 1P vs CPU mode. Plain module, no Phaser
// import, no DOM. Testable with `node --test`.
//
// The controller ONLY ever returns an input object in the exact shape the
// rules accept (see rules/fight.js stepFighter + input.js createInputTracker):
//   { left, right, jump, block, down, light, heavy, special, super }
// All fields are booleans. left/right are ARENA-ABSOLUTE (the rules resolve
// them against facing), light/heavy/special/jump are edge-triggered (true
// for exactly one frame), block/down are held. It never touches match state
// directly — it only reads what a human player can see on screen
// (positions, states, meter, projectiles, telegraphs) and answers with
// inputs, so it is bound by the same frame data, hitstun, juggle cap and
// meter rules as a human.
//
// Fairness, by design:
//   - Reaction delay: when the opponent starts an attack, the block is only
//     SCHEDULED, and fires 8-12 frames later — never frame-perfect, and
//     only ~50% of the time even then. The AI never reads the opponent's
//     input, only the opponent's public state (same as a human watching).
//   - Decisions are re-rolled only every 6-12 frames (a "thinking tick"),
//     with random jitter, so the AI hesitates, whiffs and walks into range
//     like a person instead of re-optimising every frame.
//   - Super fires ONLY at meter 100 and only at close range.
//   - After taking a hit the AI backs off for a short beat instead of
//     instantly answering.
//   - No infinite combos: it cannot act during hitstun/blockstun/attack,
//     and it pauses after each of its own attacks for the move's full
//     duration plus a human beat.
//
// Move choice is DATA-DRIVEN from fighters.js (range, kind, startup /
// active / recovery of each fighter's light, heavy, specials and super).
// Nothing is hard-coded per fighter name: the same brain plays all 12.
//
// Usage (scene, see the integration note in the report):
//   import { createCpuController } from '../rules/cpu.js';
//   const cpu = createCpuController();            // once, in create()
//   const p2Input = cpu.nextInput(match, 1);      // every frame, mode 'cpu'
//   cpu.reset();                                  // on every new round

import { METER_MAX } from '../fighters.js';
import { lungeTravelPx } from './fight.js';

// Input fields stepMatch understands. Anything else is rejected by the
// test-suite; keep this list in sync with rules/fight.js + input.js.
const INPUT_FIELDS = ['left', 'right', 'jump', 'block', 'down', 'light', 'heavy', 'special', 'super'];

function blankInput() {
  return { left: false, right: false, jump: false, block: false, down: false, light: false, heavy: false, special: false, super: false };
}

// Kinds the engine treats as melee strikes (hitbox vs hurtbox). Anything
// else is a utility / ranged kind and gets its own range rule below.
const MELEE_KINDS = new Set(['strike', 'multihit', 'lift', 'feint', 'counter']);

// Effective melee reach of a move: the engine's attack hitbox starts at the
// attacker's front edge (width/2) and extends `range` px, and it only needs
// to touch the defender's hurtbox (which reaches width/2 toward us).
function effRange(move, me, foe) {
  if (!move) return 0;
  return move.range + (me.def.width + foe.def.width) / 2;
}

function totalFrames(move) {
  return (move.startup || 0) + (move.active || 0) + (move.recovery || 0);
}

// Input that fires specials[i]: neutral = special alone, forward = special +
// the toward key, down/back = special + down. (rules/fight.js stepFighter.)
function specialInput(index, towardKey) {
  const input = blankInput();
  input.special = true;
  if (index === 1) input[towardKey] = true;
  else if (index === 2) input.down = true;
  return input;
}

export function createCpuController(rng = Math.random) {
  // --- persistent brain state (all cleared by reset()) ---
  let frame = 0;
  let lastHp = -1;
  let lastOppAttack = null;
  let lastFoeAttackEnd = -1e9; // frame the opponent's last attack ended
  let reactAt = -1;        // frame at which a scheduled block may start
  let wantBlock = false;   // the scheduled block was rolled "yes"
  let blockUntil = -1;     // holding block through this frame
  let retreatUntil = -1;   // backing off after taking a hit, through frame
  let dodgeUntil = -1;     // walking away from a telegraphed strike
  let nextDecisionAt = 0;  // next "thinking tick"
  let holdMove = 'none';   // 'toward' | 'away' | 'none', held between ticks
  let holdJump = false;    // jump on the next frame (edge-triggered)

  function reset() {
    frame = 0;
    lastHp = -1;
    lastOppAttack = null;
    lastFoeAttackEnd = -1e9;
    reactAt = -1;
    wantBlock = false;
    blockUntil = -1;
    retreatUntil = -1;
    dodgeUntil = -1;
    nextDecisionAt = 0;
    holdMove = 'none';
    holdJump = false;
  }

  // Pick an eligible special for this fighter at this distance, or null.
  // Eligibility comes only from the move data (kind + range) and public
  // match state — no per-fighter name checks anywhere.
  function pickSpecial(me, foe, dist, match, meIndex) {
    const def = me.def;
    const toward = foe.x > me.x ? 1 : -1;
    const candidates = [];
    def.specials.forEach((move, index) => {
      const kind = move.kind;
      const range = effRange(move, me, foe);
      let weight = 0;
      if (kind === 'projectile') {
        // Zoning tool: only when far, and never while one of mine is live
        // (the engine refuses a second one anyway).
        const live = match.projectiles.some((p) => p.owner === meIndex);
        if (dist > 130 && !live) weight = 30;
      } else if (kind === 'pull' || kind === 'storm') {
        if (dist > 120) weight = 26;
      } else if (kind === 'shockwave') {
        if (dist > 50 && dist < 420) weight = 26;
      } else if (kind === 'trap') {
        if (dist > 90 && dist < 320) weight = 18;
      } else if (kind === 'summon') {
        const stars = match.stars.filter((s) => s.owner === meIndex).length;
        if (stars < (move.maxStars || 2)) weight = 22;
      } else if (kind === 'grab') {
        if (dist <= move.range + 20 && foe.onGround) weight = 26;
      } else if (kind === 'counter') {
        // Only as an answer to an attack already in flight, up close.
        if (foe.state === 'attack' && dist <= range) weight = 30;
      } else if (kind === 'armor') {
        if (foe.state === 'attack' && dist < 200) weight = 24;
      } else if (kind === 'dash' || kind === 'teleport') {
        // Gap closer, only from far away.
        if (dist > 180) weight = 22;
      } else if (kind === 'stance') {
        if (dist > 150) weight = 12;
      } else if (kind === 'charge' || kind === 'vault' || kind === 'dive' || kind === 'somersault') {
        // Leaping / charging moves carry the fighter forward, so they reach
        // a little past their nominal range — exactly as far as their
        // active frames carry them (rules/fight.js lungeTravelPx: charge
        // 42px, dive 54px, vault / somersault 30px). The old +80 was the
        // pre-fix startup run-up, which no longer exists.
        if (dist <= range + lungeTravelPx(move)) weight = 26;
      } else if (MELEE_KINDS.has(kind)) {
        if (dist <= range) weight = 26;
      }
      if (weight > 0) candidates.push({ index, move, weight });
    });
    if (candidates.length === 0) return null;
    let total = 0;
    for (const c of candidates) total += c.weight;
    let roll = rng() * total;
    for (const c of candidates) {
      roll -= c.weight;
      if (roll <= 0) return c;
    }
    return candidates[candidates.length - 1];
  }

  function nextInput(match, meIndex = 1) {
    frame += 1;
    const me = match.fighters[meIndex];
    const foe = match.fighters[1 - meIndex];
    if (!me || !foe) return blankInput();
    if (match.phase !== 'fight') return blankInput();

    const dist = Math.abs(foe.x - me.x);
    const towardKey = foe.x > me.x ? 'right' : 'left';
    const awayKey = towardKey === 'right' ? 'left' : 'right';

    // Observe runs even while I am attacking / stunned / down: the brain
    // SEES the opponent's attack start while it cannot act yet, and the
    // block is already scheduled by the time I recover. (Before this, the
    // early return below skipped observation entirely mid-swing, so an
    // aggressive CPU that chained attacks never scheduled a block at all.)
    // A fresh attack schedules a block 8-12 frames out, and only half the
    // time — the AI reacts like a human, not a frame-perfect wall. Against
    // a fast jabber (opponent light startup <= 6f: Wukong 4f, Anubis /
    // Mami 5f) the block is likelier (70%) and held longer, because a slow
    // fighter's own jab (Thor 12f, Kanaloa 12f) can never win the trade —
    // blocking the string and punishing after it is their whole game.
    // The 8f floor never moves: a reaction faster than that is not human.
    if (foe.state === 'attack' && foe.attack && foe.attack !== lastOppAttack) {
      lastOppAttack = foe.attack;
      if (dist < 260 && foe.attackT <= 2) {
        reactAt = frame + 8 + Math.floor(rng() * 5);
        wantBlock = rng() < (foe.def.light.startup <= 6 ? 0.7 : 0.5);
      }
    } else if (foe.state !== 'attack') {
      // Remember when the last attack ended: a reaction that lands after
      // a fast jab is already over still becomes a short "late block" —
      // a human who flinched still holds block, and it catches the next
      // hit of the string. Without this, quick jabs (12f total) could
      // never be blocked at all through an 8-12f reaction delay.
      if (lastOppAttack) lastFoeAttackEnd = frame;
      lastOppAttack = null;
    }

    // --- Observe: I took a hit -> back off for a short beat.
    if (lastHp >= 0 && me.hp < lastHp) {
      retreatUntil = frame + 10 + Math.floor(rng() * 12);
    }
    lastHp = me.hp;

    // --- Observe: incoming projectile close by -> block it (same 8-12f
    // reaction shape: schedule, don't snap).
    for (const p of match.projectiles) {
      if (p.owner === meIndex) continue;
      const closing = (p.vx > 0 && p.x < me.x) || (p.vx < 0 && p.x > me.x);
      if (closing && Math.abs(p.x - me.x) < 190 && reactAt < frame) {
        reactAt = frame + 8 + Math.floor(rng() * 5);
        wantBlock = rng() < 0.65;
      }
    }

    // --- Observe: a telegraphed strike is about to land on my spot ->
    // walk away instead of standing in it.
    for (const s of match.strikes) {
      if (s.owner === meIndex || s.fired) continue;
      if (s.delay <= 20 && Math.abs(s.x - me.x) < 64) {
        dodgeUntil = frame + 14;
      }
    }

    // While attacking / stunned / down / KO the engine ignores input
    // anyway; stay neutral instead of mashing. (Observation above already
    // ran: a block scheduled mid-swing is waiting when I recover.)
    if (me.state === 'attack' || me.state === 'hitstun' || me.state === 'blockstun'
      || me.state === 'down' || me.state === 'ko') {
      if (me.hp < lastHp) lastHp = me.hp;
      return blankInput();
    }

    // --- Execute: a scheduled block whose reaction delay has elapsed.
    // It fires while the attack is still in flight, or shortly after it
    // ended (the late-block case above) — never before the delay.
    if (wantBlock && frame >= reactAt && dist < 260
      && (foe.state === 'attack' || frame - lastFoeAttackEnd <= 25)) {
      wantBlock = false;
      // A longer hold against a fast jabber: it catches the next hit of
      // the string, not just the one that was telegraphed.
      blockUntil = frame + 10 + Math.floor(rng() * 8) + (foe.def.light.startup <= 6 ? 8 : 0);
    }
    if (frame <= blockUntil) {
      const input = blankInput();
      input.block = true;
      return input;
    }
    if (frame > reactAt) wantBlock = false; // the moment passed; don't linger

    // --- Execute: retreat / dodge beats (walk away, no attacks).
    if (frame <= retreatUntil || frame <= dodgeUntil) {
      const input = blankInput();
      input[awayKey] = true;
      return input;
    }

    // --- Execute: a jump queued on the last decision tick.
    if (holdJump) {
      holdJump = false;
      const input = blankInput();
      input.jump = true;
      input[towardKey] = true;
      return input;
    }

    // --- Punish window: the foe's attack just ended and I am in range.
    // Bring a short movement-thinking-tick forward so I answer at once
    // instead of waiting out a 6-12f gap while the punish window closes.
    // A long post-attack pause (after one of MY attacks) is untouched:
    // only ticks <= 12 frames out are pulled forward.
    const punishReach = Math.max(effRange(me.def.light, me, foe), effRange(me.def.heavy, me, foe));
    if (frame - lastFoeAttackEnd <= 6 && me.onGround && nextDecisionAt > frame
      && nextDecisionAt - frame <= 12 && dist <= punishReach) {
      nextDecisionAt = frame;
    }

    // --- Decide: only on a thinking tick (every 6-12 frames), then hold
    // the movement choice until the next tick. No attack decisions while
    // airborne — the engine refuses ground attacks in the air anyway.
    if (frame >= nextDecisionAt && me.onGround) {
      const input = decide(match, meIndex, me, foe, dist, towardKey);
      if (input) return input;
    }

    // Between ticks: hold the last movement choice.
    const input = blankInput();
    if (holdMove === 'toward') input[towardKey] = true;
    else if (holdMove === 'away') input[awayKey] = true;
    return input;

    function decide(m, idx, f, o, d, toward) {
      const def = f.def;
      const reach = Math.max(effRange(def.light, f, o), effRange(def.heavy, f, o));
      const tickGap = () => 6 + Math.floor(rng() * 7); // 6-12 frames

      // SUPER: full meter only, close range only, and even then only a
      // coin-flip per tick — a human hesitates before spending MAX.
      const superRange = def.super.range >= 999 ? 320 : effRange(def.super, f, o);
      if (f.meter >= METER_MAX && o.state !== 'down' && o.state !== 'ko'
        && d <= superRange && rng() < 0.55) {
        const input = blankInput();
        input.special = true;
        input.heavy = true;
        input.super = true;
        nextDecisionAt = frame + totalFrames(def.super) + 10;
        holdMove = 'none';
        return input;
      }

      // FAR: close the gap; zoners sometimes throw their projectile first.
      if (d > reach) {
        const special = pickSpecial(f, o, d, m, idx);
        if (special && (special.move.kind === 'projectile' || special.move.kind === 'storm'
          || special.move.kind === 'pull' || special.move.kind === 'summon'
          || special.move.kind === 'dash' || special.move.kind === 'teleport'
          || special.move.kind === 'trap') && rng() < 0.4) {
          nextDecisionAt = frame + totalFrames(special.move) + 4 + Math.floor(rng() * 8);
          holdMove = 'toward';
          return specialInput(special.index, toward);
        }
        if (rng() < 0.06 && f.onGround) {
          holdJump = true; // occasional forward jump while closing in
          nextDecisionAt = frame + tickGap();
          holdMove = 'toward';
          return null; // the jump fires on the next call
        }
        if (rng() < 0.08) holdMove = 'none'; // a human beat of hesitation
        else holdMove = 'toward';
        nextDecisionAt = frame + tickGap();
        return null;
      }

      // IN RANGE: mix light / heavy / an eligible special, with a small
      // chance to just space out instead of mashing. Move choice is
      // speed-aware: a jab slower than the foe's jab loses every trade,
      // so its weight scales down with the startup ratio (Thor 12f vs
      // Wukong 4f: 45 -> 15), and a heavy faster than the fighter's own
      // light (Thor Headbutt 9f < Hammer Swing 12f) is preferred instead.
      const candidates = [];
      const lightWeight = Math.max(10, Math.round(45 * Math.min(1, o.def.light.startup / def.light.startup)));
      const heavyWeight = def.heavy.startup < def.light.startup ? 35 : 25;
      if (d <= effRange(def.light, f, o)) candidates.push({ kind: 'light', weight: lightWeight, move: def.light });
      if (d <= effRange(def.heavy, f, o)) candidates.push({ kind: 'heavy', weight: heavyWeight, move: def.heavy });
      const special = pickSpecial(f, o, d, m, idx);
      if (special) candidates.push({ kind: 'special', weight: 30, move: special.move, index: special.index });
      if (candidates.length > 0 && rng() < 0.8) {
        let total = 0;
        for (const c of candidates) total += c.weight;
        let roll = rng() * total;
        let picked = candidates[candidates.length - 1];
        for (const c of candidates) {
          roll -= c.weight;
          if (roll <= 0) { picked = c; break; }
        }
        nextDecisionAt = frame + totalFrames(picked.move) + 4 + Math.floor(rng() * 8);
        holdMove = 'none';
        if (picked.kind === 'light') {
          const input = blankInput();
          input.light = true;
          return input;
        }
        if (picked.kind === 'heavy') {
          const input = blankInput();
          input.heavy = true;
          return input;
        }
        return specialInput(picked.index, toward);
      }
      // No attack this tick: mostly hold ground, sometimes give space.
      holdMove = rng() < 0.15 ? 'away' : 'none';
      nextDecisionAt = frame + tickGap();
      return null;
    }
  }

  return { nextInput, reset };
}

export { INPUT_FIELDS };
