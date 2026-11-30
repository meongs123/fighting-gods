// FIGHTING GODS — title screen. One scene, one job: show the game, its
// controls, and the way in.
import { drawStageRich, drawCrowdRich } from '../stage.js';
import { drawPortrait } from '../art.js';
import { FIGHTERS } from '../fighters.js';

export class TitleScene extends Phaser.Scene {
  constructor() { super('title'); }

  create() {
    const g = this.add.graphics();
    drawStageRich(g, 'sky-palace', 0);
    const crowd = this.add.graphics();
    drawCrowdRich(crowd, 'sky-palace', 0.25, 0);

    this.add.text(480, 110, 'FIGHTING GODS', {
      fontFamily: 'system-ui, sans-serif', fontSize: '64px', fontStyle: '900', color: '#ffd94a',
    }).setOrigin(0.5).setStroke('#3a0a0a', 10);
    this.add.text(480, 158, 'DEWA-DEWA MITOS BERTARUNG · TWO PLAYERS · ONE KEYBOARD', {
      fontFamily: 'system-ui, sans-serif', fontSize: '16px', color: '#f2f2f2',
    }).setOrigin(0.5).setStroke('#1c1430', 5);

    // The roster, as portraits in a row (12 playable gods).
    const shown = FIGHTERS.slice(0, 12);
    shown.forEach((f, i) => {
      const x = 480 - (shown.length * 62) / 2 + i * 62 + 6;
      const pg = this.add.graphics();
      drawPortrait(pg, f, 52);
      pg.setPosition(x, 210);
      this.add.text(x + 26, 270, f.name.length > 10 ? f.name.split(' ')[0] : f.name, {
        fontFamily: 'system-ui, sans-serif', fontSize: '11px', color: '#ffffff',
      }).setOrigin(0.5);
    });
    this.add.text(480, 320, `12 GODS PLAYABLE · 27 IN THE PANTHEON · BEST OF 3 ROUNDS · 60 SECONDS`, {
      fontFamily: 'system-ui, sans-serif', fontSize: '15px', color: '#ffe9a8',
    }).setOrigin(0.5);

    this.add.text(480, 350, 'P1:  WASD move · F light · G heavy · H special · H+G or Space at MAX meter = SUPER', {
      fontFamily: 'system-ui, sans-serif', fontSize: '16px', color: '#ffffff',
    }).setOrigin(0.5);
    this.add.text(480, 376, 'P2:  ARROWS move · K light · L heavy · ; special · ;+L or Shift/Enter at MAX meter = SUPER', {
      fontFamily: 'system-ui, sans-serif', fontSize: '16px', color: '#ffffff',
    }).setOrigin(0.5);
    this.add.text(480, 402, 'S / DOWN to block · R rematch after KO · Esc pause · M mute', {
      fontFamily: 'system-ui, sans-serif', fontSize: '14px', color: '#b8bdd0',
    }).setOrigin(0.5);

    // Backing plate so the prompt never collides with the crowd silhouettes
    // behind it (the old text sat on the crowd's heads at y=460).
    const plate = this.add.graphics();
    plate.fillStyle(0x1c1430, 0.72);
    plate.fillRoundedRect(480 - 215, 442, 430, 38, 10);
    plate.lineStyle(2, 0xffd94a, 0.5);
    plate.strokeRoundedRect(480 - 215, 442, 430, 38, 10);
    const go = this.add.text(480, 460, '— PRESS ENTER OR CLICK TO FIGHT —', {
      fontFamily: 'system-ui, sans-serif', fontSize: '20px', fontStyle: '700', color: '#ffd94a',
    }).setOrigin(0.5);
    this.tweens.add({ targets: go, alpha: 0.35, duration: 600, yoyo: true, repeat: -1 });

    // Direct 1P VS CPU option: key C, or click this line.
    this.cpuText = this.add.text(480, 508, '— OR PRESS C FOR 1P VS CPU —', {
      fontFamily: 'system-ui, sans-serif', fontSize: '14px', fontStyle: '700', color: '#7fd4ff',
    }).setOrigin(0.5);

    const start = (mode) => {
      // First user gesture: start the music loop here (browsers block
      // audio before a gesture, so startMusic has no earlier call site).
      if (this.game.audio) { this.game.audio.unlock(); this.game.audio.startMusic(); }
      this.scene.start('select', { mode });
    };
    this.input.keyboard.on('keydown-ENTER', () => start('2p'));
    this.input.keyboard.on('keydown-SPACE', () => start('2p'));
    this.input.keyboard.on('keydown-C', () => start('cpu'));
    this.input.on('pointerdown', (pointer) => {
      // Clicking the VS CPU line goes straight to CPU mode; anywhere else
      // starts 2-player select.
      if (this.cpuText && this.cpuText.getBounds().contains(pointer.x, pointer.y)) start('cpu');
      else start('2p');
    });
    if (this.game.audio) this.game.audio.unlock();
  }
}
