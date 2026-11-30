// FIGHTING GODS — character select. P1 moves with A/D/W/S and confirms with
// F; P2 moves with the arrows and confirms with K. Clicking a portrait picks
// for the next unconfirmed player. The grid shows ONLY the 12 playable gods
// (6x2, locked by design — the 15 locked water-deity slots are hidden so the
// game reads as complete at a glance). Below the grid: the stage picker
// (3 maps + RANDOM) and the mode buttons (2 PLAYERS / 1P VS CPU).
import { drawPortrait } from '../art.js';
import { FIGHTERS } from '../fighters.js';
import { MAPS } from '../stage.js';

const COLS = 6;

// Stage picker: 3 maps + RANDOM (default). Keys 3/4/5 pick a map, 0 random;
// clicking an option works too. The pick rides to the fight scene as mapId.
const MAP_OPTS = [
  { id: 'random', key: '0', label: 'RANDOM' },
  ...MAPS.map((m, i) => ({ id: m.id, key: String(i + 3), label: m.name })),
];

export class SelectScene extends Phaser.Scene {
  constructor() { super('select'); }

  init(data) {
    // Title can start select straight into VS CPU mode (key C / click).
    this.startMode = (data && data.mode === 'cpu') ? 'cpu' : '2p';
  }

  create() {
    this.add.rectangle(0, 0, 960, 540, 0x14101f).setOrigin(0);
    this.p1 = 0;
    this.p2 = 1;
    this.p1Locked = false;
    this.p2Locked = false;
    this.starting = false; // maybeStart's 250ms delayedCall must fire once
    this.mode = this.startMode || '2p';
    this.mapId = 'random';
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

    // Pick info: one compact line per player, with the explicit super chord
    // (incl. the alt keys) so nobody has to guess how a super is done.
    this.infoText = this.add.text(480, 248, '', {
      fontFamily: 'system-ui, sans-serif', fontSize: '13px', color: '#ffffff', align: 'center',
    }).setOrigin(0.5, 0);

    // Transient warning line (§4-B): same-pick rejection etc. Set by
    // showWarn(), auto-clears after ~1.8s.
    this.warnText = this.add.text(480, 282, '', {
      fontFamily: 'system-ui, sans-serif', fontSize: '14px', fontStyle: '700', color: '#ff7a5a', align: 'center',
    }).setOrigin(0.5, 0);
    this.warnSeq = 0;

    // Stage picker row: 3 maps + RANDOM, keys 0/3/4/5 or click.
    this.mapTexts = [];
    const mapParts = MAP_OPTS.map((o) => {
      const t = this.add.text(0, 312, `[ ${o.key} · ${o.label} ]`, {
        fontFamily: 'system-ui, sans-serif', fontSize: '14px', fontStyle: '700', color: '#b8bdd0',
      }).setOrigin(0, 0.5).setInteractive();
      t.on('pointerdown', () => this.setMap(o.id));
      return t;
    });
    const gap = 20;
    const labelW = 56;
    const totalW = labelW + mapParts.reduce((s, t) => s + t.width + gap, -gap);
    let mx = 480 - totalW / 2;
    this.add.text(mx, 312, 'STAGE:', {
      fontFamily: 'system-ui, sans-serif', fontSize: '14px', fontStyle: '900', color: '#ffd94a',
    }).setOrigin(0, 0.5);
    mx += labelW;
    for (const t of mapParts) { t.setX(mx); mx += t.width + gap; this.mapTexts.push(t); }

    // Mode buttons, big and clear: 2 PLAYERS or 1P VS CPU.
    this.b2p = this.add.text(330, 366, '[ 1 · 2 PLAYERS ]', {
      fontFamily: 'system-ui, sans-serif', fontSize: '20px', fontStyle: '900', color: '#ffd94a',
    }).setOrigin(0.5).setInteractive();
    this.bcpu = this.add.text(630, 366, '[ 2 · 1P VS CPU ]', {
      fontFamily: 'system-ui, sans-serif', fontSize: '20px', fontStyle: '900', color: '#ffd94a',
    }).setOrigin(0.5).setInteractive();
    this.b2p.on('pointerdown', () => { this.mode = '2p'; this.refresh(); });
    this.bcpu.on('pointerdown', () => { this.mode = 'cpu'; this.refresh(); });
    this.modeText = this.add.text(480, 402, '', {
      fontFamily: 'system-ui, sans-serif', fontSize: '14px', fontStyle: '700', color: '#7fd4ff',
    }).setOrigin(0.5);
    this.input.keyboard.on('keydown-ONE', () => { this.mode = '2p'; this.refresh(); });
    this.input.keyboard.on('keydown-TWO', () => { this.mode = 'cpu'; this.refresh(); });
    this.input.keyboard.on('keydown-ZERO', () => this.setMap('random'));
    this.input.keyboard.on('keydown-THREE', () => this.setMap('sky-palace'));
    this.input.keyboard.on('keydown-FOUR', () => this.setMap('volcano'));
    this.input.keyboard.on('keydown-FIVE', () => this.setMap('storm-ocean'));

    // Bottom line: controls + stage keys + start state.
    this.add.text(480, 484, 'P1: A/D choose · F lock in      P2: ←/→ choose · K lock in      3/4/5 stage · 0 random      Click a portrait to pick', {
      fontFamily: 'system-ui, sans-serif', fontSize: '12px', color: '#b8bdd0',
    }).setOrigin(0.5);
    this.add.text(480, 506, 'SUPER: P1 H+G or Space · P2 ;+L or Shift/Enter — at MAX meter · R rematch after KO', {
      fontFamily: 'system-ui, sans-serif', fontSize: '12px', fontStyle: '700', color: '#ffd94a',
    }).setOrigin(0.5);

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

  setMap(id) {
    this.mapId = id;
    this.refresh();
  }

  showWarn(msg) {
    const seq = ++this.warnSeq;
    this.warnText.setText(msg);
    this.time.delayedCall(1800, () => { if (this.warnSeq === seq) this.warnText.setText(''); });
  }

  maybeStart() {
    if (this.starting) return;
    if (this.mode === 'cpu' && this.p1Locked) {
      // §4-A: solo mode needs P1 locked only. The CPU rival is the
      // player's own pick if one was locked with ←/→ + K first, else a
      // random god (never P1's).
      let p2 = this.p2;
      if (!this.p2Locked || this.p2 === this.p1) {
        const pool = FIGHTERS.map((_, i) => i).filter((i) => i !== this.p1);
        p2 = pool[Math.floor(Math.random() * pool.length)];
      }
      this.starting = true;
      this.time.delayedCall(250, () => {
        this.scene.start('fight', {
          p1Id: FIGHTERS[this.p1].id, p2Id: FIGHTERS[p2].id, mode: 'cpu', mapId: this.mapId,
        });
      });
      return;
    }
    if (this.p1Locked && this.p2Locked && this.p1 !== this.p2) {
      this.starting = true;
      this.time.delayedCall(250, () => {
        this.scene.start('fight', {
          p1Id: FIGHTERS[this.p1].id, p2Id: FIGHTERS[this.p2].id, mode: this.mode, mapId: this.mapId,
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
    // §4-B: same pick is rejected WITH a message, not silently — the
    // player must know why the lock did not stick.
    if (this.p1Locked && this.p2Locked && this.p1 === this.p2) {
      this.p2Locked = false;
      this.showWarn(`P1 sudah pakai ${f1.name} — pilih yang lain`);
    }
    const line = (tag, locked, f, chord) =>
      `${tag} ${locked ? '✓' : '›'} ${f.name} — ${f.archetype} · ${f.specials.map((s) => s.name).join(' · ')} · SUPER: ${f.super.name} (${chord} at MAX)`;
    this.infoText.setText(`${line('P1', this.p1Locked, f1, 'H+G / Space')}\n${line(this.mode === 'cpu' ? 'CPU' : 'P2', this.p2Locked, f2, ';+L / Shift / Enter')}`);
    const ready = this.p1Locked && this.p2Locked && this.p1 !== this.p2;
    if (this.mode === 'cpu') {
      // §4-A: solo mode says so outright — P1 alone starts the fight.
      this.modeText.setText(this.p1Locked
        ? 'MODE: 1P VS CPU   ·   FIGHT!'
        : 'MODE: 1P VS CPU   ·   Lock in your god with F — CPU rival is random, or pick one first with ←/→ + K');
    } else {
      this.modeText.setText(
        `MODE: 2 PLAYERS${ready ? '   ·   FIGHT!' : '   ·   Lock in both gods to fight'}`,
      );
    }
    // Mode buttons: picked mode gold, the other grey.
    if (this.b2p && this.bcpu) {
      this.b2p.setColor(this.mode === '2p' ? '#ffd94a' : '#b8bdd0');
      this.bcpu.setColor(this.mode === 'cpu' ? '#ffd94a' : '#b8bdd0');
    }
    // Stage picker highlight: picked map gold, the rest grey.
    if (this.mapTexts) {
      this.mapTexts.forEach((t, i) => {
        t.setColor(MAP_OPTS[i].id === this.mapId ? '#ffd94a' : '#b8bdd0');
      });
    }
  }
}
