// log-export-import.js — JSON export and import of a full duel log, with
// hash verification so an imported replay proves it is the same duel.
import { verifyDuelLogHash } from "./duel-engine.js";

export function exportDuelLogJson(log) {
  return JSON.stringify(log, null, 2);
}

export function importDuelLogJson(text) {
  let log;
  try { log = JSON.parse(text); } catch { return { ok: false, error: "Not valid JSON." }; }
  if (!log || log.app !== "BotArena" || !Array.isArray(log.playings) || log.playings.length !== 2) {
    return { ok: false, error: "Not a BotArena duel log (needs app, seed, two playings)." };
  }
  if (!verifyDuelLogHash(log)) {
    return { ok: false, error: "Hash mismatch: this log was changed after the duel.", log };
  }
  return { ok: true, log };
}

export function downloadDuelLog(log) {
  const blob = new Blob([exportDuelLogJson(log)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `botarena-duel-seed-${log.seed}-${log.hash}.json`;
  a.click();
  URL.revokeObjectURL(url);
}
