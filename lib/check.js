import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { filterPaths, readFiles, toFile } from "../src/files.js";
import { RULES } from "../src/rules.js";
import { scanFiles } from "../src/scan.js";

// "check": only the findings your changes add, compared with the last commit (or --base). Reads git and the files on
// disk, writes nothing in the working tree and makes no network calls. With --hook it answers an AI coding tool in the
// tool's own format, so the assistant sees a new finding before it says it is done.

const RANK = { risk: 0, warn: 1, info: 2 };
const MAX_LISTED = 10;

function git(cwd, args, input) {
  return execFileSync("git", ["-c", "core.fsmonitor=false", "-c", "core.quotepath=false", ...args], {
    cwd, input, stdio: ["pipe", "pipe", "ignore"], maxBuffer: 512 * 1024 * 1024, timeout: 20_000,
    env: { ...process.env, GIT_OPTIONAL_LOCKS: "0" }, // never hold a lock the developer's own git command is waiting for
  });
}
const gitText = (cwd, args) => { try { return git(cwd, args).toString("utf8").trim(); } catch { return null; } };
const nulList = (buf) => buf.toString("utf8").split("\0").filter(Boolean);

/** The folder to check: the nearest one with a privacy.yaml, else the top of the repository. Null outside git. */
export function findRoot(start) {
  if (!start || !existsSync(start)) return null;
  const top = gitText(start, ["rev-parse", "--show-toplevel"]);
  if (!top) return null;
  const up = gitText(start, ["rev-parse", "--show-cdup"]) || "";
  const stop = path.resolve(start, up);
  for (let d = path.resolve(start); ; d = path.dirname(d)) {
    if (existsSync(path.join(d, "privacy.yaml"))) return d;
    if (d === stop || d === path.dirname(d)) return stop;
  }
}

/** The commit a ref points to, or null (no such ref, or a repository without commits). */
export const commitOf = (root, ref) => gitText(root, ["rev-parse", "--verify", "--quiet", "--end-of-options", `${ref}^{commit}`]) || null;

/** The files on disk and the same files as they were in the commit. base null: a repository with no commits yet. */
export function readBoth(root, base) {
  const list = filterPaths([...new Set(nulList(git(root, ["ls-files", "-co", "--exclude-standard", "-z"])))]);
  const changed = new Set(base ? nulList(git(root, ["diff", "--name-only", "--no-renames", "--no-ext-diff", "--relative", "-z", base])) : list);
  for (const p of nulList(git(root, ["ls-files", "-o", "--exclude-standard", "-z"]))) changed.add(p);
  const relevant = filterPaths([...changed]);
  if (!relevant.length) return { changed: 0, now: [], then: [] };
  const now = readFiles(root, list);
  const then = now.filter((x) => !changed.has(x.path)).map(({ path: p, text, lines }) => ({ path: p, text, lines }));
  if (base) then.push(...readAt(root, base, relevant));
  // Same order as on disk: some findings point at the first file that matches.
  const byPath = (a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
  return { changed: relevant.length, now: now.sort(byPath), then: then.sort(byPath) };
}

/** File contents from a commit. Files that did not exist there are left out. */
function readAt(root, base, paths) {
  const prefix = gitText(root, ["rev-parse", "--show-prefix"]) || "";
  const names = paths.filter((p) => !p.includes("\n"));
  const buf = git(root, ["cat-file", "--batch"], names.map((p) => `${base}:${prefix}${p}\n`).join(""));
  const out = [];
  let at = 0;
  for (const p of names) {
    const nl = buf.indexOf(10, at);
    if (nl < 0) break;
    const head = buf.toString("utf8", at, nl).match(/ (blob|tree|commit|tag) (\d+)$/);
    at = nl + 1;
    if (!head) continue; // "<name> missing"
    const size = Number(head[2]);
    if (head[1] === "blob") { const f = toFile(p, buf.toString("utf8", at, at + size)); if (f) out.push(f); }
    at += size + 1;
  }
  return out;
}

// Findings about the whole project: the file is only where it was seen first, so a different file is not a new finding.
const PROJECT_WIDE = new Set(["VT-VEN-001", "VT-VEN-002", "VT-AI-001", "VT-AI-002", "VT-AIACT-001", "VT-MAIL-001", "VT-FONT-001", "VT-DEV-001", "VT-CHILD-001", "VT-URL-001", "VT-SHEET-001", "VT-LOC-001", "VT-DSR-001", "VT-DSR-002", "VT-DSR-003", "VT-RLS-002"]);
/** One finding for the whole project whose text lists examples: the list may change without anything being new. */
const ONCE = new Set(["VT-RLS-002", "VT-AI-002", "VT-AIACT-001", "VT-CHILD-001", "VT-DSR-001", "VT-DSR-002"]);

const words = (s) => new Set((s.match(/[\p{L}\d_./@:-]*\p{L}[\p{L}\d_./@:-]*/gu) ?? []));
const total = (s) => (s.match(/(?<![\w.-])\d+(?![\w.-])/g) ?? []).reduce((a, b) => a + Number(b), 0);
/** The text says nothing the earlier one did not: no new column, vendor or key name, and no higher number. */
const noWorse = (now, then) => { const w = words(then); return [...words(now)].every((x) => w.has(x)) && total(now) <= total(then); };

function sameProblem(a, b, currentPaths) {
  if (a.rule !== b.rule || RANK[a.severity] < RANK[b.severity]) return false;
  if (a.vendor || b.vendor) return a.vendor === b.vendor;
  if (ONCE.has(a.rule)) return true;
  // The same file, or a file that has since been moved or removed.
  if (!PROJECT_WIDE.has(a.rule) && a.file !== b.file && currentPaths.has(b.file)) return false;
  // One finding per file with a list of lines: newFindings compares the lines.
  return Boolean(a.lines && b.lines) || noWorse(a.detail, b.detail);
}

/** The findings in now that were not there before. Moved lines, moved files and fixed parts of a finding are not new. */
export function newFindings(now, then, nowFiles, thenFiles) {
  const nowBy = new Map(nowFiles.map((x) => [x.path, x])), thenBy = new Map(thenFiles.map((x) => [x.path, x]));
  const paths = new Set(nowBy.keys());
  const lineText = (by, file, n) => (by.get(file)?.lines[n - 1] ?? "").trim();
  const left = [...then];
  const take = (f, exact) => {
    const i = left.findIndex((b) => sameProblem(f, b, paths) && (!exact || (f.file === b.file && lineText(nowBy, f.file, f.line) === lineText(thenBy, b.file, b.line))));
    return i < 0 ? null : left.splice(i, 1)[0];
  };
  // Exact matches first, so that of two identical problems in a file the added one is reported.
  const match = new Map();
  for (const exact of [true, false]) for (const f of now) if (!match.has(f)) { const b = take(f, exact); if (b) match.set(f, b); }
  const out = [];
  for (const f of now) {
    const b = match.get(f);
    if (!b) {
      out.push(f);
    } else if (f.lines) {
      // One finding per file that covers several lines (logging): new when a line was added.
      const before = (b.lines ?? [b.line]).map((n) => lineText(thenBy, b.file, n));
      const added = f.lines.filter((n) => { const i = before.indexOf(lineText(nowBy, f.file, n)); if (i < 0) return true; before.splice(i, 1); return false; });
      // An edited line is not one more problem.
      if (added.length > before.length) out.push({ ...f, line: added[0], lines: added, detail: f.detail.replace(/^\d+ places \(lines [^)]*\) – /, "") });
    }
  }
  return out;
}

/** Compares the files on disk with a commit. privacy.yaml not in git (ignored) counts for both sides. */
export function check(root, base) {
  const { changed, now, then } = readBoth(root, base);
  if (!changed) return { changed, findings: [], ignoreProblems: [] };
  const name = path.basename(root);
  for (const side of [now, then]) if (!side.some((x) => x.path === "privacy.yaml") && !gitText(root, ["ls-files", "--", "privacy.yaml"])) {
    try { const own = toFile("privacy.yaml", readFileSync(path.join(root, "privacy.yaml"), "utf8")); if (own) side.push(own); } catch { /* none */ }
  }
  const a = scanFiles(now, { name }), b = scanFiles(then, { name });
  // A decision taken back (an ignore comment removed) shows up as new; one that was already open does not.
  return { changed, findings: newFindings(a.findings, b.findings, now, then), ignoreProblems: a.ignoreProblems };
}

// ---- Hooks in AI coding tools ----

/** What is remembered between two answers of the same chat: where it started and what has been said. In .git, never in the code. */
function memory(root) {
  const dir = gitText(root, ["rev-parse", "--absolute-git-dir"]);
  const file = dir && path.join(dir, "veritrail-check.json");
  let all = {};
  try { const x = JSON.parse(readFileSync(file, "utf8")); if (x && typeof x === "object" && !Array.isArray(x)) all = x; } catch { /* first time */ }
  return {
    get: (id) => (Object.hasOwn(all, id) ? all[id] : null),
    set(id, value) {
      delete all[id];
      const keep = Object.entries(all).slice(-19);
      try { writeFileSync(file, JSON.stringify(Object.fromEntries([...keep, [id, value]]))); return true; } catch { return false; }
    },
  };
}

/** A key per finding that does not depend on the line. The second of two identical problems in a file gets its own. */
function keysOf(findings) {
  const seen = new Map();
  return new Map(findings.map((f) => {
    const k = [f.rule, f.file, f.vendor ?? "", f.detail, (f.lines ?? []).length].join("|"), n = (seen.get(k) ?? 0) + 1;
    seen.set(k, n);
    return [f, n > 1 ? `${k}|${n}` : k];
  }));
}

export function hookText(findings) {
  const n = findings.length;
  const list = findings.slice(0, MAX_LISTED).map((f, i) => `${i + 1}. [${f.severity}] ${f.rule} ${f.title}${f.file ? ` – ${f.file}${f.line ? `:${(f.lines ?? [f.line]).join(",")}` : ""}` : ""}\n   Found: ${f.detail}\n   Fix: ${RULES[f.rule].fix}`);
  return [
    `Veritrail checked the code changed in this session and found ${n} new GDPR finding${n === 1 ? "" : "s"}:`,
    "", ...list, ...(n > MAX_LISTED ? [`…and ${n - MAX_LISTED} more: npx veritrail-cli check`] : []), "",
    "Fix what is clearly a mistake in the code you changed, and keep the change small. Some findings need a person – which vendor to use, the legal basis, a transfer outside the EU: do not decide those or make up answers in privacy.yaml, but tell the user what is open. If a finding is wrong, say why. Do not add a veritrail-ignore comment unless the user agrees. Each finding is mentioned once.",
  ].join("\n");
}

/**
 * Answers a hook call. input: the JSON the tool sends on stdin. Returns the object to print, or null for "nothing to say".
 * Claude Code: SessionStart remembers the commit, Stop checks. Cursor: sessionStart and stop.
 */
export function runHook(tool, input, { env = process.env, cwd = process.cwd(), failOn = "warn" } = {}) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const event = String(input.hook_event_name ?? "stop").toLowerCase();
  if (event !== "stop" && event !== "sessionstart") return null;
  if (event === "stop" && input.status && input.status !== "completed") return null; // Cursor: stopped by the user or an error
  const places = [input.cwd, env.CLAUDE_PROJECT_DIR, ...(Array.isArray(input.workspace_roots) ? input.workspace_roots : []), env.CURSOR_PROJECT_DIR, cwd];
  let root = null;
  for (const p of places) if (typeof p === "string" && p && (root = findRoot(p))) break;
  if (!root) return null;
  const id = `${tool}:${String(input.session_id ?? input.conversation_id ?? "")}:${root}`;
  const mem = memory(root);
  const head = commitOf(root, "HEAD");
  let s = mem.get(id);
  if (event === "sessionstart") { if (!s) mem.set(id, { base: head, said: [] }); return null; }
  // The commit the chat started from, so work the assistant commits itself is checked too. Another branch: its last commit.
  let base = s ? s.base : head;
  if (base && base !== head && (!commitOf(root, base) || gitText(root, ["merge-base", "--is-ancestor", base, "HEAD"]) === null)) { base = head; s = null; }
  const { findings } = check(root, base);
  const open = findings.filter((f) => RANK[f.severity] <= RANK[failOn]);
  const keys = keysOf(open);
  const said = new Set(s?.said ?? []);
  const fresh = open.filter((f) => !said.has(keys.get(f)));
  const saved = mem.set(id, { base, said: [...new Set([...said, ...keys.values()])].slice(-500) });
  if (!fresh.length) return null;
  // Without a memory, say it once and never again in the same round, so the assistant is not kept going.
  if (!saved && (input.stop_hook_active || input.loop_count > 0)) return null;
  const text = hookText(fresh);
  return tool === "cursor" ? { followup_message: text } : { decision: "block", reason: text };
}
