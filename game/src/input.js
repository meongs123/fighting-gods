// FIGHTING GODS — keyboard input. Two players share one keyboard.
// Directions are ARENA-ABSOLUTE: out.left means the physical left key, and
// out.right the physical right key, for both players. stepFighter uses the
// direction straight as velocity (vx = dir * speed) with NO facing
// conversion, so P2 — who faces left — walks TOWARD P1 with ArrowLeft and
// AWAY with ArrowRight, exactly like P1 walks toward P2 with D and away
// with A. (An earlier version returned toward/away here while the rules
// read them as absolute, which inverted P2's walk and swapped P2's
// forward/back special selection. Do not "fix" this back to facing-
// relative: the forward special for P2 is the LEFT key, because forward
// is where the opponent stands, and the rules resolve that from the
// direction keys at press time.)
//
// Identity is ALWAYS e.code, never e.key: e.key depends on keyboard layout
// (on some layouts ';' arrives as a dead key or a different character),
// while e.code is the physical key — 'Semicolon' is 'Semicolon' everywhere.
// Every control key is preventDefault-ed (and addCapture-d) so the page
// never scrolls on arrows/Space and Firefox never opens Quick Find.
//
// Edge detection: light / heavy / special / jump fire only on the press frame.
// Super chord: `super` is true when the special key is held and heavy is
// tapped, or heavy is held and special is tapped (or both tapped together),
// so a human does not need a frame-perfect simultaneous press. A 5-frame
// CHORD BUFFER also counts the chord when both keys are PRESSED within 5
// frames even if the first was already released — that covers 2KRO/3KRO
// keyboards where the two halves of a chord land 1-2 ticks apart. The
// legacy hold+tap (one key held for any length, the other tapped) still
// works exactly as before; the buffer only ADDS detections, never removes.
// One-press alt-super: Space = P1 super, Enter / Shift (either side) =
// P2 super. R stays Rematch (the fight scene owns R at matchEnd; this
// tracker never triggers menu / start / reset actions — it only reports
// key state, and the scene decides what a key means in its own context, so
// Enter as P2 super is fight-scoped by construction: the title scene never
// reads this tracker).
//
// Blur: when the window loses focus every held key is cleared, so no key
// can stick down across an alt-tab.
export const P1_KEYS = { left: 'KeyA', right: 'KeyD', jump: 'KeyW', block: 'KeyS', light: 'KeyF', heavy: 'KeyG', special: 'KeyH', superKeys: ['Space'] };
export const P2_KEYS = { left: 'ArrowLeft', right: 'ArrowRight', jump: 'ArrowUp', block: 'ArrowDown', light: 'KeyK', heavy: 'KeyL', special: 'Semicolon', superKeys: ['Enter', 'ShiftLeft', 'ShiftRight'] };
// Chord buffer: both halves of a super chord pressed within this many
// tracker reads (one read per player per rules frame-step) count as a chord.
export const CHORD_WINDOW_FRAMES = 5;

function collectCodes(...keySets) {
  const out = [];
  for (const ks of keySets) {
    for (const v of Object.values(ks)) {
      if (Array.isArray(v)) out.push(...v);
      else out.push(v);
    }
  }
  return [...new Set(out)];
}

// Every physical key this tracker owns. Used for preventDefault + capture.
export const CONTROL_CODES = new Set(collectCodes(P1_KEYS, P2_KEYS));

export function createInputTracker() {
  const down = new Set();
  const prev = new Set();
  // Per-player chord memory: frames (reads) since the Special / Heavy half
  // of a super chord was pressed. Infinity = no press pending.
  const chordState = new Map();
  function chordFor(keys) {
    let st = chordState.get(keys);
    if (!st) { st = { specialAge: Infinity, heavyAge: Infinity }; chordState.set(keys, st); }
    return st;
  }
  function clearAll() {
    down.clear();
    prev.clear();
    for (const st of chordState.values()) { st.specialAge = Infinity; st.heavyAge = Infinity; }
  }
  return {
    attach(scene) {
      const kb = scene.input.keyboard;
      kb.on('keydown', (e) => {
        if (!e || !e.code) return;
        // preventDefault for control keys only: browser keys (F5, etc.)
        // keep their default behaviour.
        if (CONTROL_CODES.has(e.code) && typeof e.preventDefault === 'function') e.preventDefault();
        down.add(e.code);
      });
      kb.on('keyup', (e) => { if (e && e.code) down.delete(e.code); });
      // Window blur: no stuck keys. Phaser's keyboard plugin re-emits the
      // window blur as a 'blur' event; the window listener is the belt to
      // those braces (guarded so this module still loads in node --test).
      if (typeof kb.on === 'function') kb.on('blur', clearAll);
      if (typeof window !== 'undefined' && window && typeof window.addEventListener === 'function') {
        window.addEventListener('blur', clearAll);
      }
      // Keep arrows/space/enter/shift and every control key from scrolling
      // the page, triggering Quick Find, or activating a focused button
      // while fighting.
      kb.addCapture([...CONTROL_CODES]);
    },
    isDown(code) { return down.has(code); },
    // Clear every held key + pending chord half (blur, or an explicit reset).
    clear() { clearAll(); },
    // Read one frame of input for a player. Call once per frame per player.
    read(keys, facing) {
      void facing; // directions are arena-absolute; the rules handle facing.
      const st = chordFor(keys);
      // One read = one rules frame-step for this player, so the chord ages
      // count steps, not wall time — they freeze with the rules during
      // hit-stop, exactly like the rules-side input buffer.
      st.specialAge += 1;
      st.heavyAge += 1;
      const specialDown = down.has(keys.special);
      const heavyDown = down.has(keys.heavy);
      const specialEdge = specialDown && !prev.has(keys.special);
      const heavyEdge = heavyDown && !prev.has(keys.heavy);
      if (specialEdge) st.specialAge = 0;
      if (heavyEdge) st.heavyAge = 0;
      const superKeys = keys.superKeys || [];
      const altSuperEdge = superKeys.some((c) => down.has(c) && !prev.has(c));
      // Legacy hold+tap (either half held, the other tapped — any age) OR
      // the chord buffer (both halves PRESSED within the window, even if
      // the first was already released — the 2KRO/3KRO case).
      const chordNow = (specialDown && heavyEdge) || (heavyDown && specialEdge);
      const chordBuffered = (specialEdge || heavyEdge)
        && st.specialAge <= CHORD_WINDOW_FRAMES && st.heavyAge <= CHORD_WINDOW_FRAMES;
      const superOut = altSuperEdge || chordNow || chordBuffered;
      // A fired chord consumes both halves: a later lone Heavy must not
      // re-trigger a super off the already-spent Special press.
      if (superOut) { st.specialAge = Infinity; st.heavyAge = Infinity; }
      const out = {
        left: down.has(keys.left),
        right: down.has(keys.right),
        jump: down.has(keys.jump) && !prev.has(keys.jump),
        block: down.has(keys.block),
        down: down.has(keys.block),
        light: down.has(keys.light) && !prev.has(keys.light),
        heavy: heavyEdge,
        special: specialEdge,
        // Super chord: either key held + the other tapped, or both tapped.
        // One-press alt-super: Space (P1) / Enter / Shift (P2).
        super: superOut,
      };
      return out;
    },
    endFrame() {
      prev.clear();
      for (const c of down) prev.add(c);
    },
  };
}
