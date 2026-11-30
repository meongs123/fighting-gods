// FIGHTING GODS — procedural WebAudio sound: every effect is synthesized,
// no audio files, no network. Created lazily on the first user gesture.
export function createAudio() {
  let ctx = null;
  let muted = false;
  let musicTimer = null;
  let beat = 0;

  function ensure() {
    if (ctx) return ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
    } catch {
      ctx = null;
    }
    return ctx;
  }

  function tone(freq, dur, type, vol, slideTo) {
    if (muted) return;
    const c = ensure();
    if (!c) return;
    try {
      const t0 = c.currentTime;
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t0);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
      gain.gain.setValueAtTime(vol, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      osc.connect(gain).connect(c.destination);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    } catch { /* audio is decoration; never break the fight */ }
  }

  function noise(dur, vol, low) {
    if (muted) return;
    const c = ensure();
    if (!c) return;
    try {
      const t0 = c.currentTime;
      const len = Math.floor(c.sampleRate * dur);
      const buf = c.createBuffer(1, len, c.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = c.createBufferSource();
      src.buffer = buf;
      const filter = c.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = low || 1200;
      const gain = c.createGain();
      gain.gain.setValueAtTime(vol, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      src.connect(filter).connect(gain).connect(c.destination);
      src.start(t0);
    } catch { /* ignore */ }
  }

  const api = {
    unlock() { ensure(); if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {}); },
    get muted() { return muted; },
    toggleMute() { muted = !muted; return muted; },
    hit(big) { noise(0.09, big ? 0.5 : 0.3, big ? 900 : 1600); tone(big ? 90 : 140, 0.1, 'square', 0.25, 50); },
    // Block: a firm metallic CLANG — two detuned high partials + a bright
    // noise snap — so a successful block is unmistakable by ear.
    block() {
      tone(1244, 0.09, 'triangle', 0.22, 880);
      tone(1866, 0.06, 'square', 0.1, 1200);
      tone(320, 0.07, 'square', 0.14, 220);
      noise(0.05, 0.2, 5200);
    },
    jump() { tone(220, 0.12, 'sine', 0.14, 440); },
    whiff() { noise(0.06, 0.1, 2400); },
    super() { tone(70, 0.5, 'sawtooth', 0.3, 700); noise(0.4, 0.25, 800); tone(880, 0.4, 'sine', 0.12, 1760); },
    ko() { tone(60, 0.7, 'sawtooth', 0.4, 30); noise(0.6, 0.4, 500); },
    announce() { tone(660, 0.09, 'square', 0.18); setTimeout(() => tone(880, 0.14, 'square', 0.18), 90); },
    select() { tone(520, 0.06, 'square', 0.15, 780); },
    startMusic() {
      if (musicTimer || muted) return;
      ensure();
      const bass = [55, 55, 65.4, 49];
      musicTimer = setInterval(() => {
        if (muted) return;
        const b = bass[beat % 4];
        tone(b, 0.22, 'triangle', 0.1);
        if (beat % 2 === 0) noise(0.05, 0.08, 4000);
        if (beat % 4 === 3) tone(b * 2, 0.12, 'square', 0.05);
        beat += 1;
      }, 240);
    },
    stopMusic() { if (musicTimer) { clearInterval(musicTimer); musicTimer = null; } },
  };
  return api;
}
