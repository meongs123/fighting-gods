// FIGHTING GODS — the fight scene. Rules live in rules/fight.js; this scene
// only reads match state, draws it, and feeds keyboard input back in fixed
// 1/60 s steps. HUD, stage, crowd, sparks, announcements and the winner
// splash are all drawn here. Sparks come only from real hit/block/counter
// events — never painted on for a screenshot.
import { ARENA, ROUND_SECONDS, METER_MAX } from '../fighters.js';
import { createMatch, stepMatch, rematch, cpuInput } from '../rules/fight.js';
import { drawStage, drawCrowd, drawFighter, drawPortrait, drawProjectileFx, drawStarFx } from '../art.js';
import { createInputTracker, P1_KEYS, P2_KEYS } from '../input.js';
import { stageShot } from '../shots.js';

const STEP = 1 / 60;

export class FightScene extends Phaser.Scene {
  constructor() { super('fight'); }

  init(data) {
    this.p1Id = data.p1Id || 'wukong';
    this.p2Id = data.p2Id || 'thor';
    this.mode = data.mode || '2p';
    this.shot = data.shot || null; // 'fight' | 'ko' | null
  }

  create() {
    this.match = createMatch(this.p1Id, this.p2Id, this.mode);
    this.tracker = createInputTracker();
    this.tracker.attach(this);
    this.acc = 0;
    this.paused = false;
    this.frozen = false;
    this.sparks = [];
    this.excitement = 0;
    this.shotReadySent = false;

    // Stage + crowd (static layer + animated crowd layer).
    this.stageG = this.add.graphics();
    drawStage(this.stageG);
    this.crowdG = this.add.graphics();

    // Fighters: one container + graphics each, mirrored by facing.
    this.fighterViews = this.match.fighters.map((f) => {
      const c = this.add.container(f.x, f.y);
      const g = this.add.graphics();
      c.add(g);
      return { c, g };
    });
    this.fxG = this.add.graphics();
    this.flashRect = this.add.rectangle(0, 0, ARENA.width, ARENA.height, 0xffffff, 0).setOrigin(0);

    // HUD.
    this.hudG = this.add.graphics();
    this.portraitG = [this.add.graphics(), this.add.graphics()];
    this.timerText = this.add.text(480, 30, String(ROUND_SECONDS), {
      fontFamily: 'system-ui, sans-serif', fontSize: '40px', fontStyle: '900', color: '#ffffff',
    }).setOrigin(0.5).setStroke('#1c1430', 6);
    this.nameText = [
      this.add.text(66, 58, '', { fontFamily: 'system-ui, sans-serif', fontSize: '13px', fontStyle: '700', color: '#ffffff' }),
      this.add.text(894, 58, '', { fontFamily: 'system-ui, sans-serif', fontSize: '13px', fontStyle: '700', color: '#ffffff' }).setOrigin(1, 0),
    ];
    this.archText = [
      this.add.text(66, 74, '', { fontFamily: 'system-ui, sans-serif', fontSize: '10px', color: '#b8bdd0' }),
      this.add.text(894, 74, '', { fontFamily: 'system-ui, sans-serif', fontSize: '10px', color: '#b8bdd0' }).setOrigin(1, 0),
    ];
    this.roundText = this.add.text(480, 72, '', {
      fontFamily: 'system-ui, sans-serif', fontSize: '13px', fontStyle: '900', color: '#ffe9a8',
    }).setOrigin(0.5).setStroke('#1c1430', 4);
    this.maxText = [
      this.add.text(66, 512, '', { fontFamily: 'system-ui, sans-serif', fontSize: '14px', fontStyle: '900', color: '#ffd94a' }),
      this.add.text(894, 512, '', { fontFamily: 'system-ui, sans-serif', fontSize: '14px', fontStyle: '900', color: '#ffd94a' }).setOrigin(1, 0),
    ];
    this.announceText = this.add.text(480, 220, '', {
      fontFamily: 'system-ui, sans-serif', fontSize: '64px', fontStyle: '900', color: '#ffd94a', align: 'center',
    }).setOrigin(0.5).setStroke('#3a0a0a', 12);
    this.subText = this.add.text(480, 300, '', {
      fontFamily: 'system-ui, sans-serif', fontSize: '20px', color: '#ffffff', align: 'center',
    }).setOrigin(0.5).setStroke('#1c1430', 6);
    this.helpText = this.add.text(480, 528, 'P1: WASD + F/G/H    ·    P2: ←→↑↓ + K/L/;    ·    S / ↓ block    ·    Esc pause    ·    M mute', {
      fontFamily: 'system-ui, sans-serif', fontSize: '12px', color: '#d8dce8',
    }).setOrigin(0.5);
    this.pauseText = this.add.text(480, 270, 'PAUSED — Esc to resume', {
      fontFamily: 'system-ui, sans-serif', fontSize: '28px', fontStyle: '700', color: '#ffffff',
    }).setOrigin(0.5).setVisible(false);
    this.time.delayedCall(5000, () => { if (this.helpText) this.helpText.setVisible(false); });

    this.input.keyboard.on('keydown-ESC', () => {
      if (this.match.phase === 'matchEnd') { this.scene.start('title'); return; }
      this.paused = !this.paused;
      this.pauseText.setVisible(this.paused);
    });
    this.input.keyboard.on('keydown-R', () => {
      if (this.match.phase === 'matchEnd') this.scene.restart({ p1Id: this.p1Id, p2Id: this.p2Id, mode: this.mode });
    });
    this.input.keyboard.on('keydown-T', () => {
      if (this.match.phase === 'matchEnd') this.scene.start('select');
    });
    this.input.keyboard.on('keydown-M', () => { if (this.game.audio) this.game.audio.toggleMute(); });

    // Screenshot staging: run the real rules forward, then freeze the frame.
    // Staging consumes the match's events (stepMatch filters them each step),
    // so a KO ending needs its splash set here, not from the event queue.
    if (this.shot) {
      stageShot(this.shot, this.match);
      this.frozen = true;
      this.drainEvents();
      // Freeze the real hit sparks mid-bloom (t=8 of 14): at t=0 a spark
      // is a 6px dot and reads as nothing in the still; the spark itself
      // is from the real staged hit, at its real position.
      for (const s of this.sparks) s.t = 8;
      if (this.shot === 'ko') {
        // The KO shot shows K.O.! large and centred — the loser is down on
        // the floor, the winner stands. WINNER belongs to the match-end
        // splash in live play (drainEvents), not to the KO still.
        this.announceText.setText('K.O.!');
        if (this.match.phase === 'matchEnd' && this.match.matchWinner >= 0) {
          const w = this.match.fighters[this.match.matchWinner];
          this.subText.setText(`${w.def.name} — ${w.def.title}\nR rematch · T select · Esc title`);
        }
        this.helpText.setVisible(false);
      }
    }
    this.nameText[0].setText(this.match.fighters[0].def.name);
    this.nameText[1].setText(this.match.fighters[1].def.name);
    this.archText[0].setText(this.match.fighters[0].def.archetype);
    this.archText[1].setText(this.match.fighters[1].def.archetype);
    window.__fight = { match: this.match, scene: this };
    window.__shotReady = false;
  }

  drainEvents() {
    const audio = this.game.audio;
    for (const e of this.match.events) {
      if (e.type === 'announce') {
        this.announceText.setText(e.text);
        this.subText.setText('');
        if (audio) audio.announce();
        this.time.delayedCall(900, () => { if (this.announceText.text === e.text) this.announceText.setText(''); });
      } else if (e.type === 'hit') {
        this.sparks.push({ x: e.x, y: e.y, t: 0, life: 14, big: e.big, color: 0xffd94a });
        this.excitement = Math.min(1, this.excitement + (e.big ? 0.5 : 0.25));
        if (audio) audio.hit(e.big);
        if (e.big) this.cameras.main.shake(90, 0.004);
      } else if (e.type === 'block') {
        this.sparks.push({ x: e.x, y: e.y, t: 0, life: 10, big: false, color: 0x7fd4ff });
        if (audio) audio.block();
      } else if (e.type === 'counter') {
        this.sparks.push({ x: e.x, y: e.y, t: 0, life: 18, big: true, color: 0x7fd4ff });
        this.excitement = 1;
        if (audio) audio.super();
      } else if (e.type === 'super') {
        this.flashRect.setAlpha(0.55);
        this.tweens.add({ targets: this.flashRect, alpha: 0, duration: 400 });
        this.announceText.setText(e.name.toUpperCase() + '!');
        this.time.delayedCall(900, () => { if (this.match.phase === 'fight') this.announceText.setText(''); });
        this.excitement = 1;
        this.cameras.main.shake(220, 0.008);
        if (audio) audio.super();
      } else if (e.type === 'lightning') {
        this.sparks.push({ x: e.x, y: 120, t: 0, life: 12, big: true, color: 0x9fe8ff, bolt: true });
        if (audio) audio.hit(true);
      } else if (e.type === 'telegraph') {
        this.sparks.push({ x: e.x, y: ARENA.groundY - 4, t: 0, life: 12, big: false, color: 0xff5a4a, mark: true });
      } else if (e.type === 'ko' || e.type === 'roundEnd') {
        if (e.type === 'ko') {
          this.announceText.setText('K.O.!');
          this.excitement = 1;
          this.cameras.main.shake(300, 0.01);
          if (audio) audio.ko();
        }
      } else if (e.type === 'matchEnd') {
        const w = this.match.fighters[e.winner];
        this.announceText.setText('WINNER');
        this.subText.setText(`${w.def.name} — ${w.def.title}\nR rematch · T select · Esc title`);
      } else if (e.type === 'jump') {
        if (audio) audio.jump();
      }
    }
    // Round-end text for timeout / draw, which arrives as roundEnd without a KO.
    const last = this.match.events[this.match.events.length - 1];
    if (last && last.type === 'roundEnd' && last.reason === 'time') {
      this.announceText.setText('TIME UP');
    } else if (last && last.type === 'roundEnd' && (last.reason === 'draw' || last.reason === 'double-ko')) {
      this.announceText.setText('DRAW');
    }
  }

  update(time, delta) {
    if (!this.match) return;
    const audio = this.game.audio;
    if (audio) audio.unlock();
    // Crowd always animates.
    this.crowdG.clear();
    drawCrowd(this.crowdG, this.excitement, time);
    if (this.excitement > 0) this.excitement = Math.max(0, this.excitement - 0.004);

    if (!this.paused && !this.frozen) {
      this.acc += Math.min(delta / 1000, 0.1);
      while (this.acc >= STEP) {
        this.acc -= STEP;
        const inputs = [
          this.tracker.read(P1_KEYS, this.match.fighters[0].facing),
          this.mode === 'cpu'
            ? cpuInput(this.match, 1)
            : this.tracker.read(P2_KEYS, this.match.fighters[1].facing),
        ];
        stepMatch(this.match, inputs);
        this.drainEvents();
        this.tracker.endFrame();
      }
    }

    // Sparks age — except on a frozen screenshot frame, where the real hit
    // spark from the staged hit must stay visible for the capture.
    if (!this.frozen) {
      for (const s of this.sparks) s.t += 1;
      this.sparks = this.sparks.filter((s) => s.t < s.life);
    }

    // Draw fighters (scaled up slightly so they read at a glance).
    this.match.fighters.forEach((f, i) => {
      const v = this.fighterViews[i];
      v.c.setPosition(f.x, f.y);
      v.c.setScale(f.facing * 1.12, 1.12);
      v.g.clear();
      drawFighter(v.g, f, time);
    });

    // Draw projectiles, stars, strikes, traps, sparks.
    const fx = this.fxG;
    fx.clear();
    for (const p of this.match.projectiles) drawProjectileFx(fx, p, time);
    for (const s of this.match.stars) drawStarFx(fx, s.x, s.y, 10, 0xffd94a);
    for (const s of this.match.strikes) {
      if (s.delay > 0 && s.delay <= 14) {
        fx.fillStyle(0xff5a4a, 0.5 + 0.4 * Math.sin(time * 0.4));
        fx.fillTriangle(s.x - 16, ARENA.groundY, s.x + 16, ARENA.groundY, s.x, ARENA.groundY - 44);
      } else if (s.delay <= 0) {
        fx.lineStyle(5, 0xfff6a8, 1);
        fx.lineBetween(s.x - 8, 0, s.x + 4, ARENA.groundY);
        fx.lineStyle(2, 0xffffff, 1);
        fx.lineBetween(s.x + 8, 0, s.x - 4, ARENA.groundY);
      }
    }
    for (const t of this.match.traps) {
      fx.fillStyle(0xf2b234, 0.9);
      fx.fillTriangle(t.x - 14, ARENA.groundY, t.x + 14, ARENA.groundY, t.x, ARENA.groundY - 18);
    }
    for (const s of this.sparks) {
      const a = 1 - s.t / s.life;
      if (s.bolt) {
        fx.lineStyle(4, s.color, a);
        fx.lineBetween(s.x - 10, 0, s.x + 6, ARENA.groundY);
        fx.lineStyle(2, 0xffffff, a);
        fx.lineBetween(s.x + 10, 0, s.x - 6, ARENA.groundY);
      } else if (s.mark) {
        fx.fillStyle(s.color, a);
        fx.fillTriangle(s.x - 14, ARENA.groundY, s.x + 14, ARENA.groundY, s.x, ARENA.groundY - 40);
      } else {
        const r = 6 + s.t * (s.big ? 2.4 : 1.4);
        fx.lineStyle(3, s.color, a);
        for (let k = 0; k < 6; k += 1) {
          const ang = (k / 6) * Math.PI * 2 + s.t * 0.2;
          fx.lineBetween(s.x, s.y, s.x + Math.cos(ang) * r, s.y + Math.sin(ang) * r);
        }
        fx.fillStyle(0xffffff, a);
        fx.fillCircle(s.x, s.y, 4);
      }
    }
    this.drawHud(time);
    if (this.shot && !this.shotReadySent) {
      this.shotReadySent = true;
      window.__shotReady = true;
    }
  }

  drawHud(time) {
    const g = this.hudG;
    g.clear();
    const [f1, f2] = this.match.fighters;
    // Portraits.
    this.portraitG[0].clear();
    drawPortrait(this.portraitG[0], f1.def, 48);
    this.portraitG[0].setPosition(10, 10);
    this.portraitG[1].clear();
    drawPortrait(this.portraitG[1], f2.def, 48);
    this.portraitG[1].setPosition(902, 10);
    // Health bars (P1 left, P2 mirrored).
    const bar = (x, y, w, frac, flip) => {
      g.fillStyle(0x1c1430, 1);
      g.fillRect(x, y, w, 20);
      g.fillStyle(0x3a0a0a, 1);
      g.fillRect(x + 2, y + 2, w - 4, 16);
      const fw = (w - 4) * Math.max(0, frac);
      const col = frac < 0.3 ? 0xe53a2a : 0xf2c94c;
      g.fillStyle(col, 1);
      if (flip) g.fillRect(x + 2 + (w - 4 - fw), y + 2, fw, 16);
      else g.fillRect(x + 2, y + 2, fw, 16);
      g.fillStyle(0xffffff, 0.35);
      g.fillRect(x + 2, y + 2, w - 4, 5);
    };
    bar(66, 14, 360, f1.hp / f1.maxHp, false);
    bar(534, 14, 360, f2.hp / f2.maxHp, true);
    // Round-win pips under each bar.
    for (let k = 0; k < 2; k += 1) {
      g.fillStyle(k < this.match.wins[0] ? 0xffd94a : 0x555a6a, 1);
      g.fillCircle(76 + k * 18, 46, 6);
      g.fillStyle(k < this.match.wins[1] ? 0xffd94a : 0x555a6a, 1);
      g.fillCircle(884 - k * 18, 46, 6);
    }
    // Timer — blank once the match is over (a KO still must not show a
    // live countdown, and neither must a stale MAX meter or the help line).
    const secs = Math.max(0, Math.ceil(this.match.timer / 60));
    this.timerText.setText(this.match.phase === 'matchEnd' ? '' : String(secs));
    this.timerText.setColor(secs <= 10 && this.match.phase === 'fight' ? '#ff5a4a' : '#ffffff');
    // Super meters — hidden once the match is over.
    const meter = (x, frac, flip, full) => {
      g.fillStyle(0x1c1430, 1);
      g.fillRect(x, 500, 300, 12);
      g.fillStyle(full ? 0xffd94a : 0x2b5aa6, 1);
      const fw = 300 * Math.max(0, frac);
      if (flip) g.fillRect(x + (300 - fw), 500, fw, 12);
      else g.fillRect(x, 500, fw, 12);
    };
    const matchOver = this.match.phase === 'matchEnd';
    if (!matchOver) {
      meter(66, f1.meter / METER_MAX, false, f1.meter >= METER_MAX);
      meter(594, f2.meter / METER_MAX, true, f2.meter >= METER_MAX);
    }
    this.maxText[0].setText(!matchOver && f1.meter >= METER_MAX ? (Math.sin(time * 0.02) > 0 ? 'MAX — SUPER READY' : '') : '');
    this.maxText[1].setText(!matchOver && f2.meter >= METER_MAX ? (Math.sin(time * 0.02) > 0 ? 'MAX — SUPER READY' : '') : '');
    if (matchOver && this.helpText) this.helpText.setVisible(false);
    // Round label under the timer.
    this.roundText.setText(matchOver ? '' : `ROUND ${this.match.round}`);
  }
}
