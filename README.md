# BotArena — a replayable duel arena for autonomous bots

[![make.fun · u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/ahmadzaindev/makefun-botarena/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/ahmadzaindev/makefun-botarena/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

[![make.fun bounty](https://img.shields.io/badge/make.fun-BotArena%20bounty-ffcf4d)](https://make.fun/c/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

A complete, offline browser app where two autonomous bot strategies duel in
sealed-bid delivery orders. Watch a duel order by order, replay a loss from
its seed, check the round-robin leaderboard, and compare two versions of
your bot on identical tasks. No network requests, no build step, no sign-in,
no real money.

## How to open

Serve the `game/` folder with any static HTTP server and open it in desktop
Chrome:

```sh
node serve.ts          # serves game/ on http://localhost:8080
# or: python3 -m http.server -d game 8080
```

## The duel rules (exact)

- A duel has exactly **30 delivery orders**. Each needs **1–5 capacity
  units** and pays at most **8–28 points** (the price ceiling).
- Each bot starts each playing with **24 capacity units**. Cost is
  **3 points per capacity unit**.
- On every order both bots see the size, the ceiling and their own remaining
  capacity, and each submits one hidden integer bid, or passes.
- A bid is valid only **above cost**, **at or below the ceiling**, with
  enough capacity left. An order with no valid bid goes to nobody.
- The **lowest valid bid wins**; equal bids go to **Seat A (fixed seat
  priority**, shown in the app).
- The winner spends the capacity and earns **bid − cost**.
- The same order sequence is played **twice with the seats swapped** (each
  bot starts again with 24). Higher total wins; equal totals are a draw.

## Screens

1. **Arena / live duel** — choose bot A, bot B and a seed; play, pause, step
   forward/back through all 60 orders with bids, winner, capacity and
   running score visible.
2. **Replay** — reopen any finished duel from its seed and step through
   every order; each order explains why it was won or lost. Seed and
   duel-log hash are shown large.
3. **Leaderboard** — round-robin of all built-in bots (each pair, both seat
   orders), wins/draws/losses, league points (3/1/0) and average score.
4. **Version comparison** — run version X and version Y against the same
   three opponents on the same seeds; see the total difference and every
   order where the result changed.
5. **Developer page** — the bot interface plus JSON export/import of a full
   duel log, with hash verification on import.

## Built-in bots (deterministic)

- **Sprint** — bids cost+1/+2 to win volume.
- **Marge** — bids for margin, ~65% of the way to the ceiling.
- **Taktik v1 / v2** — adapts to remaining capacity and orders left; v2
  prices spare capacity and defends late orders.
- **Zufall-fix** — seeded pseudo-random; same seed, same bids.

## Determinism

The same seed and the same two bots always produce exactly the same duel
log. The replay screen shows the seed and a short hash of the log; importing
an exported log re-verifies that hash, so a tampered log is rejected.

## Bot interface — how to add a bot

A bot is a JavaScript object with a `bid(view)` function that receives the
visible state and returns an integer bid or `null` to pass:

```js
export const myBot = {
  id: "my-bot", name: "MyBot", blurb: "Bids cost + 3 when it can.",
  bid(view) {
    // view = { seed, playing, seat, orderIndex, ordersLeft, size, ceiling,
    //          cost, capacityLeft, opponentCapacityLeft, score, opponentScore }
    if (view.capacityLeft < view.size) return null;
    const wanted = view.cost + 3;
    return wanted <= view.ceiling ? wanted : null;
  },
};
```

Append it to `builtinBots` in `game/src/bots.js` and it appears in every
screen, including the leaderboard.

## Layout

- `game/index.html` + `game/src/` — the app (`duel-engine.js`, `bots.js`,
  `leaderboard-and-compare.js`, `log-export-import.js`, `app.js`)
- `main.ts` — Node 22 entry program writing `game/`, `screenshots/` and
  `dossier.json` to `/output` (make.fun kit format)
- `test/engine.test.mjs` — `node test/engine.test.mjs` verifies rules,
  determinism, hash, leaderboard and comparison
- `screenshots/` — real captures of the running app

No third-party libraries are used. `vendor/makefun-game.ts` is make.fun's
dossier library from the competition kit, included unchanged.

MIT licensed — see [LICENSE](LICENSE).
