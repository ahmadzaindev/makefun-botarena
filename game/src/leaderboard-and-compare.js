// leaderboard-and-compare.js — round-robin leaderboard (each pair, both seat
// orders via the swapped second playing) and version comparison of bot X vs
// bot Y against the same three opponents on the same seeds.
import { runDuel } from "./duel-engine.js";

export const LEAGUE_SEEDS = [11, 42, 97];
export const COMPARE_SEEDS = [7, 42, 123];

export function runRoundRobinLeaderboard(bots, seeds = LEAGUE_SEEDS) {
  const table = new Map(bots.map((b) => [b.id, {
    bot: b, played: 0, wins: 0, draws: 0, losses: 0, leaguePoints: 0, scoreSum: 0,
  }]));
  const duels = [];
  for (let i = 0; i < bots.length; i++) {
    for (let j = i + 1; j < bots.length; j++) {
      for (const seed of seeds) {
        const log = runDuel(bots[i], bots[j], seed);
        duels.push(log);
        const a = table.get(bots[i].id), b = table.get(bots[j].id);
        a.played++; b.played++;
        a.scoreSum += log.totals[bots[i].id]; b.scoreSum += log.totals[bots[j].id];
        if (log.winner === "draw") { a.draws++; b.draws++; a.leaguePoints++; b.leaguePoints++; }
        else if (log.winner === bots[i].id) { a.wins++; b.losses++; a.leaguePoints += 3; }
        else { b.wins++; a.losses++; b.leaguePoints += 3; }
      }
    }
  }
  const rows = [...table.values()].map((r) => ({ ...r, avgScore: r.scoreSum / Math.max(1, r.played) }));
  rows.sort((x, y) => y.leaguePoints - x.leaguePoints || y.avgScore - x.avgScore);
  return { rows, duels, seeds };
}

export function compareBotVersions(botX, botY, opponents, seeds = COMPARE_SEEDS) {
  const perOpponent = [];
  const changedOrders = [];
  let totalX = 0, totalY = 0;
  for (const opponent of opponents) {
    let sumX = 0, sumY = 0;
    for (const seed of seeds) {
      const logX = runDuel(botX, opponent, seed);
      const logY = runDuel(botY, opponent, seed);
      sumX += logX.totals[botX.id]; sumY += logY.totals[botY.id];
      for (let p = 0; p < 2; p++) {
        for (let k = 0; k < logX.playings[p].length; k++) {
          const rx = logX.playings[p][k], ry = logY.playings[p][k];
          const xWon = rx.winner === botX.id, yWon = ry.winner === botY.id;
          const xProfit = xWon ? rx.profit : 0, yProfit = yWon ? ry.profit : 0;
          if (xWon !== yWon || xProfit !== yProfit) {
            changedOrders.push({
              opponent: opponent.name, seed, playing: p + 1, order: rx.index,
              size: rx.size, ceiling: rx.ceiling,
              xResult: xWon ? `won +${xProfit}` : "lost/passed",
              yResult: yWon ? `won +${yProfit}` : "lost/passed",
            });
          }
        }
      }
    }
    totalX += sumX; totalY += sumY;
    perOpponent.push({ opponent, sumX, sumY, diff: sumY - sumX });
  }
  return { botX, botY, opponents, seeds, perOpponent, totalX, totalY, diff: totalY - totalX, changedOrders };
}
