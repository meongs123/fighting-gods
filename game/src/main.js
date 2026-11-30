// FIGHTING GODS — boot. One Phaser game, three scenes, no network: Phaser is
// vendored under game/vendor and every other file is a local ES module.
// ?shot=title|select|fight|ko stages that screen from the real rules and
// sets window.__shotReady once it has painted, for screenshots.
import { TitleScene } from './scenes/title.js';
import { SelectScene } from './scenes/select.js';
import { FightScene } from './scenes/fight.js';
import { createAudio } from './audio.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');

const audio = createAudio();

const config = {
  type: Phaser.AUTO,
  parent: 'game',
  width: 960,
  height: 540,
  pixelArt: true,
  backgroundColor: '#1c1430',
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  // Screenshot staging starts straight in the target scene: the title scene
  // must not exist on those pages, or its text renders under the staged frame.
  scene: shot === 'fight' || shot === 'ko' ? [FightScene] : shot === 'select' ? [SelectScene] : [TitleScene, SelectScene, FightScene],
};

const game = new Phaser.Game(config);
game.audio = audio;
window.game = game;

if (shot === 'fight' || shot === 'ko') {
  game.scene.start('fight', { p1Id: 'wukong', p2Id: 'thor', mode: '2p', shot });
}
