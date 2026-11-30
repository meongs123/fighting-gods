// FIGHTING GODS — character select, KOF-style arcade layout (redesign).
// P1 moves with A/D/W/S and confirms with F; P2 moves with the arrows and
// confirms with K. Clicking a portrait picks for the next unconfirmed
// player. R (or the [ ? ] button) randomises the next unconfirmed player's
// cursor. The grid shows ONLY the 12 playable gods (6x2, locked by design
// — the 15 locked water-deity slots are hidden so the game reads as
// complete at a glance). Layout: dual large busts left (P1, gold/red) vs
// right (P2, blue/cyan) with name plates, compact 6x2 roster centre-bottom,
// mode buttons top, stage picker + mode line + controls at the bottom.
// Below the busts: each side's name plate (name / archetype / specials /
// super) carries the old info lines, so nothing was lost in the redesign.
import { drawPortrait } from '../art.js';
import { FIGHTERS } from '../fighters.js';
import { MAPS } from '../stage.js';

const COLS = 6;
const BUST = 150; // large bust portrait size (drawPortrait, scaled by container)
const BUST_Y = 62;

// Stage picker: 3 maps + RANDOM (default). Keys 3/4/5 pick a map, 0 random;
// clicking an option works too. The pick rides to the fight scene as mapId.
const MAP_OPTS = [
  { id: 'random', key: '0', label: 'RANDOM' },
  ...MAPS.map((m, i) => ({ id: m.id, key: String(i + 3), label: m.name })),
];

// Chamfered (corner-cut) rectangle outline — the arcade bevelled frame.
function chamferStroke(g, x, y, w, h, cut) {
  g.beginPath();
  g.moveTo(x + cut, y);
  g.lineTo(x + w - cut, y);
  g.lineTo(x + w, y + cut);
  g.lineTo(x + w, y + h - cut);
  g.lineTo(x + w - cut, y + h);
  g.lineTo(x + cut, y + h);
  g.lineTo(x, y + h - cut);
  g.lineTo(x, y + cut);
  g.closePath();
  g.strokePath();
}

function chamferFill(g, x, y, w, h, cut) {
  g.beginPath();
  g.moveTo(x + cut, y);
  g.lineTo(x + w - cut, y);
  g.lineTo(x + w, y + cut);
  g.lineTo(x + w, y + h - cut);
  g.lineTo(x + w - cut, y + h);
  g.lineTo(x + cut, y + h);
  g.lineTo(x, y + h - cut);
  g.lineTo(x, y + cut);
  g.closePath();
  g.fillPath();
}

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
    this.bustBaseY = BUST_Y;

    // Dark arena backdrop: radial spotlight pools behind each bust so the
    // big portraits pop, plus a faint centre glow behind the VS mark.
    const bg = this.add.graphics();
    const spot = (cx, color) => {
      for (let k = 5; k >= 1; k -= 1) {
        bg.fillStyle(color, 0.05);
        bg.fillEllipse(cx, 150, 300 * k / 5 + 60, 260 * k / 5 + 40);
      }
    };
    spot(130, 0xffd94a);
    spot(830, 0x7fd4ff);
    bg.fillStyle(0xffffff, 0.03);
    bg.fillEllipse(480, 150, 260, 200);
    // Floor line under the busts.
    bg.lineStyle(2, 0x3a2f5e, 1);
    bg.lineBetween(20, 224, 940, 224);

    this.add.text(480, 18, 'CHOOSE YOUR GOD', {
      fontFamily: 'system-ui, sans-serif', fontSize: '28px', fontStyle: '900', color: '#ffd94a',
    }).setOrigin(0.5).setStroke('#1c1430', 8);

    // ---- Mode buttons, top row (A3): the active mode gets a solid gold
    // plate + dark text, the idle one a dark plate + grey text — the
    // highlight always matches the MODE line below the grid.
    this.modeG = this.add.graphics();
    this.b2p = this.add.text(330, 48, '[ 1 · 2 PLAYERS ]', {
      fontFamily: 'system-ui, sans-serif', fontSize: '16px', fontStyle: '900', color: '#ffd94a',
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });
    this.bcpu = this.add.text(630, 48, '[ 2 · 1P VS CPU ]', {
      fontFamily: 'system-ui, sans-serif', fontSize: '16px', fontStyle: '900', color: '#ffd94a',
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });
    this.b2p.on('pointerdown', () => { this.mode = '2p'; this.refresh(); });
    this.bcpu.on('pointerdown', () => { this.mode = 'cpu'; this.refresh(); });

    // ---- Dual large busts: P1 left facing right, P2 right facing left
    // (mirrored via scaleX -1). Glow + team colour frame redrawn in
    // refresh(); idle bob runs in update().
    this.bustGlow = [this.add.graphics(), this.add.graphics()];
    this.bustG = [this.add.graphics(), this.add.graphics()];
    this.bustG[0].setPosition(55, BUST_Y);
    this.bustG[1].setPosition(755 + BUST, BUST_Y);
    this.bustG[1].setScale(-1, 1); // P2 faces left
    this.bustTag = [
      this.add.text(55, 60, 'P1', { fontFamily: 'system-ui, sans-serif', fontSize: '16px', fontStyle: '900', color: '#ffd94a' }).setStroke('#1c1430', 5),
      this.add.text(905, 60, 'P2', { fontFamily: 'system-ui, sans-serif', fontSize: '16px', fontStyle: '900', color: '#7fd4ff' }).setOrigin(1, 0).setStroke('#1c1430', 5),
    ];
    // VS mark between the busts.
    this.add.text(480, 140, 'VS', {
      fontFamily: 'system-ui, sans-serif', fontSize: '44px', fontStyle: '900', color: '#ffd94a',
    }).setOrigin(0.5).setStroke('#7a1020', 8).setAlpha(0.9);

    // ---- Name plates under each bust: slanted-look name banner (gold /
    // cyan, dark stroke), archetype, specials + super, lock state.
    const plate = (cx, align) => {
      const name = this.add.text(cx, 218, '', {
        fontFamily: 'system-ui, sans-serif', fontSize: '24px', fontStyle: '900', color: '#ffffff',
      }).setOrigin(0.5, 0).setStroke('#1c1430', 6);
      const arch = this.add.text(cx, 246, '', {
        fontFamily: 'system-ui, sans-serif', fontSize: '12px', fontStyle: '700', color: '#b8bdd0', align: 'center',
      }).setOrigin(0.5, 0);
      const moves = this.add.text(cx, 260, '', {
        fontFamily: 'system-ui, sans-serif', fontSize: '11px', color: '#ffffff', align: 'center',
        wordWrap: { width: 260 },
      }).setOrigin(0.5, 0);
      const sup = this.add.text(cx, 284, '', {
        fontFamily: 'system-ui, sans-serif', fontSize: '11px', fontStyle: '700', color: '#ffd94a', align: 'center',
        wordWrap: { width: 260 },
      }).setOrigin(0.5, 0);
      return { name, arch, moves, sup };
    };
    this.plates = [plate(130), plate(830)];

    // ---- Compact roster grid, centre-bottom: 12 portraits, 6x2, tight
    // chamfered frames, small names. P1/P2 corner brackets drawn in refresh.
    const cellW = 60;
    const cellH = 58;
    const x0 = 480 - (COLS * cellW) / 2;
    const y0 = 300;
    FIGHTERS.forEach((f, i) => {
      const col = i % COLS;
      const row = Math.floor(i / COLS);
      const x = x0 + col * cellW;
      const y = y0 + row * cellH;
      const zone = this.add.zone(x + cellW / 2, y + cellH / 2, cellW - 4, cellH - 4).setInteractive({ useHandCursor: true });
      const pg = this.add.graphics();
      drawPortrait(pg, f, 40);
      pg.setPosition(x + (cellW - 40) / 2, y + 2);
      const label = this.add.text(x + cellW / 2, y + 44, f.name, {
        fontFamily: 'system-ui, sans-serif', fontSize: '9px', fontStyle: '700', color: '#ffffff',
      }).setOrigin(0.5, 0);
      // Long names (CHAMMO LAM LHA) shrink to fit the 60px cell.
      if (label.width > cellW - 4) label.setScale((cellW - 4) / label.width);
      const frame = this.add.graphics();
      zone.on('pointerdown', () => this.clickPick(i));
      this.cells.push({ f, i, x, y, cellW, cellH, frame, label });
    });

    // ---- [ ? ] RANDOM button, right of the grid (key R does the same):
    // randomises the next unconfirmed player's cursor, never locks.
    this.rndBtn = this.add.text(688, 329, '[ ? ]', {
      fontFamily: 'system-ui, sans-serif', fontSize: '22px', fontStyle: '900', color: '#ffd94a',
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });
    this.rndBtn.on('pointerdown', () => this.randomPick());
    this.add.text(688, 352, 'RANDOM\n(R)', {
      fontFamily: 'system-ui, sans-serif', fontSize: '10px', fontStyle: '700', color: '#b8bdd0', align: 'center',
    }).setOrigin(0.5, 0);

    // Transient warning line (§4-B): same-pick rejection etc. Set by
    // showWarn(), auto-clears after ~1.8s.
    this.warnText = this.add.text(480, 422, '', {
      fontFamily: 'system-ui, sans-serif', fontSize: '14px', fontStyle: '700', color: '#ff7a5a', align: 'center',
    }).setOrigin(0.5, 0);
    this.warnSeq = 0;

    // Stage picker row: 3 maps + RANDOM, keys 0/3/4/5 or click.
    this.mapTexts = [];
    const mapParts = MAP_OPTS.map((o) => {
      const t = this.add.text(0, 446, `[ ${o.key} · ${o.label} ]`, {
        fontFamily: 'system-ui, sans-serif', fontSize: '14px', fontStyle: '700', color: '#b8bdd0',
      }).setOrigin(0, 0.5).setInteractive({ useHandCursor: true });
      t.on('pointerdown', () => this.setMap(o.id));
      return t;
    });
    const gap = 20;
    const labelW = 56;
    const totalW = labelW + mapParts.reduce((s, t) => s + t.width + gap, -gap);
    let mx = 480 - totalW / 2;
    this.add.text(mx, 446, 'STAGE:', {
      fontFamily: 'system-ui, sans-serif', fontSize: '14px', fontStyle: '900', color: '#ffd94a',
    }).setOrigin(0, 0.5);
    mx += labelW;
    for (const t of mapParts) { t.setX(mx); mx += t.width + gap; this.mapTexts.push(t); }

    // Mode line (kept: the old modeText, now under the stage row).
    this.modeText = this.add.text(480, 470, '', {
      fontFamily: 'system-ui, sans-serif', fontSize: '14px', fontStyle: '700', color: '#7fd4ff',
    }).setOrigin(0.5);
    this.input.keyboard.on('keydown-ONE', () => { this.mode = '2p'; this.refresh(); });
    this.input.keyboard.on('keydown-TWO', () => { this.mode = 'cpu'; this.refresh(); });
    this.input.keyboard.on('keydown-ZERO', () => this.setMap('random'));
    this.input.keyboard.on('keydown-THREE', () => this.setMap('sky-palace'));
    this.input.keyboard.on('keydown-FOUR', () => this.setMap('volcano'));
    this.input.keyboard.on('keydown-FIVE', () => this.setMap('storm-ocean'));
    this.input.keyboard.on('keydown-R', () => this.randomPick());

    // Bottom lines: controls + super chords (same info as before, one
    // compact block). The per-fighter info lives on the name plates now.
    this.add.text(480, 496, 'P1: A/D/W/S choose · F lock in      P2: ←/→/↑/↓ choose · K lock in      R random pick      Click a portrait to pick', {
      fontFamily: 'system-ui, sans-serif', fontSize: '12px', color: '#b8bdd0',
    }).setOrigin(0.5);
    this.add.text(480, 516, 'SUPER: P1 H+G or Space · P2 ;+L or Shift/Enter — at MAX meter · 3/4/5 stage · 0 random · R rematch after KO', {
      fontFamily: 'system-ui, sans-serif', fontSize: '12px', fontStyle: '700', color: '#ffd94a',
    }).setOrigin(0.5);
    // Kept for compatibility with the old layout: the info lines now live
    // on the name plates; this object stays so refresh() has somewhere to
    // write the lock summary (kept empty — plates show it).
    this.infoText = this.add.text(480, 422, '', {
      fontFamily: 'system-ui, sans-serif', fontSize: '13px', color: '#ffffff', align: 'center',
    }).setOrigin(0.5, 0).setVisible(false);

    this.input.keyboard.on('keydown', (e) => this.onKey(e));
    this.refresh();
  }

  // Idle bob for the busts (cheap juice, no tween churn on cursor moves).
  update(time) {
    if (!this.bustG) return;
    this.bustG[0].setY(this.bustBaseY + Math.sin(time * 0.002) * 3);
    this.bustG[1].setY(this.bustBaseY + Math.sin(time * 0.002 + 1.6) * 3);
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

  // Random pick for the next unconfirmed player: moves the cursor only,
  // never locks. Avoids the other player's (locked) pick.
  randomPick() {
    if (!this.p1Locked) {
      const pool = FIGHTERS.map((_, i) => i).filter((i) => !(this.p2Locked && i === this.p2));
      this.p1 = pool[Math.floor(Math.random() * pool.length)];
    } else if (!this.p2Locked) {
      const pool = FIGHTERS.map((_, i) => i).filter((i) => i !== this.p1);
      this.p2 = pool[Math.floor(Math.random() * pool.length)];
    }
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

  // Corner brackets for a cursor: 4 L-shaped ticks in the team colour.
  // Inset per player so P1 + P2 on the same cell both read.
  cornerBrackets(g, x, y, w, h, color, inset) {
    const L = 12;
    const x0 = x + inset, y0 = y + inset, x1 = x + w - inset, y1 = y + h - inset;
    g.lineStyle(3, color, 1);
    g.lineBetween(x0, y0, x0 + L, y0);
    g.lineBetween(x0, y0, x0, y0 + L);
    g.lineBetween(x1 - L, y0, x1, y0);
    g.lineBetween(x1, y0, x1, y0 + L);
    g.lineBetween(x0, y1 - L, x0, y1);
    g.lineBetween(x0, y1, x0 + L, y1);
    g.lineBetween(x1 - L, y1, x1, y1);
    g.lineBetween(x1, y1 - L, x1, y1);
  }

  refresh() {
    const f1 = FIGHTERS[this.p1];
    const f2 = FIGHTERS[this.p2];

    // §4-B FIRST: same pick is rejected WITH a message, not silently — the
    // player must know why the lock did not stick. Reset before drawing so
    // bust tags / plates / grid never render the rejected lock as held.
    if (this.p1Locked && this.p2Locked && this.p1 === this.p2) {
      this.p2Locked = false;
      this.showWarn(`P1 sudah pakai ${f1.name} — pilih yang lain`);
    }

    // ---- Busts: redraw the hovered god large, team glow + frame.
    const bustColors = [0xffd94a, 0x7fd4ff];
    [f1, f2].forEach((f, i) => {
      const g = this.bustG[i];
      const glow = this.bustGlow[i];
      const locked = i === 0 ? this.p1Locked : this.p2Locked;
      const col = bustColors[i];
      g.clear();
      drawPortrait(g, f, BUST, true);
      // Team frame around the bust (gold P1 / cyan P2), thicker + filled
      // tint once locked.
      g.lineStyle(locked ? 5 : 3, col, 1);
      g.strokeRect(0, 0, BUST, BUST);
      if (locked) {
        g.fillStyle(col, 0.18);
        g.fillRect(0, 0, BUST, BUST);
      }
      // Glow halo behind the bust (drawn in the glow layer, under the art).
      const gx = i === 0 ? 55 : 755;
      glow.clear();
      glow.fillStyle(col, 0.16);
      glow.fillEllipse(gx + BUST / 2, BUST_Y + BUST / 2, BUST + 46, BUST + 46);
      glow.fillStyle(col, 0.10);
      glow.fillEllipse(gx + BUST / 2, BUST_Y + BUST / 2, BUST + 80, BUST + 80);
      glow.lineStyle(2, col, 0.5);
      glow.strokeEllipse(gx + BUST / 2, BUST_Y + BUST / 2, BUST + 46, BUST + 46);
    });
    // Bust tags show the lock state.
    this.bustTag[0].setText(this.p1Locked ? 'P1 ✓' : 'P1');
    this.bustTag[1].setText(this.mode === 'cpu' ? (this.p2Locked ? 'CPU ✓' : 'CPU') : (this.p2Locked ? 'P2 ✓' : 'P2'));

    // ---- Name plates (symmetric): name / archetype / specials / super.
    // Plate chords are short (H+G / ;+L) — the full chords live in the
    // footer line below, so the plate stays on one line.
    const plateText = (f, locked, chord) => ({
      name: `${f.name}${locked ? ' ✓' : ''}`,
      arch: f.archetype,
      moves: f.specials.map((s) => s.name).join(' · '),
      sup: `SUPER: ${f.super.name} (${chord})`,
    });
    [plateText(f1, this.p1Locked, 'H+G'), plateText(f2, this.p2Locked, ';+L')].forEach((t, i) => {
      const p = this.plates[i];
      p.name.setText(t.name);
      p.name.setColor(i === 0 ? '#ffd94a' : '#7fd4ff');
      p.arch.setText(t.arch);
      p.moves.setText(t.moves);
      p.sup.setText(t.sup);
    });

    // ---- Grid cells: chamfered frame + P1/P2 corner brackets + lock tint.
    for (const c of this.cells) {
      c.frame.clear();
      const isP1 = c.i === this.p1;
      const isP2 = c.i === this.p2;
      c.frame.lineStyle(1, 0x3a2f5e, 1);
      chamferStroke(c.frame, c.x + 2, c.y + 2, c.cellW - 4, c.cellH - 4, 7);
      if (isP1 || isP2) {
        if (isP1) this.cornerBrackets(c.frame, c.x, c.y, c.cellW, c.cellH, 0xffd94a, 1);
        if (isP2) this.cornerBrackets(c.frame, c.x, c.y, c.cellW, c.cellH, 0x7fd4ff, isP1 ? 7 : 1);
        if (this.p1Locked && isP1) { c.frame.fillStyle(0xffd94a, 0.25); chamferFill(c.frame, c.x + 4, c.y + 4, c.cellW - 8, c.cellH - 8, 6); }
        if (this.p2Locked && isP2) { c.frame.fillStyle(0x7fd4ff, 0.25); chamferFill(c.frame, c.x + 4, c.y + 4, c.cellW - 8, c.cellH - 8, 6); }
      }
      c.label.setColor(isP1 || isP2 ? '#ffd94a' : '#ffffff');
    }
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
    // Mode buttons (A3): active mode = solid gold plate + dark text,
    // idle mode = dark plate + grey text — always in sync with modeText.
    if (this.b2p && this.bcpu && this.modeG) {
      this.modeG.clear();
      const plateFor = (t, active) => {
        const w = t.width + 22, h = 28;
        const x = t.x - w / 2, y = t.y - h / 2;
        this.modeG.fillStyle(active ? 0xffd94a : 0x241c3a, 1);
        this.modeG.fillRoundedRect(x, y, w, h, 6);
        this.modeG.lineStyle(2, active ? 0xffffff : 0x3a2f5e, 1);
        this.modeG.strokeRoundedRect(x, y, w, h, 6);
        t.setColor(active ? '#1c1430' : '#8a8fa8');
      };
      plateFor(this.b2p, this.mode === '2p');
      plateFor(this.bcpu, this.mode === 'cpu');
    }
    // Stage picker highlight: picked map gold, the rest grey.
    if (this.mapTexts) {
      this.mapTexts.forEach((t, i) => {
        t.setColor(MAP_OPTS[i].id === this.mapId ? '#ffd94a' : '#b8bdd0');
      });
    }
    // Random button: dim when both players are locked (nothing to randomise).
    if (this.rndBtn) {
      const usable = !this.p1Locked || !this.p2Locked;
      this.rndBtn.setColor(usable ? '#ffd94a' : '#555a6a');
    }
  }
}
