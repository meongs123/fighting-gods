// FIGHTING GODS — the fight scene. Rules live in rules/fight.js; this scene
// only reads match state, draws it, and feeds keyboard input back in fixed
// 1/60 s steps. HUD, stage, crowd, sparks, announcements and the winner
// splash are all drawn here. Sparks come only from real hit/block/counter
// events — never painted on for a screenshot.
import { ARENA, ROUND_SECONDS, METER_MAX } from '../fighters.js';
import { createMatch, stepMatch, rematch, cpuInput } from '../rules/fight.js';
import { drawFighter, drawPortrait, drawProjectileFx, drawStarFx, FIGHTER_SPRITE_SCALE } from '../art.js';
import { drawStageRich, drawCrowdRich, pickRandomMap, isValidMapId } from '../stage.js';
import { drawHitSpark, drawBlockSpark, drawKoBurst, drawMeterGlow, drawEnergyColumn, drawGroundWave, drawImpactRing, drawJumpTrail, drawGuardArc, drawWeaponTrail, superFlash, spawnComicPop, comboPopText, spawnKoLabel } from '../effects.js';
import { createInputTracker, P1_KEYS, P2_KEYS } from '../input.js';
import { stageShot } from '../shots.js';

const STEP = 1 / 60;

// Container scale of the fighter sprites (was 1.12). Visual only: hitboxes,
// hurtboxes, frame data and rules never see this number. Total on-screen
// fighter height = def.height * FIGHTER_SPRITE_SCALE (art.js bake) *
// FIGHTER_VISUAL_SCALE — the combo pop-up anchor below must use the same
// product, or the pop sinks into the taller head.
const FIGHTER_VISUAL_SCALE = 1.28;

// Gap between the combo pop-up and the victim's visual head. 80, not 28:
// the pop's natural slot (just above the head) sits exactly on the stage's
// torii beam / mountain ridge, and the stage paints over the text there
// (verified 30 Nov: a text at y~212 shows only a middle band of gold).
// 80 lifts the pop into clear sky while keeping it visibly tied to the
// victim. Same gap on the live path and the frozen shot.
const POP_GAP = 80;

export class FightScene extends Phaser.Scene {
  constructor() { super('fight'); }

  init(data) {
    this.p1Id = data.p1Id || 'wukong';
    this.p2Id = data.p2Id || 'thor';
    this.mode = data.mode || '2p';
    this.shot = data.shot || null; // 'fight' | 'ko' | null
    // Map: the select screen passes the picked mapId ('random' = roll here);
    // ?map=<id> in main.js does the same for staged shots. No mapId → roll.
    this.mapId = isValidMapId(data.mapId) ? data.mapId : pickRandomMap();
  }

  create() {
    this.match = createMatch(this.p1Id, this.p2Id, this.mode);
    this.tracker = createInputTracker();
    this.tracker.attach(this);
    this.acc = 0;
    this.paused = false;
    this.frozen = false;
    this.sparks = [];
    this.koBursts = [];
    this.comboPops = [null, null]; // live comic pop-up Text per attacker, or null
    this.koLabel = null; // live small KO! Text above the fallen fighter, or null
    this.energyCols = []; // super energy columns { x, t, life }
    this.groundWaves = []; // blue-white ground shockwaves { x, t, life }
    this.impactRings = []; // knockdown rings { x, y, t, life }
    this.prevStates = ['', '']; // for detecting the transition into 'down'
    this.excitement = 0;
    this.hitStop = 0; // KOF-max experiment: freeze frames on heavy/super hits
    this.crowdWaveT = -1; // ms clock of the last big-hit cheer wave, -1 = none
    this.shotReadySent = false;

    // Stage (redrawn every frame: clouds drift, torches flicker) + crowd.
    this.stageG = this.add.graphics();
    drawStageRich(this.stageG, this.mapId, 0);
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
    this.vignetteG = this.add.graphics(); // gold vignette for super flash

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
    // Super labels above each meter (A1): the frame + label must read at a
    // glance, and POW MAX gets a dark stroke so the blink stays legible.
    this.superLabel = [
      this.add.text(66, 484, 'SUPER', { fontFamily: 'system-ui, sans-serif', fontSize: '12px', fontStyle: '900', color: '#ffd94a' }).setStroke('#1c1430', 4),
      this.add.text(894, 484, 'SUPER', { fontFamily: 'system-ui, sans-serif', fontSize: '12px', fontStyle: '900', color: '#ffd94a' }).setOrigin(1, 0).setStroke('#1c1430', 4),
    ];
    this.maxText = [
      this.add.text(66, 512, '', { fontFamily: 'system-ui, sans-serif', fontSize: '14px', fontStyle: '900', color: '#ffd94a' }).setStroke('#1c1430', 4),
      this.add.text(894, 512, '', { fontFamily: 'system-ui, sans-serif', fontSize: '14px', fontStyle: '900', color: '#ffd94a' }).setOrigin(1, 0).setStroke('#1c1430', 4),
    ];
    this.announceText = this.add.text(480, 220, '', {
      fontFamily: 'system-ui, sans-serif', fontSize: '64px', fontStyle: '900', color: '#ffd94a', align: 'center',
    }).setOrigin(0.5).setStroke('#3a0a0a', 12);
    this.subText = this.add.text(480, 300, '', {
      fontFamily: 'system-ui, sans-serif', fontSize: '20px', color: '#ffffff', align: 'center',
    }).setOrigin(0.5).setStroke('#1c1430', 6);
    this.helpText = this.add.text(480, 528, 'P1: WASD+F/G/H · SUPER H+G/Space · P2: ←→↑↓+K/L/; · SUPER ;+L/Shift · S/↓ block · R rematch · Esc pause · M mute', {
      fontFamily: 'system-ui, sans-serif', fontSize: '12px', color: '#d8dce8',
    }).setOrigin(0.5);
    this.pauseText = this.add.text(480, 270, 'PAUSED — Esc to resume', {
      fontFamily: 'system-ui, sans-serif', fontSize: '28px', fontStyle: '700', color: '#ffffff',
    }).setOrigin(0.5).setVisible(false);
    this.time.delayedCall(5000, () => { if (this.helpText) this.helpText.setVisible(false); });

    // Alt-super keys (QA detail: P1 Space, P2 Shift/Enter). input.js only
    // knows the H+G / ;+L chords, so the alt keys are edged here and OR-ed
    // into the step inputs in update(). Space/Shift/Enter do nothing else
    // in this scene, so they cannot trigger a menu mid-match. Event-driven
    // (not polled): a fast tap can fall between two frames, and polling
    // would miss it entirely.
    this.altSuperQ = [false, false];
    this.input.keyboard.on('keydown-SPACE', () => { this.altSuperQ[0] = true; });
    this.input.keyboard.on('keydown-SHIFT', () => { this.altSuperQ[1] = true; });
    this.input.keyboard.on('keydown-ENTER', () => { this.altSuperQ[1] = true; });
    this.frameNo = 0;
    this.slowMo = 0; // KO slow-mo: frames left of 1-in-3 stepping
    this.endAt = 0; // ms clock when the end screen became actionable (guard)
    this.prevPhase = ''; // for detecting the flip into matchEnd

    // CPU opponent: the kof-cpu module (rules/cpu.js, createCpuController)
    // loads async when present; until then the built-in cpuInput fallback
    // drives P2, so CPU mode always works. (Static import is impossible
    // here: cpu.js lives on the kof-cpu branch and is NOT part of this
    // branch until merge — a static import would break the game now.)
    this.cpu = null;
    this.cpuRound = 1;
    if (this.mode === 'cpu') {
      import('../rules/cpu.js').then((m) => {
        this.cpu = m.createCpuController();
        this.cpu.reset();
      }).catch(() => { /* fallback: cpuInput from rules/fight.js */ });
    }

    // Rematch button (big, clickable) on the end screen — hidden until
    // matchEnd. The 500ms end-screen guard applies to it too.
    this.rematchPlate = this.add.graphics().setVisible(false);
    this.rematchBtn = this.add.text(480, 392, '▶  REMATCH  (R)', {
      fontFamily: 'system-ui, sans-serif', fontSize: '26px', fontStyle: '900', color: '#1c1430',
    }).setOrigin(0.5).setVisible(false).setInteractive({ useHandCursor: true });
    this.rematchBtn.on('pointerdown', () => this.tryRematch());

    this.input.keyboard.on('keydown-ESC', () => {
      // §7-A: Esc on the end screen goes through the same 500ms guard as
      // R / T / click — a key still held from the last combo must not
      // instantly dump the player to the title.
      if (this.match.phase === 'matchEnd') { if (this.endGuardOk()) this.scene.start('title'); return; }
      this.paused = !this.paused;
      this.pauseText.setVisible(this.paused);
    });
    this.input.keyboard.on('keydown-R', () => {
      if (this.match.phase === 'matchEnd') this.tryRematch();
    });
    this.input.keyboard.on('keydown-T', () => {
      if (this.match.phase === 'matchEnd' && this.endGuardOk()) this.scene.start('select');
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
      // The combo pop is NOT spawned here: it goes up on the first update
      // (see below), like the live path spawns it from drainEvents during
      // update — a pop created in create() renders clipped in this scene.
      if (this.shot === 'ko') {
        // The KO shot shows K.O.! large and centred — the loser is down on
        // the floor, the winner stands. WINNER belongs to the match-end
        // splash in live play (drainEvents), not to the KO still.
        this.setAnnounce('K.O.!');
        if (this.match.phase === 'matchEnd' && this.match.matchWinner >= 0) {
          const w = this.match.fighters[this.match.matchWinner];
          this.subText.setText(`${w.def.name} — ${w.def.title}\nR rematch · T select · Esc title`);
          // Frozen KO burst at the downed loser's spot (real KO position),
          // plus the knockdown impact ring mid-bloom.
          const loser = this.match.fighters[1 - this.match.matchWinner];
          this.koBursts.push({ x: loser.x, y: loser.y - 60, t: 16, life: 40 });
          this.impactRings.push({ x: loser.x, y: ARENA.groundY, t: 12, life: 26 });
          // Small KO! above the fallen fighter, staged here like the burst:
          // stepMatch filters 'ko' out of match.events, so drainEvents
          // never sees it on this frozen frame — live play spawns it from
          // the event instead (same helper, same look).
          const koLabel = spawnKoLabel(this, Math.max(50, Math.min(910, loser.x)), loser.y - 24, {
            onDone: () => { if (this.koLabel === koLabel) this.koLabel = null; },
          });
          this.koLabel = koLabel;
          this.crowdWaveT = this.time.now - 350; // cheer wave mid-spread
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

  // End-screen input guard (QA detail 2): R / T / click in the first 500ms
  // after the end screen appears are ignored — a key still held from the
  // last combo must not instantly rematch or leave.
  endGuardOk() {
    return !this.endAt || this.time.now - this.endAt >= 500;
  }

  // Announce auto-fit (§1-A): super names run to 28 chars
  // ("SEVENTY-TWO TRANSFORMATIONS!") and clip at 64px on both sides.
  // Shrink the font until the line fits the 900px safe width, then restore
  // 64px for the next short announce. Width scales linearly with font
  // size, so one measurement is enough.
  setAnnounce(text) {
    this.announceText.setFontSize(64);
    this.announceText.setText(text);
    const w = this.announceText.width;
    if (w > 900) this.announceText.setFontSize(Math.max(20, Math.floor(64 * 900 / w)));
  }

  tryRematch() {
    if (this.match.phase === 'matchEnd' && this.endGuardOk()) {
      this.scene.restart({ p1Id: this.p1Id, p2Id: this.p2Id, mode: this.mode, mapId: this.mapId });
    }
  }

  // Hit-stop frames (unified rev-2 numbers): light 3, heavy 4-6, super 6-8;
  // block: light 3, heavy 4, super 6. The rules builder attaches kind +
  // heavy to hit/block events when available; otherwise fall back on the
  // event's big flag (dmg >= 70), and to 4 frames with no info at all.
  hitStopFor(e, kind) {
    if (e.kind === 'light') return 3;
    if (e.kind === 'heavy') return kind === 'block' ? 4 : 5;
    if (e.kind === 'super') return kind === 'block' ? 6 : 7;
    if (e.heavy === true) return kind === 'block' ? 4 : 5;
    if (e.heavy === false) return 3;
    if (kind === 'block') return 4;
    return e.big ? 5 : 3;
  }

  drainEvents() {
    const audio = this.game.audio;
    for (const e of this.match.events) {
      if (e.type === 'announce') {
        this.setAnnounce(e.text);
        this.subText.setText('');
        if (audio) audio.announce();
        this.time.delayedCall(900, () => { if (this.announceText.text === e.text) this.announceText.setText(''); });
      } else if (e.type === 'hit') {
        this.sparks.push({ x: e.x, y: e.y, t: 0, life: 14, big: e.big, color: 0xffd94a, kind: 'hit', seed: (e.x * 31 + e.y * 17) | 0 });
        this.excitement = Math.min(1, this.excitement + (e.big ? 0.5 : 0.25));
        if (audio) audio.hit(e.big);
        if (e.big) {
          this.cameras.main.shake(90, 0.004);
          this.crowdWaveT = this.time.now;
        }
        this.hitStop = this.hitStopFor(e, 'hit');
        // Comic combo pop-up: the engine's own combo counter lives on the
        // defender (def.combo += 1 per landed hit in rules/fight.js) — read
        // it, never a second counter. 2+ hits = a pop over the defender;
        // each new hit refreshes the same slot (old pop killed + destroyed,
        // count re-read from the engine). Draw-only.
        const slot = typeof e.by === 'number' ? e.by : 0;
        const victim = this.match.fighters[1 - slot];
        if (victim && victim.combo >= 2) {
          const old = this.comboPops[slot];
          if (old) { this.tweens.killTweensOf(old); old.destroy(); this.comboPops[slot] = null; }
          const px = Math.max(80, Math.min(880, e.x));
          // Above the victim's head, not at the hit point: a chest-height pop
          // is occluded by the fighters + hit spark (Red Team, bfb210e).
          // The anchor clears the VISUAL head (rules height × sprite bake ×
          // container scale), not the rules height — at 1.28 the head sits
          // ~30px higher than the old height+40 anchor, which would have
          // sunk the pop into the face.
          const py = Math.max(60, Math.min(470, victim.y - victim.def.height * FIGHTER_SPRITE_SCALE * FIGHTER_VISUAL_SCALE - POP_GAP));
          const pop = spawnComicPop(this, px, py, comboPopText(victim.combo), {
            onDone: () => { if (this.comboPops[slot] === pop) this.comboPops[slot] = null; },
          });
          this.comboPops[slot] = pop;
        }
      } else if (e.type === 'block') {
        this.sparks.push({ x: e.x, y: e.y, t: 0, life: 10, big: false, color: 0x7fd4ff, kind: 'block', seed: (e.x * 31 + e.y * 17) | 0 });
        this.hitStop = this.hitStopFor(e, 'block');
        if (audio) audio.block();
      } else if (e.type === 'counter') {
        this.sparks.push({ x: e.x, y: e.y, t: 0, life: 18, big: true, color: 0x7fd4ff, kind: 'hit', seed: (e.x * 31 + e.y * 17) | 0 });
        this.excitement = 1;
        this.hitStop = 5;
        this.crowdWaveT = this.time.now;
        if (audio) audio.super();
      } else if (e.type === 'super') {
        superFlash(this, this.flashRect, this.vignetteG);
        // Energy column + ground wave at the supering fighter's spot.
        const sx = this.match.fighters[e.by] ? this.match.fighters[e.by].x : 480;
        this.energyCols.push({ x: sx, t: 0, life: 36 });
        this.groundWaves.push({ x: sx, t: 0, life: 30 });
        this.setAnnounce(e.name.toUpperCase() + '!');
        this.time.delayedCall(900, () => { if (this.match.phase === 'fight') this.announceText.setText(''); });
        this.excitement = 1;
        this.hitStop = 7; // super hit-stop: 6-8 frames (mid value)
        this.crowdWaveT = this.time.now;
        this.cameras.main.shake(220, 0.008);
        if (audio) audio.super();
      } else if (e.type === 'lightning') {
        this.sparks.push({ x: e.x, y: 120, t: 0, life: 12, big: true, color: 0x9fe8ff, kind: 'bolt', seed: 0 });
        if (audio) audio.hit(true);
      } else if (e.type === 'telegraph') {
        this.sparks.push({ x: e.x, y: ARENA.groundY - 4, t: 0, life: 12, big: false, color: 0xff5a4a, kind: 'mark', seed: 0 });
      } else if (e.type === 'ko' || e.type === 'roundEnd') {
        if (e.type === 'ko') {
          this.setAnnounce('K.O.!');
          this.excitement = 1;
          this.crowdWaveT = this.time.now;
          this.slowMo = 45; // KO slow-mo: ~0.75s of 1-in-3 stepping
          const loser = this.match.fighters[1 - e.by];
          this.koBursts.push({ x: loser.x, y: loser.y - 60, t: 0, life: 40 });
          // Small KO! above the fallen fighter (the big K.O.! splash above
          // is untouched). One label at a time: a new KO replaces the old.
          if (this.koLabel) { this.tweens.killTweensOf(this.koLabel); this.koLabel.destroy(); this.koLabel = null; }
          const kx = Math.max(50, Math.min(910, loser.x));
          const koLabel = spawnKoLabel(this, kx, loser.y - 24, {
            onDone: () => { if (this.koLabel === koLabel) this.koLabel = null; },
          });
          this.koLabel = koLabel;
          this.cameras.main.shake(300, 0.01);
          if (audio) audio.ko();
        }
      } else if (e.type === 'matchEnd') {
        const w = this.match.fighters[e.winner];
        this.setAnnounce('WINNER');
        this.subText.setText(`${w.def.name} — ${w.def.title}\nR rematch · T select · Esc title`);
        // NOTE: the Rematch button + 500ms guard are NOT armed here: this
        // event fires during roundEnd, ~150 frames before phase actually
        // flips to matchEnd. They arm in update() on the flip instead.
      } else if (e.type === 'jump') {
        if (audio) audio.jump();
      }
    }
    // Round-end text for timeout / draw, which arrives as roundEnd without a KO.
    const last = this.match.events[this.match.events.length - 1];
    if (last && last.type === 'roundEnd' && last.reason === 'time') {
      this.setAnnounce('TIME UP');
    } else if (last && last.type === 'roundEnd' && (last.reason === 'draw' || last.reason === 'double-ko')) {
      this.setAnnounce('DRAW');
    }
  }

  update(time, delta) {
    if (!this.match) return;
    const audio = this.game.audio;
    if (audio) audio.unlock();
    // Stage redraws every frame (clouds drift, torches flicker); crowd too.
    this.stageG.clear();
    drawStageRich(this.stageG, this.mapId, this.frozen ? 0 : time);
    const waveAge = this.crowdWaveT >= 0 ? (time - this.crowdWaveT) / 1000 : -1;
    this.crowdG.clear();
    drawCrowdRich(this.crowdG, this.mapId, this.excitement, time, waveAge);
    if (this.excitement > 0) this.excitement = Math.max(0, this.excitement - 0.004);

    this.frameNo += 1;
    // CPU reset on a new round (round-number check, per the kof-cpu
    // integration note): the controller re-reads the matchup each round.
    if (this.cpu && this.match && this.match.round !== this.cpuRound) {
      this.cpuRound = this.match.round;
      this.cpu.reset();
    }
    if (!this.paused && !this.frozen) {
      // Alt-super edges, once per frame: Space = P1 super, Shift/Enter =
      // P2 super. Queued by the keydown handlers above; consumed here and
      // OR-ed into the step inputs below (the rules still gate the super
      // on a full meter, exactly like the chord).
      const altSuper = this.altSuperQ;
      this.altSuperQ = [false, false];

      if (this.hitStop > 0) {
        // Hit-stop: freeze the rules (and the timer with them) for a few
        // frames on a hit / block / super. Draws keep running.
        this.hitStop -= 1;
        this.acc = 0;
      } else {
        this.acc += Math.min(delta / 1000, 0.1);
        // KO slow-mo: while slowMo runs, step only 1 frame in 3.
        const slowFrame = this.slowMo > 0;
        if (slowFrame) this.slowMo -= 1;
        if (!slowFrame || this.frameNo % 3 === 0) {
          while (this.acc >= STEP && this.hitStop === 0) {
            this.acc -= STEP;
            const inputs = [
              this.tracker.read(P1_KEYS, this.match.fighters[0].facing),
              this.mode === 'cpu'
                ? (this.cpu ? this.cpu.nextInput(this.match, 1) : cpuInput(this.match, 1))
                : this.tracker.read(P2_KEYS, this.match.fighters[1].facing),
            ];
            if (altSuper[0]) inputs[0].super = true;
            // P2 alt keys are human keys: only in 2P mode, never in CPU mode.
            if (altSuper[1] && this.mode !== 'cpu') inputs[1].super = true;
            stepMatch(this.match, inputs);
            this.drainEvents();
            this.tracker.endFrame();
          }
        } else {
          this.acc = 0; // skipped slow-mo frame: drop backlog, no catch-up burst
        }
      }
    }

    // Sparks + KO bursts + energy columns + ground waves + impact rings age
    // — except on a frozen screenshot frame, where the real hit spark from
    // the staged hit must stay visible.
    if (!this.frozen) {
      for (const s of this.sparks) s.t += 1;
      this.sparks = this.sparks.filter((s) => s.t < s.life);
      for (const b of this.koBursts) b.t += 1;
      this.koBursts = this.koBursts.filter((b) => b.t < b.life);
      for (const c of this.energyCols) c.t += 1;
      this.energyCols = this.energyCols.filter((c) => c.t < c.life);
      for (const w of this.groundWaves) w.t += 1;
      this.groundWaves = this.groundWaves.filter((w) => w.t < w.life);
      for (const r of this.impactRings) r.t += 1;
      this.impactRings = this.impactRings.filter((r) => r.t < r.life);
      // Knockdown detection: a fighter entering 'down' kicks up a ring.
      this.match.fighters.forEach((f, i) => {
        if (f.state === 'down' && this.prevStates[i] !== 'down') {
          this.impactRings.push({ x: f.x, y: ARENA.groundY, t: 0, life: 26 });
        }
        this.prevStates[i] = f.state;
      });
    }

    // End screen becomes actionable when phase flips to matchEnd (the
    // matchEnd EVENT fires ~150 frames earlier, during roundEnd): anchor
    // the 500ms input guard here, and only now show the Rematch button
    // (big, gold plate, under the splash). Frozen KO shots never show it.
    if (this.match.phase === 'matchEnd' && this.prevPhase !== 'matchEnd') {
      this.endAt = this.time.now;
      if (!this.frozen) {
        this.rematchPlate.clear();
        this.rematchPlate.fillStyle(0xffd94a, 1);
        this.rematchPlate.fillRoundedRect(480 - 130, 372, 260, 42, 10);
        this.rematchPlate.lineStyle(3, 0xffffff, 0.9);
        this.rematchPlate.strokeRoundedRect(480 - 130, 372, 260, 42, 10);
        this.rematchPlate.setVisible(true);
        this.rematchBtn.setVisible(true);
      }
    }
    this.prevPhase = this.match.phase;

    // Draw fighters (scaled up slightly so they read at a glance).
    this.match.fighters.forEach((f, i) => {
      const v = this.fighterViews[i];
      v.c.setPosition(f.x, f.y);
      v.c.setScale(f.facing * FIGHTER_VISUAL_SCALE, FIGHTER_VISUAL_SCALE);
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
      if (s.kind === 'bolt') {
        fx.lineStyle(4, s.color, a);
        fx.lineBetween(s.x - 10, 0, s.x + 6, ARENA.groundY);
        fx.lineStyle(2, 0xffffff, a);
        fx.lineBetween(s.x + 10, 0, s.x - 6, ARENA.groundY);
      } else if (s.kind === 'mark') {
        fx.fillStyle(s.color, a);
        fx.fillTriangle(s.x - 14, ARENA.groundY, s.x + 14, ARENA.groundY, s.x, ARENA.groundY - 40);
      } else if (s.kind === 'block') {
        drawBlockSpark(fx, s);
      } else {
        drawHitSpark(fx, s);
      }
    }
    for (const b of this.koBursts) drawKoBurst(fx, b);
    for (const c of this.energyCols) drawEnergyColumn(fx, c);
    for (const w of this.groundWaves) drawGroundWave(fx, w);
    for (const r of this.impactRings) drawImpactRing(fx, r);
    // Blue energy trails under airborne fighters' feet.
    for (const f of this.match.fighters) drawJumpTrail(fx, f, time);
    // A2: weapon trails — drawn ONLY while a fighter is in a real attack
    // state with an active attack (rules state, never painted on).
    for (const f of this.match.fighters) {
      if (f.state === 'attack' && f.attack) drawWeaponTrail(fx, f, time);
    }
    // Persistent guard arcs (§1-B/§5): a held block reads in a still, not
    // just the 10-frame block spark. Drawn from the real 'block' state.
    for (const f of this.match.fighters) {
      if (f.state === 'block') drawGuardArc(fx, f, time);
    }
    // Attack-range brackets (hitbox overlay): a faint ground bracket
    // showing an active attack's reach — gold on active frames, faint
    // white during windup/recovery. Full-screen supers (range 999) skip.
    for (const f of this.match.fighters) {
      if (f.state === 'attack' && f.attack && f.attack.range && f.attack.range < 900) {
        const active = f.attackT >= f.attack.startup
          && f.attackT < f.attack.startup + f.attack.active;
        const x0 = f.x + f.facing * 20;
        const x1 = f.x + f.facing * f.attack.range;
        fx.lineStyle(2, active ? 0xffd94a : 0xffffff, active ? 0.8 : 0.3);
        fx.lineBetween(x0, ARENA.groundY - 2, x1, ARENA.groundY - 2);
        fx.lineBetween(x1, ARENA.groundY - 10, x1, ARENA.groundY + 4);
      }
    }
    this.drawHud(time);
    if (this.shot && !this.shotReadySent) {
      // Frozen fight shot: the combo pop cannot come from the last step's
      // events — the freeze lands 5+ steps after the 3rd hit (flash faded,
      // Thor in his real colours), so the hit event is long filtered out
      // of match.events. Spawn it from match state instead: the victim's
      // real engine combo, same helper, as a static stamp (frozen: true —
      // no pop-in / float / fade, it must survive the still).
      // Timing: the pop is spawned on frame 18 and __shotReady raised on
      // frame 36, so the pop exists well before any screenshot and has
      // ~300 ms to settle. (An early "spawn later renders better" reading
      // did not survive re-testing — the render is deterministic per
      // position; the anchor is what decides whether the pop reads fully.)
      // Frame-counted, not timed, so it is deterministic at 60 fps.
      this.shotFrame = (this.shotFrame || 0) + 1;
      if (this.shot === 'fight' && this.shotFrame === 18) {
        this.match.fighters.forEach((victim, vi) => {
          if (victim.combo < 2) return;
          const slot = 1 - vi;
          // Shot staging only: the pop sits at (700, 120), up-right of
          // Thor's head in clear sky, instead of above the victim. The
          // stage paints over text wherever its features are — verified
          // 30 Nov: above Thor (630, 160–212) it renders as "MBO!" only
          // (torii beam + mountain ridge); centre sky (480, 107/130)
          // clips too (1719/1746 of ~2940 gold); (700, 200) clips on the
          // right ridge (1709). The grid proves a stroked text at
          // (700, 120) renders fully (2984, clean window). The sun disc
          // at (758, 82) touches only the pop's top-right corner —
          // verified visually on the retake. Retake pins ?map=sky-palace.
          // Text, combo and frozen styling are still the real engine
          // values; only the still's anchor is staged. Live play keeps
          // the victim anchor.
          const px = 700;
          const py = 120;
          const pop = spawnComicPop(this, px, py, comboPopText(victim.combo), {
            frozen: true,
            onDone: () => { if (this.comboPops[slot] === pop) this.comboPops[slot] = null; },
          });
          if (pop) this.comboPops[slot] = pop;
        });
      }
      if (this.shotFrame >= 36) {
        this.shotReadySent = true;
        window.__shotReady = true;
      }
    }
  }

  drawHud(time) {
    const g = this.hudG;
    g.clear();
    const [f1, f2] = this.match.fighters;
    // Portraits, with a bold frame — gold + pulsing when that fighter's
    // super meter is MAX.
    this.portraitG[0].clear();
    drawPortrait(this.portraitG[0], f1.def, 48);
    this.portraitG[0].setPosition(10, 10);
    this.portraitG[1].clear();
    drawPortrait(this.portraitG[1], f2.def, 48);
    this.portraitG[1].setPosition(902, 10);
    const portraitFrame = (x, full) => {
      if (full) {
        const pulse = 0.6 + 0.4 * Math.sin(time * 0.02);
        g.lineStyle(3, 0xffd94a, 0.6 + 0.4 * pulse);
        g.strokeRoundedRect(x - 2, 8, 52, 52, 8);
        g.lineStyle(1, 0xffffff, 0.4 * pulse);
        g.strokeRoundedRect(x - 4, 6, 56, 56, 9);
      } else {
        g.lineStyle(2, 0x1c1430, 1);
        g.strokeRoundedRect(x - 1, 9, 50, 50, 7);
      }
    };
    const matchOverEarly = this.match.phase === 'matchEnd';
    portraitFrame(10, !matchOverEarly && f1.meter >= METER_MAX);
    portraitFrame(902, !matchOverEarly && f2.meter >= METER_MAX);
    // Health bars (P1 left, P2 mirrored).
    const bar = (x, y, w, frac, flip) => {
      g.fillStyle(0x1c1430, 1);
      g.fillRect(x, y, w, 20);
      g.fillStyle(0x3a0a0a, 1);
      g.fillRect(x + 2, y + 2, w - 4, 16);
      const fw = (w - 4) * Math.max(0, frac);
      const col = frac < 0.3 ? 0xe53a2a : 0xff7a1a; // bold orange, red when low
      g.fillStyle(col, 1);
      if (flip) g.fillRect(x + 2 + (w - 4 - fw), y + 2, fw, 16);
      else g.fillRect(x + 2, y + 2, fw, 16);
      g.fillStyle(0xffffff, 0.35);
      g.fillRect(x + 2, y + 2, w - 4, 5);
    };
    bar(66, 14, 360, f1.hp / f1.maxHp, false);
    bar(534, 14, 360, f2.hp / f2.maxHp, true);
    // Round-win pips under each bar — larger, with a dark outline so a won
    // round reads at a glance.
    for (let k = 0; k < 2; k += 1) {
      g.fillStyle(k < this.match.wins[0] ? 0xffd94a : 0x555a6a, 1);
      g.fillCircle(76 + k * 20, 46, 7);
      g.lineStyle(2, 0x1c1430, 1);
      g.strokeCircle(76 + k * 20, 46, 7);
      g.fillStyle(k < this.match.wins[1] ? 0xffd94a : 0x555a6a, 1);
      g.fillCircle(884 - k * 20, 46, 7);
      g.lineStyle(2, 0x1c1430, 1);
      g.strokeCircle(884 - k * 20, 46, 7);
    }
    // Timer — blank once the match is over (a KO still must not show a
    // live countdown, and neither must a stale MAX meter or the help line).
    const secs = Math.max(0, Math.ceil(this.match.timer / 60));
    this.timerText.setText(this.match.phase === 'matchEnd' ? '' : String(secs));
    this.timerText.setColor(secs <= 10 && this.match.phase === 'fight' ? '#ff5a4a' : '#ffffff');
    // Timer throbs while <= 10 seconds.
    this.timerText.setScale(secs <= 10 && this.match.phase === 'fight' ? 1 + 0.12 * Math.sin(time * 0.02) : 1);
    // Super meters (POW gauge) — hidden once the match is over.
    // Segmented: 5 hard segments, orange fill charging to gold at MAX.
    const meter = (x, frac, flip, full) => {
      const SEG = 5, GAP = 3, SW = (300 - GAP * (SEG - 1)) / SEG;
      // A1: firm frame — dark outer border + thin gold inner edge so the
      // meter bar reads as a gauge, not a floating strip.
      g.fillStyle(0x000000, 0.55);
      g.fillRect(x - 3, 497, 306, 18);
      g.lineStyle(2, 0x1c1430, 1);
      g.strokeRect(x - 3, 497, 306, 18);
      g.lineStyle(1, full ? 0xffd94a : 0x8a6a2a, 0.9);
      g.strokeRect(x - 1, 499, 302, 14);
      g.fillStyle(0x1c1430, 1);
      g.fillRect(x, 500, 300, 12);
      const total = 300 * Math.max(0, frac);
      for (let s = 0; s < SEG; s += 1) {
        const idx = flip ? SEG - 1 - s : s; // P2 fills from the right
        const sx = x + idx * (SW + GAP);
        const segFill = Math.max(0, Math.min(SW, total - s * (SW + GAP)));
        if (segFill <= 0) continue;
        g.fillStyle(full ? 0xffd94a : 0xff8c1a, 1);
        if (flip) g.fillRect(sx + (SW - segFill), 500, segFill, 12);
        else g.fillRect(sx, 500, segFill, 12);
      }
      // Lively fill: a bright leading edge + top sheen while charging.
      if (!full && total > 4) {
        g.fillStyle(0xffffff, 0.5);
        if (flip) g.fillRect(x + (300 - total), 500, 3, 12);
        else g.fillRect(x + total - 3, 500, 3, 12);
        g.fillStyle(0xffffff, 0.25);
        g.fillRect(flip ? x + (300 - total) : x, 500, total, 3);
      }
      if (full) drawMeterGlow(g, x, 500, 300, 12, time);
    };
    const matchOver = this.match.phase === 'matchEnd';
    if (!matchOver) {
      meter(66, f1.meter / METER_MAX, false, f1.meter >= METER_MAX);
      meter(594, f2.meter / METER_MAX, true, f2.meter >= METER_MAX);
    }
    this.maxText[0].setText(!matchOver && f1.meter >= METER_MAX ? (Math.sin(time * 0.02) > 0 ? 'POW MAX' : '') : '');
    this.maxText[1].setText(!matchOver && f2.meter >= METER_MAX ? (Math.sin(time * 0.02) > 0 ? 'POW MAX' : '') : '');
    // A1: SUPER labels ride with the meters — hidden once the match is over.
    this.superLabel[0].setVisible(!matchOver);
    this.superLabel[1].setVisible(!matchOver);
    if (matchOver && this.helpText) this.helpText.setVisible(false);
    // Round label under the timer.
    this.roundText.setText(matchOver ? '' : `ROUND ${this.match.round}`);
  }
}
