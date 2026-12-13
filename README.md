# Lantern Cartographers

[![make.fun](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/c/best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Mittominato/best-turn-based-tactics-game-20261213-1600/rank.svg)](https://make.fun/c/best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Mittominato/best-turn-based-tactics-game-20261213-1600/reward.svg)](https://make.fun/c/best-turn-based-tactics-game-20261213-1600)

A turn-based tactics game on drifting sky-islands. The Ashen Surveyors are
inking the isles black; you command six Lantern Cartographers — Warden,
Kite Longbow, Ember Cartographer, Skyrider, Mender of Maps and Bombardier —
across three campaign charts. Relight the lanterns, one careful turn at a time.

## How to play

- Click a blue cartographer: **blue tiles** are its movement range (terrain
  costs apply — pinewood and peaks are slow, the sky-sea needs a bridge,
  Skyriders simply fly). Hover to preview the path and its cost.
- After moving, click a Surveyor in range. The **forecast panel** counts
  cover, high ground, shields and the counterattack before you commit.
- Every class has a signature **ability** (✦): Aegis Flare shields, Pinning
  Shot roots, Inkfire splashes and burns, Diving Gust shoves, Mend Chart
  heals and cleanses, Lantern Shell ignores cover.
- The **initiative ribbon** shows speed order; then the Surveyors' AI takes
  its phase — it seeks cover and height, finishes wounded heroes, heals its
  own, and uses abilities.
- Win by routing the Surveyors. On Chart III you must also hold the summit
  lantern fort. Stars reward speed (par rounds) and keeping everyone standing;
  progress and unlocks persist in `localStorage`.
- Terrain matters: pinewood +2 cover, lantern fort +3 and height, peaks give
  ranged high ground, ember vents burn whoever ends a turn on them.
- Keys: arrows + Enter, Tab next unit, U undo move, W wait, Esc cancel,
  H help, C charts, M mute. Mouse and touch both work. Sound is synthesized
  WebAudio — no audio files, no network, fully offline.

## Screenshots

1. Chart I mid-battle — movement range, path preview, initiative ribbon.
2. Attack forecast — damage, cover and counterattack before committing.
3. Chart II ember terraces — the Surveyors' phase.
4. Victory on the Inkblack Summit — stars, par and campaign progress.

## Structure

- `game/data.js` — terrain, six classes, three campaign charts.
- `game/logic.js` — pure rules: Dijkstra movement over terrain costs,
  damage forecast, status upkeep, initiative, enemy AI planning.
- `game/render.js` — canvas art: painted terrain, class silhouettes,
  highlights, path preview, floating effects.
- `game/main.js` — game loop, input (mouse/touch/keyboard), enemy phase,
  campaign/unlock screens, staged `?shot=1..4` screenshot states.
- `game/audio.js` — synthesized WebAudio effects, no audio files.
- `tests/sanity-test.mjs` — headless checks of the pure logic.
- `main.ts` — copies `game/` + `screenshots/` to the output directory and
  writes `dossier.json` via the vendored `vendor/makefun-game.ts`.

## Run / verify

Serve `game/` with any static server and open `index.html`, or:

```sh
node tests/sanity-test.mjs
MAKEFUN_OUTPUT_DIR=/tmp/out node main.ts
```

Original game written for the make.fun turn-based tactics bounty.
MIT licensed (see `LICENSE`).
