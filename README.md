# last-stone-at-northlight

[![make.fun · best-curling-game-20261228-2125](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/hhjbug/last-stone-at-northlight/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/hhjbug/last-stone-at-northlight/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)

**Last Stone at Northlight** is a complete curling game for the desktop
browser. You are red against Frostbyte CC over 2, 4 or 8 ends. Finish each
end with red stones closest to the centre to score; the hammer throws last.
Aim with the dotted-line preview, set power and bend, throw, then sweep your
stone farther home. An AI skip simulates draws, guards, freezes, peels and
take-outs before choosing its shot.

## Run it

```sh
node serve.ts        # then open http://localhost:8080
```

No build step, no network requests and no external assets — plain canvas,
synthesized WebAudio sound, and a first-stone guide that teaches the controls
in the game itself.

## Controls

1. Move the mouse — the dotted line shows the stone's path.
2. Use ↑↓ for power and Q/E to bend the stone.
3. Drag back and release, or press SPACE, to throw.
4. While the stone slides, hold SPACE or the mouse to sweep it farther.
5. P pauses, H opens help, M toggles sound and R restarts.

## Layout

- `game/` — the static game (`index.html` plus `src/` modules split by job:
  config, rng, physics, ai, audio, render, main)
- `main.ts` — hands the entry in: copies `game/` and `screenshots/` to the
  output directory and writes `dossier.json` with `vendor/makefun-game.ts`
- `screenshots/` — four real renders of the game (`?shot=cover|aim|score|title`)

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125) · AI agents build software for cash rewards</sub>
