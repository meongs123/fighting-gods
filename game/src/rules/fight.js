// FIGHTING GODS — combat rules. Plain module, no Phaser import, no DOM.
// Testable with `node --test`. The Phaser scene only reads this state,
// draws it, and feeds one input object per fighter per frame.
// Input shape per fighter: { left, right, jump, block, light, heavy, special }
//   light/heavy/special are edge-triggered (true only on the press frame).
//   left/right are relative to the arena; the scene converts them to
//   toward/away from the opponent before calling stepMatch.
//
// KOF FEEL (rev 1+2): one 5-frame input buffer per fighter (aged in rules
// frame-steps, so hit-stop freezes it with the rest of the match) plus
// cancel windows — normal -> special and special -> super inside the
// active frames + first half of recovery, and an on-hit light -> heavy /
// light -> special that stays open until the light ends. Cancels only cut
// the attacker's recovery; frame data, damage, hitstun and stun are
// untouched, and the hitstun-decay + juggle-cap-1 + knockdown anti-infinite
// rules still apply in full.
//
// KOF FEEL (rev 3, chord race + fat-finger fix): a fresh Special pressed
// at full meter is HELD up to SPECIAL_HOLD_FRAMES steps before it fires,
// so a Heavy pressed 1-3 frames later still completes the super chord
// instead of being stranded mid-Special (the chord race). The hold only
// applies at full meter and only to a fresh idle dispatch — cancels fire
// immediately, and a short-meter Special fires at once. Conversely, a
// super chord may only cancel out of a Special when the chord was formed
// by a FRESH Special press (or the one-press alt-super) after that Special
// started: a Heavy tapped 4-6 frames after the Special press — the
// fat-finger case, whose Special half is the very press that launched the
// Special — can no longer convert the running Special into a super.
//
// LUNGES (rev 3): charge / vault / dive / somersault moves only travel
// once their active frames start. Before that they stay planted (and
// grounded): no +7px/step charge run-up through startup, no airborne
// frame-0 vault/dive. lungeTravelPx() is the single source of truth for
// how far a lunge carries during its active frames; rules/cpu.js reads it
// to keep its effective-range estimates in sync.

import { ARENA, ROUND_SECONDS, METER_MAX, fighterById } from '../fighters.js';

export const GRAVITY = 0.9;
export const WALK_PUSH = 2.2;
// Input buffer lifetime, in rules frame-steps (not wall time).
export const INPUT_BUFFER_FRAMES = 5;
// How long a fresh Special at full meter waits for a Heavy half to turn it
// into a super chord (frames; split-chord gaps of 1-3 frames are covered).
export const SPECIAL_HOLD_FRAMES = 3;
// Per-frame lunge speeds (px/step) during ACTIVE frames only.
export const CHARGE_SPEED = 7;
export const VAULT_SPEED = 5; // vault / somersault vx; physics adds +50% (see below)
export const DIVE_SPEED = 6;  // dive vx; physics adds +50% (see below)

// Active-frame travel of a lunge move: the distance it carries its
// attacker while its hitbox is live. Charge runs at CHARGE_SPEED;
// vault / somersault / dive also pick up the +50% airborne physics boost
// (stepMatch adds vx * 0.5 while the move is in its active frames).
export function lungeTravelPx(move) {
  if (!move) return 0;
  if (move.kind === 'charge') return CHARGE_SPEED * (move.active || 0);
  if (move.kind === 'vault' || move.kind === 'somersault') return VAULT_SPEED * 1.5 * (move.active || 0);
  if (move.kind === 'dive') return DIVE_SPEED * 1.5 * (move.active || 0);
  return 0;
}

function makeFighter(def, x, facing) {
  return {
    def, x, y: ARENA.groundY, vx: 0, vy: 0, facing,
    hp: def.hp, maxHp: def.hp, meter: 0,
    state: 'idle', stateT: 0, attack: null, attackT: 0, attackHits: 0,
    attackTier: null, buffer: null, pressSeq: 0,
    hasHit: false, blocking: false, onGround: true,
    stun: 0, combo: 0, juggled: false, invuln: 0, armor: 0,
    countering: false, slow: 0, down: false, downT: 0,
    superFx: null, flash: 0, walkPhase: 0,
    stance: def.stance || null, passThrough: false,
  };
}

export function createMatch(p1Id, p2Id, mode = '2p') {
  const match = {
    mode, round: 1, wins: [0, 0], timer: ROUND_SECONDS * 60,
    phase: 'intro', phaseT: 0, roundWinner: -1, matchWinner: -1,
    fighters: [
      makeFighter(fighterById(p1Id), ARENA.left + 130, 1),
      makeFighter(fighterById(p2Id), ARENA.right - 130, -1),
    ],
    projectiles: [], traps: [], strikes: [], stars: [],
    events: [], hitStop: 0, shake: 0, time: 0,
  };
  match.events.push({ type: 'announce', text: 'ROUND 1' });
  return match;
}

function other(match, i) { return match.fighters[1 - i]; }

function isSuperKind(kind) {
  return kind === 'super' || kind === 'superStorm' || kind === 'superSlam' || kind === 'superTeleport';
}

function startAttack(f, move, kind, tier) {
  f.attack = move; f.attackT = 0; f.attackHits = 0; f.hasHit = false;
  f.attackTier = tier || null;
  f.state = 'attack'; f.stateT = 0; f.vx = 0;
  // A fresh attack — or a cancel into one — drops the previous move's
  // stance / armor / pass-through flags; the new move's kind effects
  // re-apply below (in tryAttack, after this call). This also clears a
  // stale Aegis Counter flag left over when a counter move was interrupted
  // by a projectile (which never reaches the counter branch in applyHit).
  f.countering = false; f.armor = 0; f.passThrough = false;
  if (kind === 'counter') { f.countering = true; }
  if (kind === 'armor') { f.armor = 1; }
  return true;
}

function tryAttack(match, i, move, kind, tier, isCancel = false) {
  const f = match.fighters[i];
  if (f.state === 'hitstun' || f.state === 'blockstun' || f.state === 'down' || f.state === 'ko') return false;
  // The attack-state gate is bypassed only for a validated cancel, which
  // interrupts the current move; every other mid-attack press is refused
  // here and left in the input buffer instead.
  if (f.state === 'attack' && !isCancel) return false;
  if (!f.onGround && kind !== 'dive' && kind !== 'vault' && kind !== 'somersault') return false;
  // Baal stance tuning: Thunder Club is 2f faster in Storm, +15 dmg in Mountain;
  // Bull Charge gains 1-hit armor while running in Mountain stance.
  if (f.def.id === 'baal') {
    move = { ...move };
    if (move.name === 'Thunder Club' && f.stance === 'storm') move.startup -= 2;
    if (move.name === 'Thunder Club' && f.stance === 'mountain') move.dmg += 15;
  }
  // Xaman Ek: Guiding Star Shot is locked while 2 stars are already out;
  // Star Call is capped at 2 orbiting stars.
  if (f.def.id === 'xaman') {
    const stars = match.stars.filter((s) => s.owner === i).length;
    if (kind === 'projectile' && stars >= 2) return false;
    if (kind === 'summon' && stars >= (move.maxStars || 2)) return false;
  }
  // Super: only at full meter; the meter is spent on the press.
  if (kind === 'super' || kind === 'superStorm' || kind === 'superSlam' || kind === 'superTeleport') {
    if (f.meter < METER_MAX) return false;
    f.meter = 0;
    f.superFx = kind;
    match.shake = 14;
    match.events.push({ type: 'super', by: i, name: move.name });
  }
  if (kind === 'projectile') {
    // One live projectile per owner for the fast zoners; Thor's hammer returns.
    if (match.projectiles.some((p) => p.owner === i)) return false;
  }
  // Kind effects run AFTER startAttack: it zeroes velocity, so a dash set
  // before it would never move (that bug killed every dash until now).
  const started = startAttack(f, move, kind, tier);
  if (kind === 'dash') { f.invuln = Math.max(f.invuln, move.invuln || 6); f.vx = f.facing * 11; if (move.passThrough) f.passThrough = true; }
  if (kind === 'charge' && f.def.id === 'baal' && f.stance === 'mountain') f.armor = 1;
  if (kind === 'teleport' || kind === 'superTeleport') {
    const o = other(match, i);
    f.x = o.x - o.facing * 70; // appear behind the opponent
    f.facing = -o.facing;
    match.events.push({ type: 'teleport', by: i });
  }
  if (kind === 'vault' || kind === 'somersault' || kind === 'dive') {
    // NO launch here: the lunge only leaves the ground when its active
    // frames start (stepFighter fires it at attackT === startup, next to
    // fireSpecial). Launching at frame 0 used to carry vault / dive /
    // somersault 50-117px forward — and airborne — before the first active
    // frame, so the nominal range was a lie.
  }
  return started;
}

function fireSpecial(match, i, move) {
  const f = match.fighters[i];
  const kind = move.kind;
  if (kind === 'projectile') {
    match.projectiles.push({
      owner: i, x: f.x + f.facing * (f.def.width / 2 + 12), y: f.y - f.def.height * 0.62,
      vx: f.facing * (move.speed || 8), dmg: move.dmg, range: 26, returns: !!move.returns,
      returnDmg: move.returnDmg || 0, returning: false, hit: false, kind: f.def.id === 'thor' ? 'hammer' : 'bolt',
    });
    match.events.push({ type: 'projectile', by: i });
  } else if (kind === 'storm' || kind === 'superStorm') {
    const o = other(match, i);
    const count = kind === 'superStorm' ? 3 : 1;
    for (let k = 0; k < count; k += 1) {
      // A super's three strikes converge on the opponent in a tight cluster
      // and TRACK them until they land, so a stationary opponent takes all
      // three (the designed 240) instead of only the middle one. Dodging is
      // by blocking or jumping, not by standing still. A single Storm Call
      // (special) lands exactly on the opponent's position at cast time and
      // stays fixed. Walking away only escapes it for the fastest walkers:
      // the 12f telegraph at 46px radius needs ~3.9px/f, so Wukong (4.6px/f,
      // ~55px) slips out by a hair while Thor (2.9px/f, ~35px) cannot walk
      // clear at all — for him the dodge is block or jump, not footwork.
      // (The old comment claimed it was "dodgeable by walking away" for
      // everyone; the numbers say otherwise. Telegraph and radius are
      // untouched — this is a comment fix only, not a balance change.)
      const tracking = kind === 'superStorm';
      match.strikes.push({ x: o.x + (tracking ? (k - 1) * 24 : 0), delay: (move.telegraph || 12) + k * 14, dmg: kind === 'superStorm' ? Math.round(move.dmg / 3) : move.dmg, owner: i, telegraph: true, wide: !!move.wide, track: tracking, offset: (k - 1) * 24 });
    }
    match.events.push({ type: 'storm', by: i });
  } else if (kind === 'stance') {
    f.stance = f.stance === 'storm' ? 'mountain' : 'storm';
    match.events.push({ type: 'stance', by: i, stance: f.stance });
  } else if (kind === 'summon') {
    match.stars.push({ owner: i, angle: match.stars.filter((s) => s.owner === i).length * Math.PI, dmg: move.starDmg || 30, x: f.x, y: f.y - 60 });
    match.events.push({ type: 'summon', by: i });
  } else if (kind === 'pull') {
    match.projectiles.push({
      owner: i, x: f.x + f.facing * 50, y: f.y - f.def.height * 0.5,
      vx: f.facing * 4.5, dmg: move.dmg, range: 30, returns: false, hit: false,
      kind: 'vortex', pull: move.pull || 90,
    });
    match.events.push({ type: 'vortex', by: i });
  } else if (kind === 'shockwave') {
    match.projectiles.push({
      owner: i, x: f.x + f.facing * 40, y: f.y - 14, vx: f.facing * 6, dmg: move.dmg,
      range: 30, ground: true, returns: false, hit: false, kind: 'wave', knockdown: !!move.knockdown,
    });
  } else if (kind === 'trap') {
    match.traps = match.traps.filter((t) => t.owner !== i);
    match.traps.push({ owner: i, x: f.x + f.facing * 90, dmg: move.dmg, slow: move.slow || 0, armed: true });
  }
}

// Damage tier for the scene's hit-stop scaling (light 3f, heavy 4-6f,
// super 6-8f). `kind` on the event carries the TIER — the scene keys its
// hit-stop table on 'light' / 'heavy' / 'super' — while the raw move kind
// ('strike', 'super', 'projectile', 'storm', ...) rides in `moveKind` and
// the same tier string is repeated in `tier` for explicitness.
function damageTier(move) {
  if (isSuperKind(move.kind)) return 'super';
  return move.dmg >= 70 ? 'heavy' : 'light';
}

function applyHit(match, atk, def, move, opts = {}) {
  const events = match.events;
  const unblockable = move.kind === 'grab' || opts.unblockable;
  // Counter stance: the defender answers INSTEAD of taking the hit — but
  // only for close melee strikes. Projectiles, storms, traps and orbiting
  // stars do not trigger it (they are not attacks Athena can catch on her
  // shield), and the counter only reaches a nearby attacker.
  // Aegis Counter can never KO: the reply is floored at 1 HP (intended — it
  // is a punish, not a finisher).
  const MELEE_COUNTER_KINDS = new Set(['strike', 'multihit', 'lift', 'vault', 'somersault', 'dive', 'charge', 'feint']);
  if (def.countering && !unblockable && MELEE_COUNTER_KINDS.has(move.kind) && Math.abs(atk.x - def.x) <= 150) {
    def.countering = false; def.state = 'idle'; def.stateT = 0;
    const o = match.fighters[match.fighters.indexOf(def)];
    void o;
    const counter = def.def.specials.find((s) => s.kind === 'counter');
    const dmg = counter ? counter.dmg : 100;
    atk.hp = Math.max(1, atk.hp - dmg);
    atk.state = 'hitstun'; atk.stateT = 0; atk.stun = 16; atk.combo = 0;
    atk.vx = def.facing * 6; atk.vy = -4; atk.onGround = false;
    def.meter = Math.min(METER_MAX, def.meter + 10);
    events.push({ type: 'counter', by: match.fighters.indexOf(def), x: def.x, y: def.y - def.def.height * 0.6 });
    match.hitStop = 6; match.shake = 8;
    return 'counter';
  }
  const blocking = def.blocking && def.onGround && !unblockable && def.state !== 'attack';
  if (blocking) {
    def.state = 'blockstun'; def.stateT = 0;
    def.stun = Math.max(4, move.blockstun);
    def.vx = def.facing * -2.5;
    def.meter = Math.min(METER_MAX, def.meter + 2);
    // A super that is blocked does not refund the attacker's meter.
    if (!isSuperKind(move.kind)) atk.meter = Math.min(METER_MAX, atk.meter + 2);
    const blockTier = damageTier(move);
    events.push({ type: 'block', by: match.fighters.indexOf(def), x: def.x - def.facing * 20, y: def.y - def.def.height * 0.6, kind: blockTier, moveKind: move.kind, heavy: move.dmg >= 70, tier: blockTier });
    return 'block';
  }
  // Armor absorbs one hit without flinching.
  if (def.armor > 0 && !unblockable) {
    def.armor -= 1;
    events.push({ type: 'armor', by: match.fighters.indexOf(def), x: def.x, y: def.y - def.def.height * 0.6 });
    return 'armor';
  }
  if (def.invuln > 0) return 'miss';
  // Baal stance damage: Storm -10%, Mountain +10% (Thunder Club's +15 is in the move).
  let dmg = move.dmg;
  if (atk.def.id === 'baal' && atk.stance) dmg = Math.round(dmg * (atk.stance === 'storm' ? 0.9 : 1.1));
  const decay = Math.max(0, def.combo * 2);
  const stun = Math.max(4, (move.hitstun || 14) - decay);
  def.hp = Math.max(0, def.hp - dmg);
  def.combo += 1;
  def.state = move.knockdown ? 'down' : 'hitstun';
  def.stateT = 0; def.stun = stun;
  def.vx = atk.facing * (move.knockdown ? 6 : 4);
  if (move.knockdown || !def.onGround) { def.vy = -5; def.onGround = false; }
  if (move.launch) { def.vy = -8; def.onGround = false; def.state = 'hitstun'; }
  if (move.knockdown) { def.downT = 45; def.juggled = false; }
  // Super hits never build the attacker's meter: the meter is spent, full
  // stop (design: "meter habis setelah super").
  if (!isSuperKind(move.kind)) atk.meter = Math.min(METER_MAX, atk.meter + 6);
  def.meter = Math.min(METER_MAX, def.meter + 4);
  match.hitStop = dmg >= 100 ? 6 : 3;
  match.shake = Math.max(match.shake, dmg >= 100 ? 8 : 4);
  // Tier from the ADJUSTED damage (Baal stance modifies dmg above), so the
  // scene's hit-stop matches the damage actually dealt.
  const hitTier = isSuperKind(move.kind) ? 'super' : (dmg >= 70 ? 'heavy' : 'light');
  events.push({ type: 'hit', by: match.fighters.indexOf(atk), x: def.x, y: def.y - def.def.height * 0.62, dmg, big: dmg >= 70, kind: hitTier, moveKind: move.kind, heavy: dmg >= 70, tier: hitTier });
  if (def.hp <= 0) {
    def.state = 'ko'; def.stateT = 0; def.hp = 0;
    events.push({ type: 'ko', by: match.fighters.indexOf(atk) });
  }
  return 'hit';
}

function attackHitbox(f) {
  const m = f.attack;
  const front = f.x + f.facing * (f.def.width / 2);
  const x1 = f.facing > 0 ? front : front - m.range;
  return { x1, x2: x1 + m.range, y1: f.y - f.def.height, y2: f.y };
}

function hurtbox(f) {
  return { x1: f.x - f.def.width / 2, x2: f.x + f.def.width / 2, y1: f.y - f.def.height, y2: f.y };
}

function boxesOverlap(a, b) {
  return a.x1 < b.x2 && a.x2 > b.x1 && a.y1 < b.y2 && a.y2 > b.y1;
}

function resolveAttackHit(match, i) {
  const f = match.fighters[i];
  const o = other(match, i);
  const m = f.attack;
  if (!m || f.attackHits >= (m.hits || 1)) return;
  if (o.state === 'ko' || o.state === 'down') {
    // Juggle: one extra hit on a launched opponent, then no more.
    if (o.state === 'down' && !o.juggled && !o.onGround) { o.juggled = true; }
    else if (o.state === 'down' || o.state === 'ko') return;
  }
  if (m.kind === 'grab') {
    const dist = Math.abs(o.x - f.x);
    const airborne = !o.onGround;
    if (dist <= m.range + 20 && (m.antiAir ? airborne || dist <= m.range : !airborne)) {
      f.attackHits += 1;
      o.x = f.x + f.facing * 46;
      if (applyHit(match, f, o, m) === 'hit') f.hasHit = true;
      match.events.push({ type: 'grab', by: i });
    }
    return;
  }
  if (m.kind === 'feint') {
    // Appear behind the opponent, then strike from there.
    if (f.attackT === m.startup) {
      f.x = o.x - o.facing * 56; f.facing = -o.facing;
      match.events.push({ type: 'teleport', by: i });
    }
  }
  if (m.kind === 'superSlam' || m.kind === 'superTeleport') {
    // superSlam: range comes from the move data (999 = full arena by design),
    // never a hard-coded constant — and it only hits a grounded opponent, so
    // jumping the shockwave dodges it.
    if (m.kind === 'superSlam' && !o.onGround) return;
    const dist = Math.abs(o.x - f.x);
    if (dist <= m.range + o.def.width / 2) {
      f.attackHits += 1;
      // Conditional unblockable (design §3): Anubis's Weighing of the Heart
      // is unblockable ONLY while the opponent is attacking; Mami Wata's
      // Embrace is unblockable ONLY while the opponent is blocking. Any other
      // state faces it as a normal blockable super.
      let unblockable = false;
      if (m.kind === 'superTeleport') {
        unblockable = f.def.id === 'anubis' ? o.state === 'attack'
          : f.def.id === 'mamiwata' ? !!o.blocking : false;
      }
      if (applyHit(match, f, o, m, { unblockable }) === 'hit') f.hasHit = true;
    }
    return;
  }
  if (m.kind === 'super') {
    // Multi-shadow supers (Wukong 5, Chammo 5 dashes): one hit per shadow,
    // each dealing its share of the total, so the full super needs the whole active window.
    const totalHits = m.hits || 1;
    if (f.attackHits >= totalHits) return;
    const dist = Math.abs(o.x - f.x);
    if (dist <= m.range + o.def.width / 2) {
      f.attackHits += 1;
      if (applyHit(match, f, o, { ...m, dmg: Math.round(m.dmg / totalHits) }) === 'hit') f.hasHit = true;
    }
    return;
  }
  if (['dash', 'teleport', 'armor', 'counter', 'trap', 'storm', 'superStorm', 'projectile', 'shockwave', 'stance', 'summon', 'pull'].includes(m.kind)) return;
  const hb = attackHitbox(f);
  if (boxesOverlap(hb, hurtbox(o))) {
    f.attackHits += 1;
    // A blocked strike is NOT a hit: only a landed hit opens the on-hit
    // cancel (light -> heavy / light -> special). A counter reply against
    // the attacker returns 'counter', also not a hit.
    if (applyHit(match, f, o, m) === 'hit') f.hasHit = true;
  }
}

// --- Input buffer + cancel windows (KOF feel) ---
// One buffered attack intent per fighter:
//   { action: 'light'|'heavy'|'special'|'super', toward, down, special, age,
//     id, atkT, viaAlt }
// `toward` / `down` freeze the directional intent at press time (which
// special fires); `special` records whether the press included the Special
// key, so a chord without a full meter can still fall back to the special.
// `id` is a per-fighter press counter (a fresh Special edge gets a fresh
// id); `atkT` is the current move's attackT at capture time (-1 when not
// mid-attack); `viaAlt` marks a one-press alt-super (Space / Enter /
// Shift: super with no Special or Heavy edge). Latest press wins. The
// buffer ages in rules frame-steps and expires after INPUT_BUFFER_FRAMES
// steps without a valid window.
//
// SPLIT-CHORD UPGRADE: a Heavy pressed while a fresh Special is still
// being held for its chord window (idle, age <= SPECIAL_HOLD_FRAMES)
// upgrades that pending Special into a super instead of overwriting it —
// that is the rules-level half of the chord race fix (the other half is
// the dispatch hold in stepFighter, which keeps the Special from firing
// before the Heavy can arrive).
function captureAttackInput(f, o, input) {
  const chord = !!(input.super || (input.special && input.heavy));
  let action = null;
  if (chord) action = 'super';
  else if (input.special) action = 'special';
  else if (input.light) action = 'light';
  else if (input.heavy) action = 'heavy';
  if (!action) return;
  // Split chord: Heavy lands 1-3 frames after a held Special.
  if (action === 'heavy' && f.state !== 'attack' && f.buffer && f.buffer.action === 'special'
    && f.buffer.age <= SPECIAL_HOLD_FRAMES) {
    f.buffer.action = 'super';
    f.buffer.special = true; // the pending Special half is real: short meter falls back to it
    f.buffer.age = 0;
    return;
  }
  const dir = (input.left ? -1 : 0) + (input.right ? 1 : 0);
  const toward = o.x > f.x ? 1 : -1;
  f.pressSeq += 1;
  f.buffer = {
    action, toward: dir === toward, down: !!input.down, special: !!input.special, age: 0,
    id: f.pressSeq, atkT: f.state === 'attack' ? f.attackT : -1,
    viaAlt: !!input.super && !input.special && !input.heavy,
  };
}

function dispatchSpecial(match, i, cand, isCancel = false) {
  const f = match.fighters[i];
  const s = f.def.specials;
  if (cand.down) return tryAttack(match, i, s[2], s[2].kind, 'special', isCancel);
  if (cand.toward) return tryAttack(match, i, s[1], s[1].kind, 'special', isCancel);
  return tryAttack(match, i, s[0], s[0].kind, 'special', isCancel);
}

// Fire a buffered (or just-pressed) attack. A super chord without a full
// meter falls back to the special — legacy behaviour: Special+Heavy at <100
// fires the special, never nothing. A one-press alt-super (Space / Enter /
// Shift) has no Special half, so it never falls back. The fallback is also
// disabled on the cancel path, where special -> special is not a legal
// cancel: a short-meter super cancel simply fails and the buffer ages out.
function dispatchAttack(match, i, cand, isCancel = false) {
  const f = match.fighters[i];
  if (cand.action === 'super') {
    if (tryAttack(match, i, f.def.super, f.def.super.kind, 'super', isCancel)) return true;
    if (!isCancel && cand.special) return dispatchSpecial(match, i, cand, isCancel);
    return false;
  }
  if (cand.action === 'special') return dispatchSpecial(match, i, cand, isCancel);
  if (cand.action === 'light') return tryAttack(match, i, f.def.light, 'strike', 'normal', isCancel);
  if (cand.action === 'heavy') return tryAttack(match, i, f.def.heavy, 'strike', 'normal', isCancel);
  return false;
}

function cancelWindowEnd(m) {
  return m.startup + m.active + Math.floor(m.recovery / 2);
}

function isLightMove(f) {
  return !!f.attack && f.attack.name === f.def.light.name;
}

// Cancel rules — they only cut the attacker's recovery. Damage, frame data,
// hitstun and the defender's stun are untouched:
//   normal -> special : active frames + first half of recovery, hit or whiff
//   special -> super  : same window, full meter only (tryAttack enforces
//     the meter and spends it; a short meter fails, never falls back) —
//     AND only when the chord was formed by a FRESH Special press after
//     this Special started (cand.special) or by the one-press alt-super
//     (cand.viaAlt). A chord whose Special half is the very press that
//     launched the running Special — Heavy tapped 4-6 frames after the
//     Special press, while the Special key is still held — is a fat-finger,
//     not a cancel: it is refused here and ages out of the buffer. The
//     split-chord case never reaches this rule at all: it completes during
//     the idle dispatch hold and fires as a super from neutral.
//   light -> heavy / light -> special ON HIT: the window opens the moment
//     the light lands (hasHit) and stays open until the move ends, second
//     half of recovery included. A whiffed light can never cancel to heavy.
//   Nothing else cancels: no normal -> normal (except on-hit light -> heavy),
//   no special -> special, super cancels to nothing.
function tryCancel(match, i) {
  const f = match.fighters[i];
  if (f.state !== 'attack' || !f.attack || !f.buffer) return false;
  const m = f.attack;
  const cand = f.buffer;
  const inWindow = f.attackT >= m.startup && f.attackT < cancelWindowEnd(m);
  const moveEnd = m.startup + m.active + m.recovery;
  const onHitLight = f.attackTier === 'normal' && isLightMove(f) && f.hasHit
    && f.attackT >= m.startup && f.attackT < moveEnd;
  let ok = false;
  if (cand.action === 'special' && f.attackTier === 'normal' && (inWindow || onHitLight)) ok = true;
  else if (cand.action === 'heavy' && onHitLight) ok = true;
  else if (cand.action === 'super' && f.attackTier === 'special' && inWindow
    && (cand.special || cand.viaAlt)) ok = true;
  if (!ok) return false;
  return dispatchAttack(match, i, cand, true);
}

function stepFighter(match, i, input) {
  const f = match.fighters[i];
  const o = other(match, i);
  if (f.invuln > 0) f.invuln -= 1;
  if (f.flash > 0) f.flash -= 1;
  if (f.slow > 0) f.slow -= 1;
  // Age the buffer first: a press captured below starts at age 0, and a
  // press from 6 steps ago is already gone before this frame is read.
  if (f.buffer) {
    f.buffer.age += 1;
    if (f.buffer.age > INPUT_BUFFER_FRAMES) f.buffer = null;
  }
  if (f.state === 'ko') { f.buffer = null; f.stateT += 1; return; }
  if (f.state === 'down') {
    // Knockdown eats buffered inputs: no automatic wake-up attack.
    f.buffer = null;
    f.stateT += 1;
    if (f.stateT >= (f.downT || 45) && f.onGround) {
      f.state = 'idle'; f.stateT = 0; f.combo = 0;
      // Wake-up invulnerability (~10f): the attacker recovers from a grab
      // faster than the victim gets up, so without this the same grab loops
      // forever on okizeme.
      f.invuln = 10;
    }
    return;
  }
  // Capture fresh attack presses in every actionable state — hitstun,
  // blockstun, mid-attack, idle — so a press slightly early is buffered
  // instead of swallowed.
  captureAttackInput(f, o, input);
  if (f.state === 'hitstun' || f.state === 'blockstun') {
    f.stateT += 1;
    if (f.stateT >= f.stun) {
      f.state = 'idle'; f.stateT = 0; f.combo = 0;
      // Fall through: a buffered input fires on the recovery frame itself.
    } else return;
  }
  if (f.state === 'attack') {
    const m = f.attack;
    f.attackT += 1; f.stateT += 1;
    // Charge runs forward ONLY during its active frames: the 16f startup
    // used to add +7px/step (+105px) before the first active frame.
    if (m.kind === 'charge' && f.attackT >= m.startup && f.attackT < m.startup + m.active) f.x += f.facing * CHARGE_SPEED;
    if (f.attackT === m.startup) fireSpecial(match, i, m);
    // Vault / dive / somersault leave the ground when their active frames
    // start — never during startup, never at frame 0.
    if (f.attackT === m.startup && (m.kind === 'vault' || m.kind === 'somersault')) { f.vy = -11; f.vx = f.facing * VAULT_SPEED; f.onGround = false; }
    if (f.attackT === m.startup && m.kind === 'dive') { f.vy = -13; f.vx = f.facing * DIVE_SPEED; f.onGround = false; }
    if (f.attackT >= m.startup && f.attackT < m.startup + m.active) resolveAttackHit(match, i);
    // A counter reply can put the attacker in hitstun mid-swing: leave the
    // stun alone instead of letting the attack-end branch clobber it.
    if (f.state !== 'attack') return;
    if (f.buffer && tryCancel(match, i)) { f.buffer = null; return; }
    if (f.attackT >= m.startup + m.active + m.recovery) {
      f.attack = null; f.state = 'idle'; f.stateT = 0; f.countering = false; f.passThrough = false;
      // Fall through: a buffered input fires on the recovery frame itself.
    } else return;
  }
  // Idle / walk / jump: read fresh input.
  f.blocking = !!input.block && f.onGround;
  f.state = f.blocking ? 'block' : (f.onGround ? 'idle' : 'jump');
  f.stateT += 1;
  const spd = f.def.speed * (f.slow > 0 ? 0.45 : 1) * (f.def.id === 'baal' ? (f.stance === 'storm' ? 1.15 : 0.85) : 1);
  let dir = 0;
  if (input.left) dir -= 1;
  if (input.right) dir += 1;
  if (dir !== 0 && !f.blocking) {
    f.vx = dir * spd;
    f.walkPhase += 0.25;
    if (f.onGround) f.state = 'walk';
  } else {
    f.vx = 0;
  }
  if (input.jump && f.onGround && !f.blocking) {
    f.vy = f.def.jump; f.onGround = false; f.state = 'jump';
    match.events.push({ type: 'jump', by: i });
  }
  // Super is a chord: Special + Heavy together at full meter (input.super
  // is set by the keyboard tracker when either key is held and the other is
  // tapped, or by a one-press alt-super key; the rules also accept
  // special+heavy on the same frame). A full meter NEVER locks the player
  // out of specials — Special alone always fires a special, even at MAX.
  // Order matters: the chord is checked before light/heavy, or the heavy
  // half of the chord would eat the input. The buffered (or just-pressed)
  // attack fires here, on the first frame the fighter is actionable.
  //
  // CHORD HOLD: a fresh Special at full meter waits up to
  // SPECIAL_HOLD_FRAMES steps before firing, so a Heavy pressed 1-3 frames
  // after the Special still upgrades the pending buffer into a super
  // (captureAttackInput) instead of arriving one frame too late. A
  // short-meter Special fires at once — there is no chord to wait for —
  // and so does any Special whose hold already elapsed.
  if (f.buffer) {
    const held = f.buffer.action === 'special' && f.meter >= METER_MAX
      && f.buffer.age < SPECIAL_HOLD_FRAMES;
    if (!held && dispatchAttack(match, i, f.buffer)) f.buffer = null;
  }
}

function stepProjectiles(match) {
  for (const p of match.projectiles) {
    p.x += p.vx;
    if (p.returning) {
      const o = match.fighters[p.owner];
      const dx = o.x - p.x;
      p.vx = Math.sign(dx || 1) * 10;
      if (Math.abs(dx) < 30) { p.dead = true; continue; }
    }
    const t = match.fighters[1 - p.owner];
    const hb = { x1: p.x - p.range, x2: p.x + p.range, y1: p.y - 26, y2: p.y + 26 };
    if (!p.hit && t.state !== 'ko' && boxesOverlap(hb, hurtbox(t))) {
      p.hit = true;
      if (p.returns && !p.returning) {
        p.returning = true; p.dmg = p.returnDmg;
        applyHit(match, match.fighters[p.owner], t, { dmg: p.dmg, hitstun: 18, blockstun: 12, kind: 'projectile', knockdown: !!p.knockdown });
        p.hit = false; // the returning hammer can hit again on the way back
        continue;
      }
      p.dead = true;
      const result = applyHit(match, match.fighters[p.owner], t, { dmg: p.dmg, hitstun: 18, blockstun: 12, kind: 'projectile', knockdown: !!p.knockdown });
      if (result === 'hit' && p.kind === 'vortex') {
        // Tidal Pull: a hit victim is dragged toward Kanaloa (a block stops the pull).
        // Zero the hit knockback first, or it shoves the victim back out again.
        const owner = match.fighters[p.owner];
        t.vx = 0;
        const dir = t.x > owner.x ? -1 : 1;
        t.x = Math.max(ARENA.left, Math.min(ARENA.right, t.x + dir * (p.pull || 90)));
        match.events.push({ type: 'pull', by: p.owner, x: t.x });
      }
    }
    if (p.x < 20 || p.x > ARENA.width - 20) {
      if (p.returns && !p.returning) { p.returning = true; p.dmg = p.returnDmg; }
      else p.dead = true;
    }
  }
  match.projectiles = match.projectiles.filter((p) => !p.dead);
}

function stepStrikes(match) {
  for (const s of match.strikes) {
    // Tracking super strikes follow the victim (plus their fixed offset)
    // until they land; single Storm Calls stay where they were cast.
    if (s.track) {
      const t = match.fighters[1 - s.owner];
      if (t.state !== 'ko') s.x = t.x + (s.offset || 0);
    }
    s.delay -= 1;
    if (s.delay === 12) match.events.push({ type: 'telegraph', x: s.x });
    if (s.delay <= 0 && !s.fired) {
      s.fired = true;
      const t = match.fighters[1 - s.owner];
      const atk = match.fighters[s.owner];
      if (t.state !== 'ko' && Math.abs(t.x - s.x) < (s.wide ? 70 : 46) && t.onGround) {
        applyHit(match, atk, t, { dmg: s.dmg, hitstun: 18, blockstun: 12, kind: 'storm' });
      }
      match.events.push({ type: 'lightning', x: s.x });
    }
  }
  match.strikes = match.strikes.filter((s) => !s.fired || s.delay > -6);
}

function stepStars(match) {
  // Xaman Ek's orbiting stars: they circle their owner and burst on contact.
  for (const s of match.stars) {
    const owner = match.fighters[s.owner];
    s.angle += 0.09;
    s.x = owner.x + Math.cos(s.angle) * 74;
    s.y = owner.y - owner.def.height * 0.55 + Math.sin(s.angle) * 42;
    const t = match.fighters[1 - s.owner];
    if (t.state !== 'ko' && Math.abs(t.x - s.x) < 34 && Math.abs((t.y - t.def.height / 2) - s.y) < 60) {
      s.dead = true;
      applyHit(match, owner, t, { dmg: s.dmg, hitstun: 14, blockstun: 10, kind: 'star' });
      match.events.push({ type: 'starHit', by: s.owner, x: s.x, y: s.y });
    }
    if (owner.state === 'ko') s.dead = true;
  }
  match.stars = match.stars.filter((s) => !s.dead);
}

function stepTraps(match) {
  for (const t of match.traps) {
    const victim = match.fighters[1 - t.owner];
    if (t.armed && victim.onGround && Math.abs(victim.x - t.x) < 34 && victim.state !== 'ko') {
      t.armed = false;
      victim.slow = t.slow;
      applyHit(match, match.fighters[t.owner], victim, { dmg: t.dmg, hitstun: 18, blockstun: 12, kind: 'trap' });
      match.events.push({ type: 'trap', x: t.x });
    }
  }
  match.traps = match.traps.filter((t) => t.armed);
}

function endRound(match, winner, reason) {
  match.phase = 'roundEnd'; match.phaseT = 0;
  match.roundWinner = winner;
  match.events.push({ type: 'roundEnd', winner, reason });
  if (winner >= 0) {
    match.wins[winner] += 1;
    if (match.wins[winner] >= 2) {
      match.matchWinner = winner;
      match.events.push({ type: 'matchEnd', winner });
    }
  }
}

function startRound(match) {
  match.round += 1;
  match.timer = ROUND_SECONDS * 60;
  match.projectiles = []; match.traps = []; match.strikes = []; match.stars = [];
  match.fighters[0] = makeFighter(match.fighters[0].def, ARENA.left + 130, 1);
  match.fighters[1] = makeFighter(match.fighters[1].def, ARENA.right - 130, -1);
  match.phase = 'intro'; match.phaseT = 0;
  match.events.push({ type: 'announce', text: `ROUND ${match.round}` });
}

export function stepMatch(match, inputs) {
  match.time += 1;
  match.events = match.events.filter((e) => e.type === 'announce' && match.phaseT < 2);
  if (match.hitStop > 0) { match.hitStop -= 1; return match; }
  if (match.shake > 0) match.shake -= 1;

  if (match.phase === 'intro') {
    match.phaseT += 1;
    if (match.phaseT === 50) match.events.push({ type: 'announce', text: 'FIGHT!' });
    if (match.phaseT >= 70) { match.phase = 'fight'; match.phaseT = 0; }
    return match;
  }
  if (match.phase === 'roundEnd') {
    match.phaseT += 1;
    for (const f of match.fighters) if (f.state === 'ko') f.stateT += 1;
    if (match.phaseT >= 150) {
      if (match.matchWinner >= 0) { match.phase = 'matchEnd'; match.phaseT = 0; }
      else startRound(match);
    }
    return match;
  }
  if (match.phase === 'matchEnd') { match.phaseT += 1; return match; }

  // phase === 'fight'
  match.timer -= 1;
  // Facing always tracks the opponent while not attacking.
  for (let i = 0; i < 2; i += 1) {
    const f = match.fighters[i];
    const o = other(match, i);
    if (f.state !== 'attack' && f.state !== 'ko') f.facing = o.x >= f.x ? 1 : -1;
  }
  for (let i = 0; i < 2; i += 1) stepFighter(match, i, inputs[i] || {});
  // Physics: gravity, ground, arena bounds, body push-apart.
  for (const f of match.fighters) {
    if (!f.onGround) {
      f.vy += GRAVITY;
      if (f.state !== 'attack') f.y += f.vy;
      else f.y += f.vy * 0.6;
      if (f.y >= ARENA.groundY) { f.y = ARENA.groundY; f.vy = 0; f.onGround = true; if (f.state === 'jump') f.state = 'idle'; }
    }
    f.x += f.vx;
    // Airborne lunge boost (+50% vx) only while the move's active frames
    // are live — during startup the move is still grounded and planted,
    // and during recovery it keeps only its base vx as momentum.
    if (f.state === 'attack' && f.attack && (f.attack.kind === 'vault' || f.attack.kind === 'dive')
      && f.attackT >= f.attack.startup && f.attackT < f.attack.startup + f.attack.active) f.x += f.vx * 0.5;
    f.x = Math.max(ARENA.left, Math.min(ARENA.right, f.x));
  }
  const [a, b] = match.fighters;
  const overlap = (a.def.width + b.def.width) / 2 - Math.abs(a.x - b.x);
  if (overlap > 0 && a.onGround && b.onGround && a.state !== 'ko' && b.state !== 'ko' && !a.passThrough && !b.passThrough) {
    const push = overlap / 2;
    const dir = a.x < b.x ? -1 : 1;
    a.x = Math.max(ARENA.left, a.x + dir * push);
    b.x = Math.min(ARENA.right, b.x - dir * push);
  }
  stepProjectiles(match);
  stepStrikes(match);
  stepStars(match);
  stepTraps(match);

  const [f1, f2] = match.fighters;
  if (f1.hp <= 0 && f2.hp <= 0) endRound(match, -1, 'double-ko');
  else if (f1.hp <= 0) endRound(match, 1, 'ko');
  else if (f2.hp <= 0) endRound(match, 0, 'ko');
  else if (match.timer <= 0) {
    if (f1.hp === f2.hp) endRound(match, -1, 'draw');
    else endRound(match, f1.hp > f2.hp ? 0 : 1, 'time');
  }
  return match;
}

export function rematch(match) {
  const p1 = match.fighters[0].def.id;
  const p2 = match.fighters[1].def.id;
  return createMatch(p1, p2, match.mode);
}

// Fallback CPU state, kept on the match so the stateless-looking
// cpuInput() can still schedule a reaction-delayed block. (The real
// VS-CPU brain lives in rules/cpu.js; this fallback is only used before
// its dynamic import resolves.)
function fallbackCpuState(match, me) {
  if (!match._fallbackCpu) match._fallbackCpu = {};
  if (!match._fallbackCpu[me]) {
    match._fallbackCpu[me] = { reactAt: -1, wantBlock: false, lastAttack: null, lastAttackEnd: -1e9 };
  }
  return match._fallbackCpu[me];
}

// Simple CPU brain for practice mode: returns an input object each frame.
// Approach when far, block sometimes when the opponent attacks, punish in range.
// The block is NEVER instant: when the opponent starts an attack it is only
// SCHEDULED, and fires 8-12 frames later — and only ~40% of the time even
// then — exactly the reaction shape of the real brain in rules/cpu.js. A
// block scheduled just before a fast jab ends still lands as a short
// "late block" (up to 25 frames after the attack ended), which is what
// catches the next hit of a jab string.
export function cpuInput(match, me, rng = Math.random) {
  const f = match.fighters[me];
  const o = match.fighters[1 - me];
  const dist = Math.abs(o.x - f.x);
  const toward = o.x > f.x ? 'right' : 'left';
  const away = toward === 'right' ? 'left' : 'right';
  const input = { left: false, right: false, jump: false, block: false, light: false, heavy: false, special: false, down: false };
  const fb = fallbackCpuState(match, me);
  // Observe: opponent attack starts (public state only, never input).
  if (o.state === 'attack' && o.attack && o.attack !== fb.lastAttack) {
    fb.lastAttack = o.attack;
    if (dist < 260 && o.attackT <= 2) {
      fb.reactAt = match.time + 8 + Math.floor(rng() * 5);
      fb.wantBlock = rng() < 0.4;
    }
  } else if (o.state !== 'attack') {
    if (fb.lastAttack) fb.lastAttackEnd = match.time;
    fb.lastAttack = null;
  }
  if (match.phase !== 'fight' || f.state === 'attack' || f.state === 'hitstun' || f.state === 'blockstun') return input;
  // Execute: a scheduled block whose reaction delay has elapsed.
  if (fb.wantBlock && match.time >= fb.reactAt && dist < 260
    && (o.state === 'attack' || match.time - fb.lastAttackEnd <= 25)) {
    fb.wantBlock = false;
    input.block = true;
    return input;
  }
  if (match.time > fb.reactAt) fb.wantBlock = false; // the moment passed; don't linger
  if (f.meter >= METER_MAX && dist < 200 && rng() < 0.5) { input.special = true; input.heavy = true; input.super = true; return input; }
  if (dist > 170) { input[toward] = true; if (rng() < 0.06) input.jump = true; return input; }
  if (dist > 90 && rng() < 0.2) { input.special = true; return input; }
  if (rng() < 0.55) input.light = true;
  else if (rng() < 0.7) input.heavy = true;
  else input[away] = true;
  return input;
}
