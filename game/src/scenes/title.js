// FIGHTING GODS — title screen (rev6, Kingsfall-style arcade layout).
// One scene, one job: show the game, its heroes, and the way in.
// Layout: big gold logo top-centre, Wukong (gold fire) vs Thor (blue
// lightning) hero busts left/right, a vertical arcade menu in the centre,
// the 12-god portrait row + shortcut footer at the bottom. The long control
// text lives in the HOW TO PLAY overlay so the title stays clean.
import { drawStageRich, drawCrowdRich } from '../stage.js';
import { drawPortrait } from '../art.js';
import { FIGHTERS } from '../fighters.js';

const CX = 480;
const BTN_W = 300;
const BTN_H = 42;
const BTN_GAP = 10;
const BTN_TOP = 162;
const FONT = 'system-ui, sans-serif';

export class TitleScene extends Phaser.Scene {
  constructor() { super('title'); }

  create() {
    const g = this.add.graphics();
    drawStageRich(g, 'sky-palace', 0);
    const crowd = this.add.graphics();
    drawCrowdRich(crowd, 'sky-palace', 0.25, 0);

    // ---- Arena lighting: warm spotlight pool left, cold pool right, and a
    // faint centre glow behind the menu stack.
    const glow = this.add.graphics();
    const spot = (cx, color) => {
      for (let k = 5; k >= 1; k -= 1) {
        glow.fillStyle(color, 0.06);
        glow.fillEllipse(cx, 240, 320 * k / 5 + 60, 300 * k / 5 + 40);
      }
    };
    spot(120, 0xffb52e);
    spot(840, 0x3f8cff);
    glow.fillStyle(0xffffff, 0.03);
    glow.fillEllipse(CX, 260, 300, 260);
    this.tweens.add({ targets: glow, alpha: 0.6, duration: 1400, yoyo: true, repeat: -1 });

    // ---- Hero dual-god composition: reuse the existing busts at large size.
    // REV7 lock (14:48 WIB): Wukong vs THOR — heavy mould showcase, high
    // contrast (gold fire vs steel blue), not Wukong vs Raijin anymore.
    const wukong = FIGHTERS.find((f) => f.id === 'wukong') || FIGHTERS[0];
    const thor = FIGHTERS.find((f) => f.id === 'thor') || FIGHTERS[1];
    const HERO = 180;
    const HY = 150;
    // Gold fire aura behind Wukong, blue lightning aura behind Thor.
    const aura = this.add.graphics();
    const auraRing = (cx, color) => {
      for (let k = 4; k >= 1; k -= 1) {
        aura.fillStyle(color, 0.07);
        aura.fillCircle(cx, HY + HERO * 0.42, (HERO * 0.62 * k) / 4 + 18);
      }
      aura.lineStyle(3, color, 0.55);
      aura.strokeCircle(cx, HY + HERO * 0.42, HERO * 0.62 + 6);
    };
    auraRing(120, 0xffb52e);
    auraRing(840, 0x3f8cff);
    this.tweens.add({ targets: aura, alpha: 0.55, duration: 1100, yoyo: true, repeat: -1 });

    this.heroG = [];
    const hgL = this.add.graphics();
    drawPortrait(hgL, wukong, HERO);
    hgL.setPosition(30, HY);
    const hgR = this.add.graphics();
    drawPortrait(hgR, thor, HERO);
    hgR.setPosition(930, HY);
    hgR.setScale(-1, 1); // Thor faces left, toward Wukong
    this.heroG = [hgL, hgR];
    this.heroG.forEach((hg, i) => {
      this.tweens.add({ targets: hg, y: HY + (i === 0 ? 5 : -5), duration: 1600 + i * 300, yoyo: true, repeat: -1 });
    });
    // Name plates under each hero (faces sit at bust centre, y ~215 — the
    // plates stay below the busts and clear of the centre menu).
    this.add.text(120, 340, 'WUKONG', {
      fontFamily: FONT, fontSize: '22px', fontStyle: '900', color: '#ffd94a',
    }).setOrigin(0.5).setStroke('#1c1430', 6);
    this.add.text(120, 366, 'the Stone Monkey King', {
      fontFamily: FONT, fontSize: '12px', fontStyle: '700', color: '#ffe9a8',
    }).setOrigin(0.5).setStroke('#1c1430', 4);
    this.add.text(840, 340, 'THOR', {
      fontFamily: FONT, fontSize: '22px', fontStyle: '900', color: '#7fd4ff',
    }).setOrigin(0.5).setStroke('#1c1430', 6);
    this.add.text(840, 366, 'Breaker of Mountains', {
      fontFamily: FONT, fontSize: '12px', fontStyle: '700', color: '#bfe6ff',
    }).setOrigin(0.5).setStroke('#1c1430', 4);

    // ---- Floating embers / sparks: gold on the Wukong side, blue on the
    // Raijin side. Plain circles + tweens, no new dependencies.
    for (let i = 0; i < 16; i += 1) {
      const left = i % 2 === 0;
      const c = this.add.circle(
        left ? 40 + Math.random() * 180 : 740 + Math.random() * 180,
        190 + Math.random() * 150,
        1.5 + Math.random() * 2.5,
        left ? 0xffc93c : 0x6fb7ff, 0.85,
      );
      this.tweens.add({
        targets: c, y: '-=70', alpha: 0.05,
        duration: 1800 + Math.random() * 1600, delay: Math.random() * 2000, repeat: -1,
      });
    }

    // ---- Title & subtitle, high contrast.
    this.add.text(CX, 44, 'FIGHTING GODS', {
      fontFamily: FONT, fontSize: '56px', fontStyle: '900', color: '#ffd94a',
    }).setOrigin(0.5).setStroke('#3a0a0a', 10).setShadow(0, 5, '#7a4d00', 4, true, true);
    this.add.text(CX, 88, 'DEWA-DEWA MITOS BERTARUNG · TWO PLAYERS · ONE KEYBOARD', {
      fontFamily: FONT, fontSize: '15px', fontStyle: '700', color: '#f2f2f2',
    }).setOrigin(0.5).setStroke('#1c1430', 5);
    // Dark panel behind the subtitle line so it reads sharp over the art.
    const sub = this.add.graphics();
    sub.fillStyle(0x1c1430, 0.8);
    sub.fillRoundedRect(CX - 330, 104, 660, 26, 8);
    sub.lineStyle(1, 0xffd94a, 0.35);
    sub.strokeRoundedRect(CX - 330, 104, 660, 26, 8);
    this.add.text(CX, 117, '12 GODS PLAYABLE • ARCADE & 2P DUEL • BEST OF 3 ROUNDS • 60 SECONDS', {
      fontFamily: FONT, fontSize: '14px', fontStyle: '700', color: '#ffe9a8',
    }).setOrigin(0.5);

    // ---- Vertical arcade menu stack (centre, clear of both heroes' faces).
    this.add.text(CX, 148, '— SELECT MODE —', {
      fontFamily: FONT, fontSize: '12px', fontStyle: '700', color: '#e8e8f2',
    }).setOrigin(0.5).setStroke('#1c1430', 5);
    this.selected = 1; // default 2P LOCAL DUEL, so legacy ENTER still starts 2P
    this.started = false;
    this.overlayOpen = false;
    this.overlayObjs = [];
    this.menu = [
      { label: '1P VS CPU', key: 'C' },
      { label: '2P LOCAL DUEL', key: 'ENTER' },
      { label: 'HOW TO PLAY / CONTROLS', key: '3' },
      { label: 'MUTE AUDIO (M)', key: 'M' },
    ];
    this.btnG = [];
    this.btnT = [];
    this.menu.forEach((item, i) => {
      const cy = BTN_TOP + i * (BTN_H + BTN_GAP) + BTN_H / 2;
      const bg = this.add.graphics();
      const t = this.add.text(CX, cy, item.label, {
        fontFamily: FONT, fontSize: '17px', fontStyle: '900', color: '#ffe9a8',
      }).setOrigin(0.5);
      const zone = this.add.zone(CX, cy, BTN_W, BTN_H).setInteractive({ useHandCursor: true });
      zone.on('pointerover', () => { if (!this.overlayOpen) { this.selected = i; this.refreshMenu(); } });
      zone.on('pointerdown', () => { if (!this.overlayOpen) this.activate(i); });
      this.btnG.push(bg);
      this.btnT.push(t);
    });
    this.refreshMenu();

    // ---- The 12-god portrait row, shrunk to fit under the menu.
    const shown = FIGHTERS.slice(0, 12);
    shown.forEach((f, i) => {
      const x = CX - (shown.length * 60) / 2 + i * 60;
      const pg = this.add.graphics();
      drawPortrait(pg, f, 40);
      pg.setPosition(x, 396);
    });
    // Dark panel behind the footer so it never collides with the crowd.
    const foot = this.add.graphics();
    foot.fillStyle(0x1c1430, 0.8);
    foot.fillRoundedRect(CX - 258, 440, 516, 24, 8);
    this.add.text(CX, 452, 'ENTER 2P  ·  C 1P VS CPU  ·  1-4 MENU  ·  ↑↓ + ENTER  ·  M MUTE', {
      fontFamily: FONT, fontSize: '12px', fontStyle: '700', color: '#e8e8f2',
    }).setOrigin(0.5);

    // ---- Input: keyboard nav + legacy shortcuts.
    const kb = this.input.keyboard;
    kb.on('keydown-UP', () => { if (!this.overlayOpen) { this.selected = (this.selected + 3) % 4; this.refreshMenu(); } });
    kb.on('keydown-DOWN', () => { if (!this.overlayOpen) { this.selected = (this.selected + 1) % 4; this.refreshMenu(); } });
    kb.on('keydown-ENTER', () => {
      if (this.overlayOpen) { this.closeOverlay(); return; }
      this.activate(this.selected);
    });
    kb.on('keydown-SPACE', () => {
      if (this.overlayOpen) { this.closeOverlay(); return; }
      this.start('2p');
    });
    kb.on('keydown-C', () => { if (!this.overlayOpen) this.start('cpu'); });
    kb.on('keydown-M', () => this.toggleMute());
    kb.on('keydown-ESC', () => { if (this.overlayOpen) this.closeOverlay(); });
    kb.on('keydown-ONE', () => { if (!this.overlayOpen) this.activate(0); });
    kb.on('keydown-TWO', () => { if (!this.overlayOpen) this.activate(1); });
    kb.on('keydown-THREE', () => { if (!this.overlayOpen) this.activate(2); });
    kb.on('keydown-FOUR', () => { if (!this.overlayOpen) this.activate(3); });

    if (this.game.audio) this.game.audio.unlock();
  }

  // Arcade bevel: gold plate + dark text when selected (or the primary 1P
  // button's mid-gold when idle), dark navy plate + gold border otherwise.
  // A '▶' marker + bright border always show the keyboard selection.
  refreshMenu() {
    this.menu.forEach((item, i) => {
      const x = CX - BTN_W / 2;
      const y = BTN_TOP + i * (BTN_H + BTN_GAP);
      const bg = this.btnG[i];
      const selected = i === this.selected;
      const primary = i === 0;
      bg.clear();
      // Outer bevel edge.
      bg.fillStyle(0x0d0a18, 1);
      bg.fillRoundedRect(x - 2, y - 2, BTN_W + 4, BTN_H + 4, 10);
      if (selected) {
        bg.fillStyle(0xffd94a, 1);
        bg.fillRoundedRect(x, y, BTN_W, BTN_H, 8);
        bg.fillStyle(0xfff3b0, 0.9);
        bg.fillRoundedRect(x + 3, y + 3, BTN_W - 6, 7, 4);
        bg.lineStyle(2, 0xffffff, 0.9);
        bg.strokeRoundedRect(x, y, BTN_W, BTN_H, 8);
      } else if (primary) {
        bg.fillStyle(0xb8912a, 1);
        bg.fillRoundedRect(x, y, BTN_W, BTN_H, 8);
        bg.fillStyle(0xd9b45a, 0.8);
        bg.fillRoundedRect(x + 3, y + 3, BTN_W - 6, 6, 3);
        bg.lineStyle(2, 0xffd94a, 0.7);
        bg.strokeRoundedRect(x, y, BTN_W, BTN_H, 8);
      } else {
        bg.fillStyle(0x241b3d, 1);
        bg.fillRoundedRect(x, y, BTN_W, BTN_H, 8);
        bg.fillStyle(0x3a2f5e, 0.9);
        bg.fillRoundedRect(x + 3, y + 3, BTN_W - 6, 6, 3);
        bg.lineStyle(2, 0xffd94a, 0.55);
        bg.strokeRoundedRect(x, y, BTN_W, BTN_H, 8);
      }
      const label = i === 3
        ? `MUTE AUDIO (M) · ${this.game.audio && this.game.audio.muted ? 'MUTED' : 'ON'}`
        : item.label;
      this.btnT[i].setText(selected ? `▶ ${label}` : label);
      this.btnT[i].setColor(selected || primary ? '#1c1430' : '#ffe9a8');
    });
  }

  activate(i) {
    if (this.started || this.overlayOpen) return;
    if (i === 0) this.start('cpu');
    else if (i === 1) this.start('2p');
    else if (i === 2) this.openOverlay();
    else if (i === 3) this.toggleMute();
  }

  toggleMute() {
    if (!this.game.audio) return;
    this.game.audio.toggleMute();
    this.refreshMenu();
  }

  openOverlay() {
    if (this.overlayOpen) return;
    this.overlayOpen = true;
    const objs = [];
    const dim = this.add.rectangle(0, 0, 960, 540, 0x000000, 0.55).setOrigin(0).setInteractive();
    dim.on('pointerdown', () => this.closeOverlay());
    objs.push(dim);
    const panel = this.add.graphics();
    panel.fillStyle(0x14101f, 0.98);
    panel.fillRoundedRect(170, 78, 620, 384, 12);
    panel.lineStyle(3, 0xffd94a, 0.9);
    panel.strokeRoundedRect(170, 78, 620, 384, 12);
    objs.push(panel);
    const title = this.add.text(CX, 106, 'HOW TO PLAY', {
      fontFamily: FONT, fontSize: '26px', fontStyle: '900', color: '#ffd94a',
    }).setOrigin(0.5).setStroke('#1c1430', 6);
    objs.push(title);
    const lines = [
      ['GOAL', 'First to win 2 rounds. Each round lasts 60 seconds.'],
      ['P1', 'WASD move · F light · G heavy · H special'],
      ['P1 SUPER', 'H+G or Space at MAX meter'],
      ['P2', 'ARROWS move · K light · L heavy · ; special'],
      ['P2 SUPER', ';+L or Shift/Enter at MAX meter'],
      ['DEFENSE', 'S / DOWN to block · R rematch after KO · Esc pause'],
      ['MENU', 'UP/DOWN + ENTER, or keys 1-4 · C = 1P VS CPU · M mute'],
    ];
    lines.forEach(([k, v], i) => {
      const y = 146 + i * 34;
      objs.push(this.add.text(210, y, k, {
        fontFamily: FONT, fontSize: '15px', fontStyle: '900', color: '#ffd94a',
      }));
      objs.push(this.add.text(320, y, v, {
        fontFamily: FONT, fontSize: '15px', color: '#ffffff',
      }));
    });
    objs.push(this.add.text(CX, 424, '— ESC / CLICK / ENTER TO CLOSE —', {
      fontFamily: FONT, fontSize: '14px', fontStyle: '700', color: '#ffd94a',
    }).setOrigin(0.5));
    objs.forEach((o) => o.setDepth(10));
    this.overlayObjs = objs;
  }

  closeOverlay() {
    if (!this.overlayOpen) return;
    this.overlayOpen = false;
    this.overlayObjs.forEach((o) => o.destroy());
    this.overlayObjs = [];
  }

  start(mode) {
    if (this.started) return;
    this.started = true;
    // First user gesture: start the music loop here (browsers block
    // audio before a gesture, so startMusic has no earlier call site).
    if (this.game.audio) { this.game.audio.unlock(); this.game.audio.startMusic(); }
    this.scene.start('select', { mode });
  }
}
