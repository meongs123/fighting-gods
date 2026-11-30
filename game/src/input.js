// FIGHTING GODS — keyboard input. Two players share one keyboard.
// Directions are ARENA-ABSOLUTE: out.left means the physical left key, and
// out.right the physical right key, for both players. The rules
// (stepFighter) interpret them against each fighter's facing, so P2 — who
// faces left — walks toward P1 with ArrowRight, exactly like P1 walks
// toward P2 with D. (An earlier version returned toward/away here while the
// rules read them as absolute, which inverted P2's walk and swapped P2's
// forward/back special selection.)
// Edge detection: light / heavy / special / jump fire only on the press frame.
// Super chord: `super` is true when the special key is held and heavy is
// tapped, or heavy is held and special is tapped (or both tapped together),
// so a human does not need a frame-perfect simultaneous press.
export const P1_KEYS = { left: 'KeyA', right: 'KeyD', jump: 'KeyW', block: 'KeyS', light: 'KeyF', heavy: 'KeyG', special: 'KeyH' };
export const P2_KEYS = { left: 'ArrowLeft', right: 'ArrowRight', jump: 'ArrowUp', block: 'ArrowDown', light: 'KeyK', heavy: 'KeyL', special: 'Semicolon' };

export function createInputTracker() {
  const down = new Set();
  const prev = new Set();
  return {
    attach(scene) {
      scene.input.keyboard.on('keydown', (e) => { down.add(e.code); });
      scene.input.keyboard.on('keyup', (e) => { down.delete(e.code); });
      // Keep arrows/space from scrolling the page while fighting.
      scene.input.keyboard.addCapture(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space']);
    },
    isDown(code) { return down.has(code); },
    // Read one frame of input for a player. Call once per frame per player.
    read(keys, facing) {
      void facing; // directions are arena-absolute; the rules handle facing.
      const specialDown = down.has(keys.special);
      const heavyDown = down.has(keys.heavy);
      const specialEdge = specialDown && !prev.has(keys.special);
      const heavyEdge = heavyDown && !prev.has(keys.heavy);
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
        super: (specialDown && heavyEdge) || (heavyDown && specialEdge),
      };
      return out;
    },
    endFrame() {
      prev.clear();
      for (const c of down) prev.add(c);
    },
  };
}
