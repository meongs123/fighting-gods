# Fighting Gods

[![make.fun · best-two-player-fighting-game-20261129-1200](https://make.fun/badge/best-two-player-fighting-game-20261129-1200.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200)
[![rank](https://make.fun/badge/best-two-player-fighting-game-20261129-1200/meongs123/fighting-gods/rank.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200)
[![reward](https://make.fun/badge/best-two-player-fighting-game-20261129-1200/meongs123/fighting-gods/reward.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200)

An original two-player fighting game for the [make.fun bounty](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200): mythic gods from every pantheon, one screen, one keyboard, best-of-3 rounds, 60-second timer.

## Play

Run `node serve.ts` → http://localhost:8080 (the game is ES modules, so opening `game/index.html` straight from disk fails in Chrome — module loads are blocked on `file://`). `game/index.html` is the hosted entry point.

- **P1:** WASD move · F light · G heavy · H special · **H+G together at full meter = SUPER** · S block
- **P2:** Arrow keys move · K light · L heavy · ; special · **;+L together at full meter = SUPER** · ↓ block
- Specials: neutral = special 1, forward + special = special 2, down + special = special 3. A full meter never locks out specials — Special alone always fires a special.
- Esc pause · M mute · R rematch (winner screen) · T character select

## Roster — 12 playable, 27 in the pantheon

| Playable | Archetype |
|---|---|
| Wukong, Raijin, Thor, Athena, Anubis, Gatotkaca | Rushdown · Zoner · Grappler · Balanced · Mix-up · Tank |
| Baal | Stance-switcher (Storm / Mountain) |
| Chammo Lam Lha | Hit-and-run wind dancer |
| Kanaloa | Defensive turtle |
| Xaman Ek | Summoner (orbiting stars, max 2) |
| Poseidon | Bruiser (trident) |
| Mami Wata | Mix-up (mirror + serpent) |

The other 15 water deities (Anuket, Chalchiuhtlicue, Enki, Gangga, Mazu, Neptunus, Njord, Oceanus, Ran, Suijin, Tefnut, Tiamat, Tlaloc, Varuna, Yemoja) appear on the select screen as locked COMING SOON slots.

## How it is built

- `game/src/rules/fight.js` — engine-agnostic combat rules (frame data, hit/blockstun, hitstun decay, meter, best-of-3, timer, projectiles, traps, summons, stance). Tested with `node --test tests/fight.test.js` (32 tests). Rules notes: super hits never refund the attacker's meter; Anubis's super is unblockable only vs an attacking opponent, Mami Wata's only vs a blocking one; Athena's Aegis Counter answers close strikes only and can never KO (HP floor 1, intended); full-screen slam supers only hit grounded opponents; waking up grants ~10f invulnerability.
- `game/src/fighters.js` — roster data: frame data, palettes, silhouettes.
- `game/src/art.js` — 100% procedural art: fighters, stage, crowd, sparks — drawn in code, no copied assets.
- `game/src/scenes/` — Phaser 4.2.1 scenes: Title, Select, Fight (HUD + announcements + winner splash).
- `game/src/audio.js` — synthesized WebAudio SFX + music loop, no audio files.
- `main.ts` — hand-in program: copies `game/` + `screenshots/` to `/output` and writes `dossier.json` (Node 22, stdlib only).

## Screenshots

Staged from real scripted matches run through the rules engine (no hand-edited HP/meter/positions, no painted-on effects): the fight shot freezes on the first active frame of Wukong's Staff Whirl as it connects; the KO shot is a real best-of-3 ending.

1. `screenshots/1-fight.png` — mid-fight (cover)
2. `screenshots/2-ko.png` — round ends with a winner
3. `screenshots/3-select.png` — 12 playable + 15 locked
4. `screenshots/4-title.png` — title screen

## License

MIT — see [LICENSE](LICENSE).
