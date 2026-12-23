import assert from "node:assert";
import { createOrdersFromSeed, runDuel, verifyDuelLogHash, isValidBid } from "../game/src/duel-engine.js";
import { builtinBots, botById } from "../game/src/bots.js";
import { runRoundRobinLeaderboard, compareBotVersions } from "../game/src/leaderboard-and-compare.js";
import { exportDuelLogJson, importDuelLogJson } from "../game/src/log-export-import.js";

// Orders: 30, size 1-5, ceiling 8-28, deterministic.
const o1 = createOrdersFromSeed(42), o2 = createOrdersFromSeed(42);
assert.deepEqual(o1, o2); assert.equal(o1.length, 30);
for (const o of o1) { assert.ok(o.size >= 1 && o.size <= 5); assert.ok(o.ceiling >= 8 && o.ceiling <= 28); assert.equal(o.cost, o.size * 3); }

// Bid validity edges.
assert.equal(isValidBid(10, { size: 3, ceiling: 20, cost: 9 }, 24), true);
assert.equal(isValidBid(9, { size: 3, ceiling: 20, cost: 9 }, 24), false, "at cost invalid");
assert.equal(isValidBid(21, { size: 3, ceiling: 20, cost: 9 }, 24), false, "above ceiling invalid");
assert.equal(isValidBid(10, { size: 3, ceiling: 20, cost: 9 }, 2), false, "no capacity invalid");
assert.equal(isValidBid(10.5, { size: 3, ceiling: 20, cost: 9 }, 24), false, "non-integer invalid");
assert.equal(isValidBid(null, { size: 3, ceiling: 20, cost: 9 }, 24), false, "pass invalid");

// Duel determinism + hash + seat swap + capacity/score accounting.
for (const a of builtinBots) for (const b of builtinBots) {
  if (a.id === b.id) continue;
  const d1 = runDuel(a, b, 42), d2 = runDuel(a, b, 42);
  assert.deepEqual(d1, d2, `deterministic ${a.id} vs ${b.id}`);
  assert.ok(verifyDuelLogHash(d1));
  assert.equal(d1.playings[0].length, 30); assert.equal(d1.playings[1].length, 30);
  assert.equal(d1.playings[0][0].seatA, a.id); assert.equal(d1.playings[1][0].seatA, b.id, "seats swapped");
  for (const rows of d1.playings) {
    let capA = 24, capB = 24, sA = 0, sB = 0;
    for (const r of rows) {
      if (r.winnerSeat === "A") { capA -= r.size; sA += r.bidA - r.cost; assert.equal(r.profit, r.bidA - r.cost); }
      if (r.winnerSeat === "B") { capB -= r.size; sB += r.bidB - r.cost; assert.equal(r.profit, r.bidB - r.cost); }
      if (!r.winnerSeat) assert.equal(r.profit, 0);
      assert.equal(r.capacityA, capA); assert.equal(r.capacityB, capB);
      assert.equal(r.scoreA, sA); assert.equal(r.scoreB, sB);
      assert.ok(capA >= 0 && capB >= 0);
      if (r.validA && r.validB && r.bidA === r.bidB) assert.equal(r.winnerSeat, "A", "tie -> Seat A");
      if (r.validA && r.validB && r.bidA !== r.bidB) assert.equal(r.winnerSeat, r.bidA < r.bidB ? "A" : "B");
    }
  }
  assert.equal(d1.totals[a.id] + d1.totals[b.id],
    d1.playings.flat().reduce((s, r) => s + r.profit, 0));
}

// Different seed (almost surely) different hash; tamper detection.
assert.notEqual(runDuel(botById("sprint"), botById("marge"), 1).hash,
  runDuel(botById("sprint"), botById("marge"), 2).hash);
const log = runDuel(botById("taktik-v2"), botById("sprint"), 42);
const roundTrip = importDuelLogJson(exportDuelLogJson(log));
assert.ok(roundTrip.ok); assert.deepEqual(roundTrip.log, log);
const tampered = JSON.parse(exportDuelLogJson(log)); tampered.totals[log.botX] += 5;
assert.equal(importDuelLogJson(JSON.stringify(tampered)).ok, false);
assert.equal(importDuelLogJson("nope").ok, false);

// Leaderboard + compare sanity.
const lb = runRoundRobinLeaderboard(builtinBots);
assert.equal(lb.rows.length, builtinBots.length);
for (const r of lb.rows) assert.equal(r.wins + r.draws + r.losses, r.played);
assert.equal(lb.rows.reduce((s, r) => s + r.played, 0), 10 * 3 * 2);
const cmp = compareBotVersions(botById("taktik-v1"), botById("taktik-v2"),
  [botById("sprint"), botById("marge"), botById("zufall-fix")]);
assert.equal(cmp.perOpponent.length, 3);
assert.equal(cmp.diff, cmp.totalY - cmp.totalX);
console.log("ALL TESTS PASS");
console.log("seed42 taktik-v2 vs sprint totals", log.totals, "hash", log.hash, "winner", log.winner);
console.log("leaderboard", lb.rows.map((r) => `${r.bot.name}:${r.leaguePoints}pts avg${r.avgScore.toFixed(1)}`).join(" | "));
console.log("compare v1->v2 diff", cmp.diff, "changedOrders", cmp.changedOrders.length);
