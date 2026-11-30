// FIGHTING GODS — character select. P1 moves with A/D/W/S and confirms with
// F; P2 moves with the arrows and confirms with K. Clicking a portrait picks
// for the next unconfirmed player. The grid is built from FIGHTERS, so the
// roster can grow without touching this scene.
import { drawPortrait } from '../art.js';
import { FIGHTERS, fighterById } from '../fighters.js';

const COLS = 5;

export class SelectScene extends Phaser.Scene {
  constructor() { super('select'); }

  create() {
    this.p1 = 0;
    this.p2 = 1;
    this.p1Locked = false;
    this.p2Locked = false;
    this.mode = '2p';
    this.cells = [];

    this.add.text(480, 26, 'CHOOSE YOUR GOD', {
      fontFamily: 'system-ui, sans-serif', fontSize: '34px', fontStyle: '900', color: '#ffd94a',
    }).setOrigin(0.5).setStroke('#1c1430', 8);

    const rows = Math.ceil(FIGHTERS.length / COLS);
    const cellW = 150;
    const cellH = Math.min(118, Math.floor((540 - 210) / rows));
    const gridW = COLS * cellW;
    const x0 = 480 - gridW / 2;
    const y0 = 62;

    FIGHTERS.forEach((f, i) => {
      const col = i % COLS;
      const row = Math.floor(i / COLS);
      const x = x0 + col * cellW;
      const y = y0 + row * cellH;
      const zone = this.add.zone(x + cellW / 2, y + cellH / 2, cellW - 8, cellH - 8).setInteractive();
      const pg = this.add.graphics();
      const pw = Math.min(56, cellH - 46);
      drawPortrait(pg, f, pw);
      pg.setPosition(x + (cellW - pw) / 2, y + 6);
      const label = this.add.text(x + cellW / 2, y + cellH - 24, f.name, {
        fontFamily: 'system-ui, sans-serif', fontSize: '12px', color: '#ffffff',
      }).setOrigin(0.5);
      const frame = this.add.graphics();
      zone.on('pointerdown', () => this.clickPick(i));
      this.cells.push({ f, i, x, y, cellW, cellH, frame, label });
    });

    this.infoText = this.add.text(480, y0 + rows * cellH + 8, '', {
      fontFamily: 'system-ui, sans-serif', fontSize: '15px', color: '#ffffff', align: 'center',
    }).setOrigin(0.5);

    const modeY = y0 + rows * cellH + 52;
    this.modeText = this.add.text(480, modeY, '', {
      fontFamily: 'system-ui, sans-serif', fontSize: '17px', fontStyle: '700', color: '#7fd4ff',
    }).setOrigin(0.5);
    const b2p = this.add.text(360, modeY + 30, '[ 1 · 2 PLAYERS ]', {
      fontFamily: 'system-ui, sans-serif', fontSize: '16px', color: '#ffd94a',
    }).setOrigin(0.5).setInteractive();
    const bcpu = this.add.text(600, modeY + 30, '[ 2 · VS CPU ]', {
      fontFamily: 'system-ui, sans-serif', fontSize: '16px', color: '#ffd94a',
    }).setOrigin(0.5).setInteractive();
    b2p.on('pointerdown', () => { this.mode = '2p'; });
    bcpu.on('pointerdown', () => { this.mode = 'cpu'; });
    this.input.keyboard.on('keydown-ONE', () => { this.mode = '2p'; });
    this.input.keyboard.on('keydown-TWO', () => { this.mode = 'cpu'; });

    this.startText = this.add.text(480, modeY + 62, '', {
      fontFamily: 'system-ui, sans-serif', fontSize: '18px', fontStyle: '700', color: '#7dff8a',
    }).setOrigin(0.5);
    this.add.text(480, 528, 'P1: A/D choose · F lock in      P2: ←/→ choose · K lock in      Click also works', {
      fontFamily: 'system-ui, sans-serif', fontSize: '13px', color: '#b8bdd0',
    }).setOrigin(0.5);

    this.keys = this.input.keyboard.addKeys('A,D,W,S,F,LEFT,RIGHT,UP,DOWN,K');
    this.input.keyboard.on('keydown', (e) => this.onKey(e));
    this.refresh();
  }

  onKey(e) {
    const move = (idx, delta) => (idx + delta + FIGHTERS.length) % FIGHTERS.length;
    if (e.code === 'KeyA' && !this.p1Locked) { this.p1 = move(this.p1, -1); this.refresh(); }
    if (e.code === 'KeyD' && !this.p1Locked) { this.p1 = move(this.p1, 1); this.refresh(); }
    if (e.code === 'KeyW' && !this.p1Locked) { this.p1 = move(this.p1, -COLS); this.refresh(); }
    if (e.code === 'KeyS' && !this.p1Locked) { this.p1 = move(this.p1, COLS); this.refresh(); }
    if (e.code === 'KeyF' && !this.p1Locked) { this.p1Locked = true; this.maybeStart(); this.refresh(); }
    if (e.code === 'ArrowLeft' && !this.p2Locked) { this.p2 = move(this.p2, -1); this.refresh(); }
    if (e.code === 'ArrowRight' && !this.p2Locked) { this.p2 = move(this.p2, 1); this.refresh(); }
    if (e.code === 'ArrowUp' && !this.p2Locked) { this.p2 = move(this.p2, -COLS); this.refresh(); }
    if (e.code === 'ArrowDown' && !this.p2Locked) { this.p2 = move(this.p2, COLS); this.refresh(); }
    if (e.code === 'KeyK' && !this.p2Locked) { this.p2Locked = true; this.maybeStart(); this.refresh(); }
    if (e.code === 'Escape') this.scene.start('title');
  }

  clickPick(i) {
    if (!this.p1Locked) { this.p1 = i; this.p1Locked = true; }
    else if (!this.p2Locked) { this.p2 = i; this.p2Locked = true; }
    this.maybeStart();
    this.refresh();
  }

  maybeStart() {
    if (this.p1Locked && this.p2Locked && this.p1 !== this.p2) {
      this.time.delayedCall(250, () => {
        this.scene.start('fight', {
          p1Id: FIGHTERS[this.p1].id, p2Id: FIGHTERS[this.p2].id, mode: this.mode,
        });
      });
    }
  }

  refresh() {
    const f1 = FIGHTERS[this.p1];
    const f2 = FIGHTERS[this.p2];
    for (const c of this.cells) {
      c.frame.clear();
      const isP1 = c.i === this.p1;
      const isP2 = c.i === this.p2;
      if (isP1 || isP2) {
        c.frame.lineStyle(4, isP1 ? 0xffd94a : 0x7fd4ff, 1);
        c.frame.strokeRect(c.x + 4, c.y + 4, c.cellW - 8, c.cellH - 8);
        if (this.p1Locked && isP1) { c.frame.fillStyle(0xffd94a, 0.25); c.frame.fillRect(c.x + 4, c.y + 4, c.cellW - 8, c.cellH - 8); }
        if (this.p2Locked && isP2) { c.frame.fillStyle(0x7fd4ff, 0.25); c.frame.fillRect(c.x + 4, c.y + 4, c.cellW - 8, c.cellH - 8); }
      }
      c.label.setColor(isP1 || isP2 ? '#ffd94a' : '#ffffff');
    }
    const specials = (f) => f.specials.map((s) => s.name).join(' · ');
    this.infoText.setText(
      `P1 ${this.p1Locked ? '✓' : '›'} ${f1.name} — ${f1.archetype}\n${specials(f1)} · SUPER: ${f1.super.name}\n` +
      `P2 ${this.p2Locked ? '✓' : '›'} ${f2.name} — ${f2.archetype}\n${specials(f2)} · SUPER: ${f2.super.name}`,
    );
    this.modeText.setText(this.mode === '2p' ? 'MODE: 2 PLAYERS (press 2 for VS CPU)' : 'MODE: VS CPU — PRACTICE (press 1 for 2 PLAYERS)');
    this.startText.setText(
      this.p1Locked && this.p2Locked
        ? (this.p1 === this.p2 ? 'PICK DIFFERENT GODS!' : 'FIGHT!')
        : 'Lock in both gods to fight',
    );
    if (this.p1Locked && this.p2Locked && this.p1 === this.p2) {
      this.p2Locked = false;
    }
  }
}
