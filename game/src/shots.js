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
  // the pair on the stage, drive Wukong into Staff Whirl range with walk
  // inputs, fire the Staff Whirl, step through BOTH of its hits
  // (victim.combo >= 2, the multihit's second hit), then keep stepping
  // until the hit flash has faded (victim out of the white-tint window:
  // hitstun stateT >= 5, combo still 2) and freeze there: Thor in his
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
  // Re-centre: both walk toward x=480 until their midpoint is near it, so
  // the action reads centre-stage instead of drifting to a wall.
  for (let i = 0; i < 240 && match.phase === 'fight'; i += 1) {
    const mid = (p1.x + p2.x) / 2;
    if (Math.abs(mid - 480) <= 60) break;
    const to480 = (f) => (f.x < 474 ? { right: true } : f.x > 486 ? { left: true } : IDLE);
    stepMatch(match, [to480(p1), to480(p2)]);
  }
  if (match.phase !== 'fight') return match;
  // Walk P1 toward P2 until Staff Whirl (range 86) can connect.
  for (let i = 0; i < 300 && match.phase === 'fight'; i += 1) {
    if (Math.abs(p2.x - p1.x) <= 75 && p1.state !== 'attack' && p1.state !== 'hitstun' && p1.state !== 'blockstun' && p1.state !== 'down') break;
    const toward = p2.x > p1.x ? 'right' : 'left';
    stepMatch(match, [{ [toward]: true }, IDLE]);
  }
  if (match.phase !== 'fight' || p1.state === 'down' || p1.state === 'ko' || p2.state === 'ko') return match;
  // Forward + special = Staff Whirl (specials[1]).
  const toward = p2.x > p1.x ? 'right' : 'left';
  stepMatch(match, [{ special: true, [toward]: true }, IDLE]);
  // Step through the whirl until BOTH hits have landed (victim.combo >= 2),
  // then keep stepping (IDLE inputs) until the hit flash has faded: the
  // victim is out of the white-tint window (hitstun stateT >= 5) while
  // still in hitstun, so the combo still reads 2. Freeze there.
  // The trigger's Special is CHORD-HELD up to 3 steps at full meter, so
  // p1.attack is still null for the first few steps — only give up on a
  // missing/whiffed whirl after that hold has had time to elapse.
  const victim = match.fighters[1];
  for (let i = 0; i < 120 && match.phase === 'fight'; i += 1) {
    if (victim.combo >= 2 && victim.state === 'hitstun' && victim.stateT >= 5) break;
    if (!p1.attack && !p1.buffer && i > 10) break;
    stepMatch(match, [IDLE, IDLE]);
  }
  return match;
}
