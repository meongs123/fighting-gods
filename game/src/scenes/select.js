// FIGHTING GODS — character select. P1 moves with A/D/W/S and confirms with
// F; P2 moves with the arrows and confirms with K. Clicking a portrait picks
// for the next unconfirmed player. The grid is built from FIGHTERS (12
// playable); below it, LOCKED_FIGHTERS (15 water deities) show as grey
// COMING SOON slots — visible, named, unselectable, never hidden.
import { drawPortrait, drawLockedPortrait } from '../art.js';
import { FIGHTERS, LOCKED_FIGHTERS } from '../fighters.js';

const COLS = 6;
const LOCK_COLS = 5;

export class SelectScene extends Phaser.Scene {
  constructor() { super('select'); }

  create() {
    this.add.rectangle(0, 0, 960, 540, 0x14101f).setOrigin(0);
    this.p1 = 0;
    this.p2 = 1;
    this.p1Locked = false;
    this.p2Locked = false;
    this.mode = '2p';
    this.cells = [];

    this.add.text(480, 22, 'CHOOSE YOUR GOD', {
      fontFamily: 'system-ui, sans-serif', fontSize: '30px', fontStyle: '900', color: '#ffd94a',
    }).setOrigin(0.5).setStroke('#1c1430', 8);

    // Playable grid: 12 fighters, 6 columns x 2 rows.
    const cellW = 150;
    const cellH = 96;
    const x0 = 480 - (COLS * cellW) / 2;
    const y0 = 46;
    FIGHTERS.forEach((f, i) => {
      const col = i % COLS;
      const row = Math.floor(i / COLS);
      const x = x0 + col * cellW;
      const y = y0 + row * cellH;
      const zone = this.add.zone(x + cellW / 2, y + cellH / 2, cellW - 8, cellH - 8).setInteractive();
      const pg = this.add.graphics();
      drawPortrait(pg, f, 44);
      pg.setPosition(x + (cellW - 44) / 2, y + 4);
      const label = this.add.text(x + cellW / 2, y + 54, f.name, {
        fontFamily: 'system-ui, sans-serif', fontSize: '12px', fontStyle: '700', color: '#ffffff',
      }).setOrigin(0.5, 0);
      const sub = this.add.text(x + cellW / 2, y + 70, f.archetype, {
        fontFamily: 'system-ui, sans-serif', fontSize: '10px', color: '#b8bdd0',
        align: 'center', wordWrap: { width: cellW - 10 },
      }).setOrigin(0.5, 0);
      const frame = this.add.graphics();
      zone.on('pointerdown', () => this.clickPick(i));
      this.cells.push({ f, i, x, y, cellW, cellH, frame, label });
    });

    // Pick info: one compact line per player.
    this.infoText = this.add.text(480, 248, '', {
      fontFamily: 'system-ui, sans-serif', fontSize: '13px', color: '#ffffff', align: 'center',
    }).setOrigin(0.5, 0);

    // Locked water faction: 15 grey slots, 5 columns x 3 rows.
    this.add.text(30, 286, 'WATER FACTION — COMING SOON', {
      fontFamily: 'system-ui, sans-serif', fontSize: '14px', fontStyle: '700', color: '#7fb8d8',
    }).setOrigin(0, 0.5);
    this.lockedNote = this.add.text(930, 286, '', {
      fontFamily: 'system-ui, sans-serif', fontSize: '12px', color: '#b8bdd0',
    }).setOrigin(1, 0.5);
    const lockW = 176;
    const lockH = 56;
    const lx0 = 480 - (LOCK_COLS * lockW) / 2;
    const ly0 = 300;
    // One muted water tint per locked slot + the fighter's initial, so the
    // 15 grey busts are distinguishable at a glance.
    const LOCK_TINTS = [0x1f3a5e, 0x0e4d6b, 0x2a2356, 0x1f7a6d, 0x3a2a5e, 0x14405e, 0x2b4a6b, 0x1e3a4a, 0x3a2a4a, 0x0e3a4a, 0x2e4a5e, 0x1a2a3a, 0x2a3a5e, 0x1f4a5e, 0x2a2a4e];
    LOCKED_FIGHTERS.forEach((f, i) => {
      const col = i % LOCK_COLS;
      const row = Math.floor(i / LOCK_COLS);
      const x = lx0 + col * lockW;
      const y = ly0 + row * lockH;
      const pg = this.add.graphics();
      drawLockedPortrait(pg, 40, LOCK_TINTS[i % LOCK_TINTS.length]);
      pg.setPosition(x + 10, y + 8);
      this.add.text(x + 30, y + 23, f.name[0], {
        fontFamily: 'system-ui, sans-serif', fontSize: '15px', fontStyle: '900', color: '#ffffff',
      }).setOrigin(0.5);
      const label = this.add.text(x + 58, y + 18, f.name, {
        fontFamily: 'system-ui, sans-serif', fontSize: '11px', fontStyle: '700', color: '#8b93a3',
      }).setOrigin(0, 0.5);
      const sub = this.add.text(x + 58, y + 36, `${f.archetype} · LOCKED`, {
        fontFamily: 'system-ui, sans-serif', fontSize: '9px', color: '#666c7d',
        wordWrap: { width: lockW - 68 },
      }).setOrigin(0, 0.5);
      const zone = this.add.zone(x + lockW / 2, y + lockH / 2, lockW - 8, lockH - 8).setInteractive();
      zone.on('pointerdown', () => {
        this.lockedNote.setText(`${f.name} — COMING SOON, WATER FACTION`);
      });
      void label; void sub;
    });

    // Bottom line: controls + mode + start state.
    this.add.text(480, 484, 'P1: A/D choose · F lock in      P2: ←/→ choose · K lock in      Click a portrait to pick', {
      fontFamily: 'system-ui, sans-serif', fontSize: '12px', color: '#b8bdd0',
    }).setOrigin(0.5);
    this.modeText = this.add.text(480, 500, '', {
      fontFamily: 'system-ui, sans-serif', fontSize: '14px', fontStyle: '700', color: '#7fd4ff',
    }).setOrigin(0.5);
    const b2p = this.add.text(330, 522, '[ 1 · 2 PLAYERS ]', {
      fontFamily: 'system-ui, sans-serif', fontSize: '13px', color: '#ffd94a',
    }).setOrigin(0.5).setInteractive();
    const bcpu = this.add.text(630, 522, '[ 2 · VS CPU ]', {
      fontFamily: 'system-ui, sans-serif', fontSize: '13px', color: '#ffd94a',
    }).setOrigin(0.5).setInteractive();
    b2p.on('pointerdown', () => { this.mode = '2p'; this.refresh(); });
    bcpu.on('pointerdown', () => { this.mode = 'cpu'; this.refresh(); });
    this.input.keyboard.on('keydown-ONE', () => { this.mode = '2p'; this.refresh(); });
    this.input.keyboard.on('keydown-TWO', () => { this.mode = 'cpu'; this.refresh(); });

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
    if (this.p1Locked && this.p2Locked && this.p1 === this.p2) this.p2Locked = false;
    const line = (tag, locked, f) =>
      `${tag} ${locked ? '✓' : '›'} ${f.name} — ${f.archetype} · ${f.specials.map((s) => s.name).join(' · ')} · SUPER: ${f.super.name}`;
    this.infoText.setText(`${line('P1', this.p1Locked, f1)}\n${line('P2', this.p2Locked, f2)}`);
    const ready = this.p1Locked && this.p2Locked && this.p1 !== this.p2;
    this.modeText.setText(
      `${this.mode === '2p' ? 'MODE: 2 PLAYERS' : 'MODE: VS CPU — PRACTICE'}${ready ? '   ·   FIGHT!' : '   ·   Lock in both gods to fight'}`,
    );
  }
}
