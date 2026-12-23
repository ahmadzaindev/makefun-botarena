// app.js — BotArena screens: arena live duel, replay, leaderboard,
// version comparison and developer page, all driven by duel-engine.js.
import { runDuel, SEAT_PRIORITY } from "./duel-engine.js";
import { builtinBots, botById } from "./bots.js";
import { runRoundRobinLeaderboard, compareBotVersions } from "./leaderboard-and-compare.js";
import { exportDuelLogJson, importDuelLogJson, downloadDuelLog } from "./log-export-import.js";

const screenEl = document.getElementById("screen");
const params = new URLSearchParams(location.search);
const state = {
  screen: params.get("shot") || "arena",
  botA: params.get("a") || "taktik-v2",
  botB: params.get("b") || "sprint",
  seed: Number(params.get("seed") || 42),
  step: Number(params.get("step") || 17), // flat step 0..60 across both playings
  playing: false, timer: null,
  compareX: "taktik-v1", compareY: "taktik-v2",
  imported: null, importMsg: "",
};
let duel = runDuel(botById(state.botA), botById(state.botB), state.seed);

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const botOptions = (sel) => builtinBots.map((b) => `<option value="${b.id}"${b.id === sel ? " selected" : ""}>${esc(b.name)}</option>`).join("");
const flatRows = () => [...duel.playings[0], ...duel.playings[1]];
const nameOf = (id) => (id === "draw" ? "Draw" : botById(id).name);

function seedHashBanner() {
  return `<div class="seedhash"><div><div class="k">Seed</div><div class="v">${duel.seed}</div></div>
  <div><div class="k">Duel-log hash</div><div class="v hash">${duel.hash}</div></div>
  <div><div class="k">Seat priority</div><div class="v" style="font-size:30px;padding-top:12px">Seat A wins ties</div></div></div>`;
}

function botCard(bot, score, capacity, seatLabel) {
  return `<div class="botcard"><h3 style="color:${bot.color}">${esc(bot.name)}</h3>
  <div class="blurb">${esc(bot.blurb)}</div>
  <div>${seatLabel} · score</div><div class="big">${score}</div>
  <div>capacity left: <b>${capacity} / 24</b></div>
  <div class="capbar"><i style="width:${(capacity / 24) * 100}%;background:${bot.color}"></i></div></div>`;
}

function duelView(title) {
  const rows = flatRows();
  const step = Math.max(0, Math.min(60, state.step));
  const cur = rows[Math.max(0, Math.min(step, 60) - 1)];
  const done = step >= 60;
  const shown = rows.slice(0, step);
  // Running totals per bot (not per seat) up to current step.
  let scoreX = 0, scoreY = 0;
  for (const r of shown) { if (r.winner === duel.botX) scoreX += r.profit; if (r.winner === duel.botY) scoreY += r.profit; }
  const capOf = (botId) => {
    const last = [...shown].reverse().find((r) => r.seatA === botId || r.seatB === botId);
    if (!last) return 24;
    return last.seatA === botId ? last.capacityA : last.capacityB;
  };
  const tableRows = rows.map((r, i) => {
    const cls = i === step - 1 ? "cur" : i >= step ? "dim" : "";
    const bid = (v, ok) => (v === null ? "pass" : ok ? v : `${v} ✗`);
    return `<tr class="${cls}"><td>P${r.playing} #${r.index}</td><td>${r.size}</td><td>${r.ceiling}</td><td>${r.cost}</td>
    <td>${esc(nameOf(r.seatA))}: ${bid(r.bidA, r.validA)}</td><td>${esc(nameOf(r.seatB))}: ${bid(r.bidB, r.validB)}</td>
    <td class="${r.winner ? "win" : ""}">${r.winner ? esc(nameOf(r.winner)) + " +" + r.profit : "nobody"}</td>
    <td>${r.capacityA} / ${r.capacityB}</td><td>${r.scoreA} : ${r.scoreB}</td></tr>`;
  }).join("");
  return `<div class="panel"><h2>${title}</h2>${seedHashBanner()}
  <div class="controls">
    <div class="field"><label>Bot A</label><select id="botA">${botOptions(state.botA)}</select></div>
    <div class="field"><label>Bot B</label><select id="botB">${botOptions(state.botB)}</select></div>
    <div class="field"><label>Seed</label><input id="seed" type="number" value="${state.seed}"></div>
    <button class="btn primary" id="newDuel">New duel</button>
    <button class="btn" id="playBtn">${state.playing ? "⏸ Pause" : "▶ Play"}</button>
    <button class="btn" id="backBtn">◀ Step back</button>
    <button class="btn" id="fwdBtn">Step forward ▶</button>
    <button class="btn" id="endBtn">Finish ⏭</button>
  </div>
  <input type="range" id="scrub" min="0" max="60" value="${step}">
  <div class="versus">${botCard(botById(duel.botX), scoreX, capOf(duel.botX), "Bot A")}
  <div class="vs">${done ? (duel.winner === "draw" ? "DRAW" : esc(nameOf(duel.winner)) + " WINS") : "VS"}<div style="font-size:16px;color:var(--mut)">order ${Math.min(step, 60)} / 60<br>(30 × 2 playings)</div></div>
  ${botCard(botById(duel.botY), scoreY, capOf(duel.botY), "Bot B")}</div>
  ${done ? `<div class="why">Final: ${esc(nameOf(duel.botX))} ${duel.totals[duel.botX]} — ${duel.totals[duel.botY]} ${esc(nameOf(duel.botY))}. ${duel.winner === "draw" ? "Equal totals: draw." : esc(nameOf(duel.winner)) + " wins the duel."} Replay it any time from seed ${duel.seed}; the log hash must read ${duel.hash}.</div>`
    : `<div class="order-now"><span>Playing <b>${cur.playing}</b> · Order <b>#${cur.index}</b></span><span>size <b>${cur.size}</b></span><span>ceiling <b>${cur.ceiling}</b></span><span>cost <b>${cur.cost}</b></span><span>${esc(nameOf(cur.seatA))} (Seat A) bids <b>${cur.bidA ?? "pass"}</b></span><span>${esc(nameOf(cur.seatB))} (Seat B) bids <b>${cur.bidB ?? "pass"}</b></span></div>
  <div class="why">Why: ${esc(cur.reason)}${cur.winner ? ` ${esc(nameOf(cur.winner))} earns +${cur.profit} and spends ${cur.size} capacity.` : ""}</div>`}
  <table><tr><th>Order</th><th>Size</th><th>Ceiling</th><th>Cost</th><th>Seat A bid</th><th>Seat B bid</th><th>Winner</th><th>Capacity A/B</th><th>Score A:B</th></tr>${tableRows}</table></div>`;
}

function leaderboardView() {
  const { rows, seeds } = runRoundRobinLeaderboard(builtinBots);
  const medals = ["🥇", "🥈", "🥉", "4.", "5."];
  return `<div class="panel"><h2>Leaderboard — round-robin, each pair both seat orders</h2>
  <p class="rules">Every pair duels on seeds ${seeds.join(", ")}; each duel is the same 30 orders played twice with seats swapped. League points: 3 per win, 1 per draw.</p>
  <table><tr><th>Bot</th><th>Played</th><th>Wins</th><th>Draws</th><th>Losses</th><th>League points</th><th>Average score</th></tr>
  ${rows.map((r, i) => `<tr><td class="medal">${medals[i]} <b style="color:${r.bot.color}">${esc(r.bot.name)}</b></td><td>${r.played}</td><td>${r.wins}</td><td>${r.draws}</td><td>${r.losses}</td><td><b>${r.leaguePoints}</b></td><td>${r.avgScore.toFixed(1)}</td></tr>`).join("")}</table>
  <p class="rules">Deterministic: re-running this page always produces this table. ${esc(SEAT_PRIORITY)}.</p></div>`;
}

function compareView() {
  const opponents = builtinBots.filter((b) => b.id !== state.compareX && b.id !== state.compareY).slice(0, 3);
  const cmp = compareBotVersions(botById(state.compareX), botById(state.compareY), opponents);
  const sign = (n) => (n > 0 ? `+${n}` : `${n}`);
  return `<div class="panel"><h2>Version comparison — same opponents, same seeds</h2>
  <div class="controls"><div class="field"><label>Version X</label><select id="cmpX">${botOptions(state.compareX)}</select></div>
  <div class="field"><label>Version Y</label><select id="cmpY">${botOptions(state.compareY)}</select></div></div>
  <p class="rules">Both versions face ${opponents.map((o) => esc(o.name)).join(", ")} on seeds ${cmp.seeds.join(", ")} (each duel = 30 orders × 2 seat-swapped playings).</p>
  <table><tr><th>Opponent</th><th>${esc(cmp.botX.name)} total</th><th>${esc(cmp.botY.name)} total</th><th>Difference (Y − X)</th></tr>
  ${cmp.perOpponent.map((r) => `<tr><td>${esc(r.opponent.name)}</td><td>${r.sumX}</td><td>${r.sumY}</td><td class="${r.diff >= 0 ? "diffpos" : "diffneg"}">${sign(r.diff)}</td></tr>`).join("")}
  <tr><td><b>All opponents</b></td><td><b>${cmp.totalX}</b></td><td><b>${cmp.totalY}</b></td><td class="${cmp.diff >= 0 ? "diffpos" : "diffneg"}"><b>${sign(cmp.diff)}</b></td></tr></table>
  <h2 style="margin-top:18px">Orders where the result changed (${cmp.changedOrders.length})</h2>
  <table><tr><th>Opponent</th><th>Seed</th><th>Playing</th><th>Order</th><th>Size</th><th>Ceiling</th><th>${esc(cmp.botX.name)}</th><th>${esc(cmp.botY.name)}</th></tr>
  ${cmp.changedOrders.slice(0, 24).map((c) => `<tr><td>${esc(c.opponent)}</td><td>${c.seed}</td><td>${c.playing}</td><td>#${c.order}</td><td>${c.size}</td><td>${c.ceiling}</td><td>${esc(c.xResult)}</td><td>${esc(c.yResult)}</td></tr>`).join("")}</table></div>`;
}

function developerView() {
  return `<div class="panel"><h2>Developer page — bot interface &amp; duel-log JSON</h2>
  <p class="rules">A bot is a JavaScript object with a <b>bid(view)</b> function. It receives only the visible state and returns an integer bid or <b>null</b> to pass. Add a bot by appending it to <b>builtinBots</b> in <b>game/src/bots.js</b>.</p>
  <pre>// view = { seed, playing, seat, orderIndex, ordersLeft, size, ceiling,
//          cost, capacityLeft, opponentCapacityLeft, score, opponentScore }
export const myBot = {
  id: "my-bot", name: "MyBot", blurb: "Bids cost + 3 when it can.",
  bid(view) {
    if (view.capacityLeft &lt; view.size) return null; // pass: no capacity
    const wanted = view.cost + 3;                    // must beat cost (3/unit)
    return wanted &lt;= view.ceiling ? wanted : null;  // never above ceiling
  },
};</pre>
  ${seedHashBanner()}
  <div class="controls"><button class="btn primary" id="exportBtn">Export duel log JSON</button>
  <button class="btn" id="copyBtn">Copy JSON</button></div>
  <label style="margin-top:12px">Exported log (seed ${duel.seed}, hash ${duel.hash})</label>
  <textarea id="logText">${esc(exportDuelLogJson(duel))}</textarea>
  <label style="margin-top:12px">Import a duel log — paste JSON, hash is verified before replay</label>
  <textarea id="importText" placeholder="Paste a BotArena duel log JSON here"></textarea>
  <div class="controls" style="margin-top:10px"><button class="btn primary" id="importBtn">Import &amp; verify hash</button>
  <span id="importMsg">${esc(state.importMsg)}</span></div></div>`;
}

function render() {
  document.querySelectorAll("#tabs button").forEach((b) => b.classList.toggle("on", b.dataset.screen === state.screen));
  if (state.screen === "arena") screenEl.innerHTML = duelView("Arena — live duel, order by order");
  else if (state.screen === "replay") screenEl.innerHTML = duelView("Replay — reopened from its seed, step every order");
  else if (state.screen === "leaderboard") screenEl.innerHTML = leaderboardView();
  else if (state.screen === "compare") screenEl.innerHTML = compareView();
  else screenEl.innerHTML = developerView();
  bind();
}

function stopTimer() { state.playing = false; if (state.timer) clearInterval(state.timer); state.timer = null; }

function bind() {
  const $ = (id) => document.getElementById(id);
  if ($("newDuel")) $("newDuel").onclick = () => {
    state.botA = $("botA").value; state.botB = $("botB").value; state.seed = Number($("seed").value) || 0;
    duel = runDuel(botById(state.botA), botById(state.botB), state.seed); state.step = 0; stopTimer(); render();
  };
  if ($("fwdBtn")) $("fwdBtn").onclick = () => { state.step = Math.min(60, state.step + 1); render(); };
  if ($("backBtn")) $("backBtn").onclick = () => { state.step = Math.max(0, state.step - 1); render(); };
  if ($("endBtn")) $("endBtn").onclick = () => { state.step = 60; stopTimer(); render(); };
  if ($("scrub")) $("scrub").oninput = (e) => { state.step = Number(e.target.value); render(); };
  if ($("playBtn")) $("playBtn").onclick = () => {
    if (state.playing) { stopTimer(); render(); return; }
    state.playing = true; render();
    state.timer = setInterval(() => {
      state.step = Math.min(60, state.step + 1);
      if (state.step >= 60) stopTimer();
      render();
    }, 650);
  };
  if ($("cmpX")) $("cmpX").onchange = (e) => { state.compareX = e.target.value; render(); };
  if ($("cmpY")) $("cmpY").onchange = (e) => { state.compareY = e.target.value; render(); };
  if ($("exportBtn")) $("exportBtn").onclick = () => downloadDuelLog(duel);
  if ($("copyBtn")) $("copyBtn").onclick = () => navigator.clipboard && navigator.clipboard.writeText(exportDuelLogJson(duel));
  if ($("importBtn")) $("importBtn").onclick = () => {
    const res = importDuelLogJson($("importText").value);
    if (res.ok) {
      duel = res.log; state.botA = duel.botX; state.botB = duel.botY; state.seed = duel.seed; state.step = 60;
      state.importMsg = `✓ Hash verified (${duel.hash}). Loaded replay seed ${duel.seed}.`;
      state.screen = "replay";
    } else state.importMsg = "✗ " + res.error;
    render();
  };
}

document.querySelectorAll("#tabs button").forEach((b) => {
  b.onclick = () => { state.screen = b.dataset.screen; stopTimer(); render(); };
});
render();
