// FIGHTING GODS — title screen. One scene, one job: show the game, its
// controls, and the way in.
import { drawStage, drawCrowd, drawPortrait } from '../art.js';
import { FIGHTERS } from '../fighters.js';

export class TitleScene extends Phaser.Scene {
  constructor() { super('title'); }

  create() {
    const g = this.add.graphics();
    drawStage(g);
    const crowd = this.add.graphics();
    drawCrowd(crowd, 0.25, 0);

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
    this.add.text(480, 296, `12 GODS PLAYABLE · 27 IN THE PANTHEON · BEST OF 3 ROUNDS · 60 SECONDS`, {
      fontFamily: 'system-ui, sans-serif', fontSize: '15px', color: '#ffe9a8',
    }).setOrigin(0.5);

    this.add.text(480, 350, 'P1:  WASD move · F light · G heavy · H special · H+G at MAX meter = SUPER', {
      fontFamily: 'system-ui, sans-serif', fontSize: '16px', color: '#ffffff',
    }).setOrigin(0.5);
    this.add.text(480, 376, 'P2:  ARROWS move · K light · L heavy · ; special · ;+L at MAX meter = SUPER', {
      fontFamily: 'system-ui, sans-serif', fontSize: '16px', color: '#ffffff',
    }).setOrigin(0.5);
    this.add.text(480, 402, 'S / DOWN to block · Esc pause · M mute', {
      fontFamily: 'system-ui, sans-serif', fontSize: '14px', color: '#b8bdd0',
    }).setOrigin(0.5);

    const go = this.add.text(480, 460, '— PRESS ENTER OR CLICK TO FIGHT —', {
      fontFamily: 'system-ui, sans-serif', fontSize: '20px', fontStyle: '700', color: '#ffd94a',
    }).setOrigin(0.5);
    this.tweens.add({ targets: go, alpha: 0.35, duration: 600, yoyo: true, repeat: -1 });

    const start = () => {
      // First user gesture: start the music loop here (browsers block
      // audio before a gesture, so startMusic has no earlier call site).
      if (this.game.audio) { this.game.audio.unlock(); this.game.audio.startMusic(); }
      this.scene.start('select');
    };
    this.input.keyboard.on('keydown-ENTER', start);
    this.input.keyboard.on('keydown-SPACE', start);
    this.input.on('pointerdown', start);
    if (this.game.audio) this.game.audio.unlock();
  }
}
