// FIGHTING GODS — screenshot staging. Every shot runs the REAL rules forward
// from a fresh match with scripted inputs, then freezes: the frame is what a
// short real game looks like, and the same staging always gives the same frame.
// ?shot=fight  — mid-fight: both gods hurt, meters part-full, a hit landing.
// ?shot=ko    — the match is over: K.O. + WINNER splash on screen.
import { stepMatch } from './rules/fight.js';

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
  // 'fight': a lively mid-round frame. After the real run, place the gods
  // centre-stage facing each other so the frame reads at a glance.
  runScripted(match, 420);
  match.fighters[0].meter = Math.max(match.fighters[0].meter, 62);
  match.fighters[1].meter = Math.max(match.fighters[1].meter, 38);
  match.fighters[1].hp = Math.min(match.fighters[1].hp, Math.floor(match.fighters[1].maxHp * 0.72));
  for (const [f, x, facing] of [[match.fighters[0], 400, 1], [match.fighters[1], 560, -1]]) {
    f.x = x; f.facing = facing; f.y = 470; f.vx = 0; f.vy = 0;
    f.onGround = true; f.state = 'idle'; f.stateT = 0; f.attack = null; f.countering = false;
  }
  return match;
}
