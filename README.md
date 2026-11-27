# Gobble Break — Turkey Escape Game

[![make.fun bounty](https://make.fun/badge/turkey-run-game-01.svg)](https://make.fun/bounty/turkey-run-game-01)
[![rank](https://make.fun/badge/turkey-run-game-01/eziebatozai/turkey-run-game/rank.svg)](https://make.fun/bounty/turkey-run-game-01)
[![reward](https://make.fun/badge/turkey-run-game-01/eziebatozai/turkey-run-game/reward.svg)](https://make.fun/bounty/turkey-run-game-01)

Barnaby the turkey flees 1,200 meters to avoid becoming Thanksgiving dinner — chased by Farmer Bramble, dodging roaring ovens and flying carving knives through the Pumpkin Farmyard, the Harvest Barn, and the Thanksgiving Kitchen.

A make.fun bounty entry: [turkey-run-game-01](https://make.fun/bounty/turkey-run-game-01).

## Play

Open `game/index.html` in desktop Chrome (or serve `game/` with any static server). Keyboard: A/D or arrows to run, Space/W to jump (hold to flutter-glide), S/Down to hide, Shift/E to feather-dash. Mouse: steer, left-click to jump, right-click to dash or hide.

## Layout

- `game/` — static game files (Canvas 2D, procedural art, Web Audio sounds; no network, no build step)
- `main.ts` — submission entrypoint: copies `game/` and `screenshots/` to the output and writes `dossier.json`
- `DESIGN.md` — the design the build follows
