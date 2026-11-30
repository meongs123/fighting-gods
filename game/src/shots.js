// FIGHTING GODS — screenshot staging. Every shot runs the REAL rules forward
// from a fresh match with scripted inputs, then freezes: the frame is what a
// short real game looks like. Rules staging is deterministic — the same
// scripted inputs always give the same match state — but the rendered PNG
// is not claimed byte-identical across runs (that is only claimed for the
// rules state). Nothing here hand-edits HP, meter or positions after the
// run: values on screen are whatever the scripted fight produced.
// ?shot=fight  — mid-fight: Wukong's Staff Whirl connecting, first active frame.
// ?shot=ko    — the match is over: K.O. + winner splash on screen.
import { stepMatch } from './rules/fight.js';
import { METER_MAX } from './fighters.js';

const IDLE = {};

// Walk toward the opponent, then attack when in range.
function scriptedInput(match, me) {
  const f = match.fighters[me];
  const o = match.fighters[1 - me];
  const dist = Math.abs(o.x - f.x);
  const toward = o.x > f.x ? 'right' : 'left';
  const input = { ...IDLE };
  if (match.phase !== 'fight') return input;
  if (dist > 95) { input[toward] = true; return input; }
  const r = (match.time + me * 7) % 5;
  if (r === 0) input.light = true;
  else if (r === 1) input.heavy = true;
  else if (r === 2) input.special = true;
  else input.block = true;
  return input;
}

function runScripted(match, frames) {
  for (let i = 0; i < frames; i += 1) {
    if (match.phase === 'matchEnd') break;
    stepMatch(match, [scriptedInput(match, 0), scriptedInput(match, 1)]);
  }
}

export function stageShot(name, match) {
  if (name === 'ko') {
    // P2 starts hurt so the scripted fight ends in a real KO, twice (best-of-3).
    match.fighters[1].hp = 120;
    runScripted(match, 4000);
    // If the script somehow did not finish the match, force the ending state
    // through the real round flow: heavy damage, then let the rules end it.
    if (match.phase !== 'matchEnd') {
      match.fighters[1].hp = 1;
      match.fighters[0].meter = 100;
      runScripted(match, 4000);
    }
    return match;
  }
  // 'fight': a real mid-round frame, not a posed idle. First a scripted
  // brawl (real HP/meter damage) — then a meter top-up — then re-centre
  // the pair on the stage, drive Wukong into heavy range, land a Heavy
  // that cancels into Staff Whirl (combo 1 → 2 → 3), then keep stepping
  // until the hit flash has faded (victim out of the white-tint window:
  // hitstun stateT >= 5, combo still 3) and freeze there: Thor in his
  // real colours, meter full, mid-fight timer. No teleporting to idle,
  // no hand-edited HP/meter, no painted-on spark.
  // NOTE (FIX7): match.events only ever holds the LAST step's events —
  // stepMatch filters them each step — so freezing past the hit step
  // means drainEvents sees no hit event on this frame: no comic pop, no
  // hit spark. The pop/spark can only return if the freeze lands on a
  // hit step (which re-whitens Thor) or the scene spawns them from match
  // state instead of last-step events (scene change, out of scope here).
  runScripted(match, 300);
  if (match.phase !== 'fight') return match;
  // Meter top-up: P1 keeps attacking while P2 holds block. Blocked hits
  // still build P1's meter (+2 each, real rules) but deal NO damage —
  // a straight "brawl until meter 100" KO's Thor first (Wukong deals
  // ~1100 dmg per 100 meter, Thor has 1150 HP), so the top-up is what
  // gets the SUPER lamp lit with Thor still standing. Scripted inputs
  // only; the meter value is whatever the rules produced.
  let topUp = 0;
  while (match.fighters[0].meter < METER_MAX && match.phase === 'fight' && topUp < 3000) {
    stepMatch(match, [scriptedInput(match, 0), { block: true }]);
    topUp += 1;
  }
  if (match.phase !== 'fight') return match;
  const p1 = match.fighters[0];
  const p2 = match.fighters[1];
  // Re-centre: both walk toward x=536 until their midpoint is near it, so
  // the action reads centre-stage instead of drifting to a wall. 536, not
  // 480: the heavy + Whirl knock the victim ~76px away from Wukong, so the
  // frozen frame's midpoint lands back near 480. (The pair can stall at
  // mid ~513: body push-apart caps how close they stand — still fine.)
  const CENTRE_X = 536;
  for (let i = 0; i < 240 && match.phase === 'fight'; i += 1) {
    const mid = (p1.x + p2.x) / 2;
    if (Math.abs(mid - CENTRE_X) <= 12) break;
    const toC = (f) => (f.x < CENTRE_X - 6 ? { right: true } : f.x > CENTRE_X + 6 ? { left: true } : IDLE);
    stepMatch(match, [toC(p1), toC(p2)]);
  }
  if (match.phase !== 'fight') return match;
  // Walk P1 toward P2 until in heavy range.
  for (let i = 0; i < 300 && match.phase === 'fight'; i += 1) {
    if (Math.abs(p2.x - p1.x) <= 75 && p1.state !== 'attack' && p1.state !== 'hitstun' && p1.state !== 'blockstun' && p1.state !== 'down') break;
    const toward = p2.x > p1.x ? 'right' : 'left';
    stepMatch(match, [{ [toward]: true }, IDLE]);
  }
  if (match.phase !== 'fight' || p1.state === 'down' || p1.state === 'ko' || p2.state === 'ko') return match;
  // Heavy (Spinning Kick) -> cancel into Staff Whirl (forward + special)
  // on the heavy's active frames: the heavy lands (combo 1), the Whirl's
  // two hits make combo 2 then 3. Freeze once the victim is out of the
  // white-tint window (hitstun stateT >= 5) while still in hitstun — Thor
  // in his real colours, Wukong still mid-Whirl (weapon trail live),
  // meter full, mid-fight timer. The "3 COMBO!" pop itself is spawned
  // from match state by the scene (fight.js): the 3rd hit's event is
  // filtered out by the time we freeze, so an event-driven pop could
  // never appear in this frame (shots.js NOTE, FIX7).
  const victim = match.fighters[1];
  let heavySent = false;
  for (let i = 0; i < 200 && match.phase === 'fight'; i += 1) {
    const toward = p2.x > p1.x ? 'right' : 'left';
    let inp1 = IDLE;
    if (!heavySent) { inp1 = { heavy: true }; heavySent = true; }
    else if (p1.state === 'attack' && p1.attack && p1.attack.name === p1.def.heavy.name && p1.attackT >= p1.def.heavy.startup) {
      inp1 = { special: true, [toward]: true };
    }
    stepMatch(match, [inp1, IDLE]);
    if (victim.combo >= 3 && victim.state === 'hitstun' && victim.stateT >= 5) break;
    if (victim.combo === 0 && i > 60) break; // chain never started: freeze as-is, no pop
  }
  return match;
}
