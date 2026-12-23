// bots.js — the BotArena bot interface and the built-in deterministic bots.
// A bot is { id, name, blurb, bid(view) } where bid returns an integer bid
// or null to pass. view = { seed, playing, seat, orderIndex, ordersLeft,
// size, ceiling, cost, capacityLeft, opponentCapacityLeft, score,
// opponentScore }. Bots see only their own visible state, never the rival bid.
import { seededRandom } from "./duel-engine.js";

function clampBid(view, wanted) {
  if (view.capacityLeft < view.size) return null;
  if (view.ceiling <= view.cost) return null;
  return Math.max(view.cost + 1, Math.min(view.ceiling, Math.round(wanted)));
}

export const sprintBot = {
  id: "sprint", name: "Sprint", color: "#ffcf4d",
  blurb: "Bids cost+1 or cost+2 to win volume before capacity runs out.",
  bid(view) { return clampBid(view, view.cost + (view.size >= 4 ? 2 : 1)); },
};

export const margeBot = {
  id: "marge", name: "Marge", color: "#5ee1a0",
  blurb: "Bids for margin: about 65% of the way from cost to the ceiling.",
  bid(view) { return clampBid(view, view.cost + (view.ceiling - view.cost) * 0.65); },
};

export const taktikV1Bot = {
  id: "taktik-v1", name: "Taktik v1", color: "#6ab8ff",
  blurb: "Adapts to remaining capacity and orders left; skips thin orders early.",
  bid(view) {
    const headroom = view.ceiling - view.cost;
    if (headroom < 3 && view.ordersLeft > 8) return null;
    const scarcity = view.capacityLeft / Math.max(1, view.ordersLeft);
    const share = scarcity < 0.8 ? 0.55 : scarcity < 1.4 ? 0.35 : 0.2;
    return clampBid(view, view.cost + headroom * share);
  },
};

export const taktikV2Bot = {
  id: "taktik-v2", name: "Taktik v2", color: "#c792ff",
  blurb: "v2: prices capacity per remaining order, defends late, spends spare capacity at the end.",
  bid(view) {
    const headroom = view.ceiling - view.cost;
    if (headroom < 2) return null;
    const ordersLeft = Math.max(1, view.ordersLeft);
    const spare = view.capacityLeft - ordersLeft * 1.2;
    let share;
    if (view.ordersLeft <= 4 && view.capacityLeft >= view.size) share = 0.08;
    else if (spare > 6) share = 0.18;
    else if (spare > 0) share = 0.32;
    else share = 0.52;
    if (view.opponentCapacityLeft < view.size) share = Math.min(0.85, share + 0.35);
    if (headroom >= 10 && view.ordersLeft > 6) share += 0.08;
    return clampBid(view, view.cost + headroom * share);
  },
};

export const zufallFixBot = {
  id: "zufall-fix", name: "Zufall-fix", color: "#ff8fb2",
  blurb: "Seeded pseudo-random bids: same seed, same bids, every time.",
  bid(view) {
    const rand = seededRandom(view.seed * 7919 + view.playing * 104729 + view.orderIndex * 1299709 + (view.seat === "A" ? 17 : 31));
    if (rand() < 0.12) return null;
    return clampBid(view, view.cost + 1 + rand() * Math.max(1, view.ceiling - view.cost - 1));
  },
};

export const builtinBots = [sprintBot, margeBot, taktikV1Bot, taktikV2Bot, zufallFixBot];
export function botById(id) { return builtinBots.find((b) => b.id === id) || builtinBots[0]; }
