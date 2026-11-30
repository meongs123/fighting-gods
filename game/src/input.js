// FIGHTING GODS — keyboard input. Two players share one keyboard.
// Directions are RELATIVE to the opponent: the scene passes each fighter's
// facing, and the physical key toward the opponent becomes input.right.
// Edge detection: light / heavy / special / jump fire only on the press frame.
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
      const towardCode = facing >= 0 ? keys.right : keys.left;
      const awayCode = facing >= 0 ? keys.left : keys.right;
      const out = {
        left: down.has(awayCode),
        right: down.has(towardCode),
        jump: down.has(keys.jump) && !prev.has(keys.jump),
        block: down.has(keys.block),
        down: down.has(keys.block),
        light: down.has(keys.light) && !prev.has(keys.light),
        heavy: down.has(keys.heavy) && !prev.has(keys.heavy),
        special: down.has(keys.special) && !prev.has(keys.special),
      };
      return out;
    },
    endFrame() {
      prev.clear();
      for (const c of down) prev.add(c);
    },
  };
}
