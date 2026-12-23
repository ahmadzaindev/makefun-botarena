// duel-engine.js — deterministic sealed-bid duel engine for BotArena.
// Rules (exact): 30 orders, size 1-5, ceiling 8-28, each bot starts each
// playing with 24 capacity, cost 3/unit, bid must be an integer above cost
// and at or below the ceiling with enough capacity, lowest valid bid wins,
// equal bids go to Seat A (fixed seat priority), winner spends capacity and
// earns bid - cost, the same orders are played twice with seats swapped.
export const ORDERS_PER_DUEL = 30;
export const START_CAPACITY = 24;
export const COST_PER_UNIT = 3;
export const SEAT_PRIORITY = "Seat A wins equal bids (fixed priority)";

export function seededRandom(seed) {
  let a = (Number(seed) >>> 0) || 1;
  return function nextRandom() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createOrdersFromSeed(seed) {
  const rand = seededRandom(seed);
  const orders = [];
  for (let i = 0; i < ORDERS_PER_DUEL; i++) {
    const size = 1 + Math.floor(rand() * 5);
    const ceiling = 8 + Math.floor(rand() * 21);
    orders.push({ index: i + 1, size, ceiling, cost: size * COST_PER_UNIT });
  }
  return orders;
}

export function isValidBid(bid, order, capacityLeft) {
  return Number.isInteger(bid) && bid > order.cost && bid <= order.ceiling && capacityLeft >= order.size;
}

function playOnePlaying(orders, seatABot, seatBBot, seed, playing) {
  const state = {
    A: { bot: seatABot, capacity: START_CAPACITY, score: 0, won: 0 },
    B: { bot: seatBBot, capacity: START_CAPACITY, score: 0, won: 0 },
  };
  const rows = [];
  for (const order of orders) {
    const ordersLeft = ORDERS_PER_DUEL - order.index;
    const view = (seat) => ({
      seed, playing, seat, orderIndex: order.index, ordersLeft,
      size: order.size, ceiling: order.ceiling, cost: order.cost,
      capacityLeft: state[seat].capacity,
      opponentCapacityLeft: state[seat === "A" ? "B" : "A"].capacity,
      score: state[seat].score,
      opponentScore: state[seat === "A" ? "B" : "A"].score,
    });
    const bidA = seatABot.bid(view("A"));
    const bidB = seatBBot.bid(view("B"));
    const validA = isValidBid(bidA, order, state.A.capacity);
    const validB = isValidBid(bidB, order, state.B.capacity);
    let winnerSeat = null, reason = "";
    if (validA && validB) {
      if (bidA < bidB) { winnerSeat = "A"; reason = `Lowest valid bid wins: ${bidA} < ${bidB}.`; }
      else if (bidB < bidA) { winnerSeat = "B"; reason = `Lowest valid bid wins: ${bidB} < ${bidA}.`; }
      else { winnerSeat = "A"; reason = `Equal bids at ${bidA}: fixed Seat A priority decides.`; }
    } else if (validA) { winnerSeat = "A"; reason = "Only Seat A made a valid bid."; }
    else if (validB) { winnerSeat = "B"; reason = "Only Seat B made a valid bid."; }
    else reason = "No valid bid (pass, at/below cost, above ceiling, or no capacity): order goes to nobody.";
    let profit = 0;
    if (winnerSeat) {
      const w = state[winnerSeat];
      const winningBid = winnerSeat === "A" ? bidA : bidB;
      profit = winningBid - order.cost;
      w.capacity -= order.size; w.score += profit; w.won += 1;
    }
    rows.push({
      playing, index: order.index, size: order.size, ceiling: order.ceiling, cost: order.cost,
      seatA: seatABot.id, seatB: seatBBot.id,
      bidA: Number.isInteger(bidA) ? bidA : null, bidB: Number.isInteger(bidB) ? bidB : null,
      validA, validB, winnerSeat,
      winner: winnerSeat ? state[winnerSeat].bot.id : null,
      profit, reason,
      capacityA: state.A.capacity, capacityB: state.B.capacity,
      scoreA: state.A.score, scoreB: state.B.score,
    });
  }
  return { rows, scoreA: state.A.score, scoreB: state.B.score, wonA: state.A.won, wonB: state.B.won };
}

export function hashDuelLog(log) {
  const text = JSON.stringify(log);
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return ((h2 >>> 0).toString(16).padStart(8, "0") + (h1 >>> 0).toString(16).padStart(8, "0")).slice(0, 12);
}

export function runDuel(botX, botY, seed) {
  const orders = createOrdersFromSeed(seed);
  const first = playOnePlaying(orders, botX, botY, seed, 1);
  const second = playOnePlaying(orders, botY, botX, seed, 2);
  const totalX = first.scoreA + second.scoreB;
  const totalY = first.scoreB + second.scoreA;
  const log = {
    app: "BotArena", version: 1, seed: Number(seed),
    botX: botX.id, botY: botY.id, seatPriority: SEAT_PRIORITY,
    rules: { orders: ORDERS_PER_DUEL, startCapacity: START_CAPACITY, costPerUnit: COST_PER_UNIT },
    orders, playings: [first.rows, second.rows],
    totals: { [botX.id]: totalX, [botY.id]: totalY },
    winner: totalX > totalY ? botX.id : totalY > totalX ? botY.id : "draw",
  };
  log.hash = hashDuelLog({ ...log });
  return log;
}

export function verifyDuelLogHash(log) {
  if (!log || typeof log !== "object" || !log.hash) return false;
  const { hash, ...rest } = log;
  return hashDuelLog(rest) === hash;
}
