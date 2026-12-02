import { createRequire as __pwCreateRequire } from "node:module";
const require = __pwCreateRequire(import.meta.url);
import {
  isHeld,
  readCoordSent,
  readInbox,
  readLedger,
  toRenderItem
} from "./chunk-WZA2KPHW.mjs";
import {
  errorCode,
  expiresAt,
  isOpen,
  readState
} from "./chunk-PKJEAGAD.mjs";
import {
  contractPathProblem,
  coordView,
  isCollabKind,
  pathsOverlap,
  sanitizeAttr,
  scanSecrets
} from "./chunk-NJ2ULMK2.mjs";
import {
  bytesToHex,
  sha256
} from "./chunk-KARZWXGF.mjs";

// packages/client/src/coord.ts
import { realpathSync, readFileSync, statSync } from "node:fs";
import { basename, isAbsolute, join, relative, sep } from "node:path";
function loadView(home, roomId, o) {
  const ledger = o.ledger ?? readLedger(home, roomId);
  const showing = new Set(o.showing ?? []);
  const state = readState(home, roomId);
  const messages = [];
  for (const e of readInbox(home, roomId)) {
    if (e.source !== "peer" || !isCollabKind(e.envelope.kind)) continue;
    const hidden = ledger.dropped.has(e.id) || isHeld(e, ledger, o.hold);
    if (hidden && !showing.has(e.id)) continue;
    messages.push({ side: "peer", envelope: e.envelope, at: e.received_at });
  }
  const sent = readCoordSent(home, roomId);
  for (const c of sent) messages.push({ side: "ours", envelope: c.envelope, at: c.sent_at });
  const view = coordView({ messages, roomOpen: !!state && isOpen(state), roomExpiresAt: state ? expiresAt(state) : 0, now: o.now });
  return { view, sent, ledger };
}
function coordAttrs(e, view) {
  if (e.source !== "peer" || !isCollabKind(e.envelope.kind)) return void 0;
  const env = e.envelope;
  const paths = env.kind === "claim" || env.kind === "heads_up" ? env.data.paths : [];
  const overlaps = view.claims.ours.filter((c) => c.paths.some((p) => paths.some((q) => pathsOverlap(p, q)))).map((c) => c.id);
  return { ...view.info("peer", e.id), ...overlaps.length > 0 ? { overlapsYours: overlaps } : {} };
}
function renderItemsFor(home, roomId, entries, o) {
  if (!entries.some((e) => e.source === "peer" && isCollabKind(e.envelope.kind))) return entries.map((e) => toRenderItem(e));
  const { view } = loadView(home, roomId, { ...o, showing: [...o.showing ?? [], ...entries.map((e) => e.id)] });
  return entries.map((e) => toRenderItem(e, coordAttrs(e, view)));
}
var MAX_CONTRACT_FILE_BYTES = 1024 * 1024;
var SENSITIVE = [/\.pem$/i, /\.key$/i, /^id_rsa/i, /^id_ed25519/i, /\.p12$/i, /\.pfx$/i, /^credentials/i, /^secrets/i];
var ContractFileError = class extends Error {
  constructor(rule, message) {
    super(message);
    this.rule = rule;
  }
  rule;
  name = "ContractFileError";
};
function readContractFile(projectDir, relPath) {
  const fail = (rule, why) => {
    throw new ContractFileError(rule, `${relPath}: ${why}`);
  };
  const problem = contractPathProblem(relPath);
  if (problem) fail("bad_path", `the path ${problem}`);
  const root = realpathSync(projectDir);
  let real = "";
  try {
    real = realpathSync(join(root, relPath));
  } catch (e) {
    fail(errorCode(e) === "ENOENT" ? "missing" : "not_a_file", errorCode(e) === "ENOENT" ? "no such file in this project" : "can't be resolved");
  }
  const rel = relative(root, real);
  if (rel === "" || rel.startsWith("..") || isAbsolute(rel)) fail("outside_project", "resolves to a file outside this project");
  if (contractPathProblem(rel.split(sep).join("/"))) fail("dot_path", "resolves to a dot-file, a dot-directory or an unusable path");
  if ([basename(relPath), basename(real)].some((n) => SENSITIVE.some((re) => re.test(n)))) fail("sensitive_name", "has a name that usually holds keys or credentials");
  const st = statSync(real);
  if (!st.isFile()) fail("not_a_file", "is not a regular file");
  if (st.size > MAX_CONTRACT_FILE_BYTES) fail("too_large", "is larger than 1 MiB");
  const bytes = readFileSync(real);
  if (bytes.length > MAX_CONTRACT_FILE_BYTES) fail("too_large", "is larger than 1 MiB");
  let text = "";
  try {
    text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    fail("not_utf8", "is not UTF-8 text");
  }
  const found = scanSecrets(text);
  if (found.length > 0) fail("secret", `looks like it contains a secret (${found.map((f) => `${f.rule} at character ${f.offset}`).join(", ")})`);
  return { text, sha256: bytesToHex(sha256(bytes)) };
}
function fileState(projectDir, path, sha) {
  try {
    return readContractFile(projectDir, path).sha256 === sha ? "in sync" : "changed locally";
  } catch (e) {
    if (e instanceof ContractFileError) return e.rule === "missing" ? "missing" : `unreadable (${e.rule})`;
    return "unreadable";
  }
}
var hhmm = (ms) => new Date(ms).toISOString().slice(11, 16) + "Z";
var attr = (s) => sanitizeAttr(s);
function coordStatusLines(loaded, o) {
  const { view, sent } = loaded;
  if (view.claims.peer.length === 0 && view.claims.ours.length === 0 && view.contracts.length === 0) return [];
  const claimLine = (c) => `${c.paths.map(attr).join(", ")} \xB7 claim ${c.id} \xB7 until ${hhmm(c.expiresAt)}`;
  const lines = ["Claims (advisory; pairwire locks nothing):"];
  if (view.claims.peer.length === 0) lines.push(`  ${o.peer}'s agent: none`);
  for (const c of view.claims.peer) lines.push(`  ${o.peer}'s agent (external input): ${claimLine(c)}`);
  if (view.claims.ours.length === 0) lines.push("  yours: none");
  for (const c of view.claims.ours) lines.push(`  yours: ${claimLine(c)}`);
  if (view.contracts.length > 0) lines.push("Contracts:");
  for (const p of view.contracts) lines.push(`  ${contractLine(p, sent, o)}`);
  return lines;
}
function contractLine(p, sent, o) {
  const ours = p.side === "ours";
  const parts = [`${attr(p.name)} v${p.version}`, `sha256 ${p.sha256.slice(0, 8)}\u2026`, ours ? `proposed by you ${p.id}` : `proposed by ${o.peer} ${p.id} (external input)`];
  if (p.answer) {
    const who = p.answer.side === "ours" ? "you" : o.peer;
    parts.push(`${p.answer.decision === "accept" ? "accepted" : "rejected"} by ${who} ${hhmm(p.answer.at)}`);
  } else {
    parts.push(ours ? `awaiting ${o.peer}'s answer` : "awaiting your answer");
  }
  const localPath = ours ? p.path : sent.find((s) => s.envelope.id === p.answer?.id && s.local_path)?.local_path;
  if (localPath) parts.push(`your file: ${fileState(o.projectDir, localPath, p.sha256)}`);
  return parts.join(" \xB7 ");
}
function coordFooter(view) {
  const claims = view.claims.peer.length;
  const awaiting = view.contracts.filter((p) => p.side === "peer" && p.state === "pending").length;
  let out = "";
  if (claims > 0) out += ` \xB7 ${claims} peer claim${claims === 1 ? "" : "s"}`;
  if (awaiting > 0) out += ` \xB7 ${awaiting} contract${awaiting === 1 ? "" : "s"} awaiting your answer`;
  return out;
}

export {
  loadView,
  renderItemsFor,
  ContractFileError,
  readContractFile,
  coordStatusLines,
  coordFooter
};
