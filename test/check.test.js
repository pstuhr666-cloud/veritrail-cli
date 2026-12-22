// check: only what the changes add, and what the hooks say to Claude Code and Cursor. Real git repositories in a temp folder.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const BIN = path.resolve(import.meta.dirname, "../bin/veritrail.js");
const git = (dir, ...a) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "commit.gpgsign=false", ...a], { cwd: dir, stdio: ["ignore", "pipe", "ignore"] }).toString();
const put = (dir, file, text) => { mkdirSync(path.dirname(path.join(dir, file)), { recursive: true }); writeFileSync(path.join(dir, file), text); };
const commit = (dir) => { git(dir, "add", "-A"); git(dir, "commit", "-qm", "x"); };
const LOG = "export function save(user) {\n  console.log(\"saved\", user.email);\n}\n";
const TABLE = "create table profiles (id uuid primary key, email text, phone text);\n";

function repo(t, files = {}) {
  const dir = mkdtempSync(path.join(tmpdir(), "vt-check-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  git(dir, "init", "-q");
  put(dir, "package.json", JSON.stringify({ name: "shop", dependencies: { "@supabase/supabase-js": "2" } }));
  for (const [f, x] of Object.entries(files)) put(dir, f, x);
  commit(dir);
  return dir;
}
const cli = (dir, ...a) => spawnSync(process.execPath, [BIN, "check", ...a], { cwd: dir, encoding: "utf8" });
const found = (dir, ...a) => JSON.parse(cli(dir, "--json", ...a).stdout).findings.map((x) => x.rule);
const hook = (dir, tool, input, env = {}) => {
  const r = spawnSync(process.execPath, [BIN, "check", "--hook", tool], { cwd: dir, encoding: "utf8", input: typeof input === "string" ? input : JSON.stringify(input), env: { ...process.env, CLAUDE_PROJECT_DIR: "", CURSOR_PROJECT_DIR: "", ...env } });
  assert.equal(r.status, 0, "a hook never fails");
  return r.stdout ? JSON.parse(r.stdout) : null;
};

test("old findings are not reported, new ones are", (t) => {
  const dir = repo(t, { "src/old.ts": LOG });
  assert.deepEqual(found(dir), []);
  put(dir, "README.txt", "x");
  assert.equal(cli(dir).status, 0);
  put(dir, "src/new.ts", LOG);
  const r = cli(dir);
  assert.equal(r.status, 1);
  assert.match(r.stdout, /src\/new\.ts:2/);
  assert.doesNotMatch(r.stdout, /src\/old\.ts/);
  assert.equal(cli(dir, "--fail-on", "never").status, 0);
  assert.ok(!existsSync(path.join(dir, "privacy.yaml")), "check writes nothing");
});

test("moved lines, renamed files and an edited known line are not new", (t) => {
  const dir = repo(t, { "src/old.ts": LOG });
  put(dir, "src/old.ts", "// a comment\n\n" + LOG);
  assert.deepEqual(found(dir), []);
  put(dir, "src/old.ts", LOG.replace('"saved"', '"stored"'));
  assert.deepEqual(found(dir), []);
  renameSync(path.join(dir, "src/old.ts"), path.join(dir, "src/moved.ts"));
  assert.deepEqual(found(dir), []);
});

test("a second log line in a file that already had one is new, and only that line is listed", (t) => {
  const dir = repo(t, { "src/old.ts": LOG });
  put(dir, "src/old.ts", LOG + "export const b = (user) => console.log(\"mail\", user.phone, user.email);\n");
  const [f] = JSON.parse(cli(dir, "--json").stdout).findings;
  assert.equal(f.rule, "VT-LOG-001");
  assert.deepEqual(f.lines, [4]);
});

test("a table made worse is new, a table made better is not", (t) => {
  const dir = repo(t, { "supabase/migrations/001.sql": TABLE, "src/db.ts": "import { createClient } from \"@supabase/supabase-js\";\nexport const sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_ANON_KEY);\n" });
  put(dir, "supabase/migrations/001.sql", TABLE.replace(", phone text", ""));
  assert.deepEqual(found(dir), []);
  put(dir, "supabase/migrations/001.sql", TABLE.replace("phone text", "phone text, diagnosis text"));
  assert.ok(found(dir).includes("VT-SPECIAL-001"));
});

test("a vendor used in one more file is not new, a new vendor is", (t) => {
  const mail = "import { Resend } from \"resend\";\nexport const r = new Resend(process.env.RESEND_API_KEY);\n";
  const dir = repo(t, { "src/mail.ts": mail });
  put(dir, "src/a.ts", mail);
  assert.deepEqual(found(dir), []);
  put(dir, "src/chat.ts", "import OpenAI from \"openai\";\nexport const ai = new OpenAI();\nexport const ask = (message) => ai.chat.completions.create({ model: \"x\", messages: [{ role: \"user\", content: message }] });\n");
  assert.ok(found(dir).includes("VT-AI-001"));
});

test("--base compares with a branch or commit; an unknown one is an error", (t) => {
  const dir = repo(t);
  const start = git(dir, "rev-parse", "HEAD").trim();
  put(dir, "src/new.ts", LOG);
  commit(dir);
  assert.deepEqual(found(dir), []);
  assert.deepEqual(found(dir, "--base", start), ["VT-LOG-001"]);
  assert.equal(cli(dir, "--base", "nope").status, 2);
  assert.equal(cli(dir, "--base", "--output=x").status, 2);
});

test("no commits yet: everything is new. No git: exit 2, and the hook is silent", (t) => {
  const dir = mkdtempSync(path.join(tmpdir(), "vt-check-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  put(dir, "src/new.ts", LOG);
  assert.equal(cli(dir).status, 2);
  assert.equal(hook(dir, "claude", { hook_event_name: "Stop", session_id: "a", cwd: dir }), null);
  git(dir, "init", "-q");
  assert.deepEqual(found(dir), ["VT-LOG-001"]);
});

test("a project in a folder of a larger repository, and names with spaces and letters outside ASCII", (t) => {
  const dir = repo(t, { "apps/shop/privacy.yaml": "version: 1\n", "apps/shop/src/gemt fil æø.ts": LOG, "apps/other/x.ts": "export const x = 1;\n" });
  put(dir, "apps/other/x.ts", LOG);
  assert.deepEqual(found(path.join(dir, "apps/shop/src")), [], "only the project with the privacy.yaml");
  put(dir, "apps/shop/src/gemt fil æø.ts", "\n" + LOG);
  assert.deepEqual(found(path.join(dir, "apps/shop")), []);
  assert.deepEqual(found(dir), ["VT-LOG-001"]);
});

test("Claude Code: a new finding is sent back once, and older work is left alone", (t) => {
  const dir = repo(t, { "src/old.ts": LOG });
  const stop = { hook_event_name: "Stop", session_id: "s1", cwd: dir, stop_hook_active: false };
  hook(dir, "claude", { hook_event_name: "SessionStart", session_id: "s1", cwd: dir });
  assert.equal(hook(dir, "claude", stop), null);
  put(dir, "src/new.ts", LOG);
  const a = hook(dir, "claude", stop);
  assert.equal(a.decision, "block");
  assert.match(a.reason, /1 new GDPR finding:/);
  assert.match(a.reason, /src\/new\.ts:2/);
  assert.equal(hook(dir, "claude", { ...stop, stop_hook_active: true }), null, "said once");
  assert.equal(hook(dir, "claude", stop), null, "also in the next round");
  put(dir, "src/more.ts", LOG);
  assert.match(hook(dir, "claude", stop).reason, /src\/more\.ts/);
  assert.equal(git(dir, "status", "--porcelain").includes("veritrail"), false, "nothing in the working tree");
});

test("Claude Code: work the assistant commits itself is checked too", (t) => {
  const dir = repo(t);
  hook(dir, "claude", { hook_event_name: "SessionStart", session_id: "s1", cwd: dir });
  put(dir, "src/new.ts", LOG);
  commit(dir);
  assert.match(hook(dir, "claude", { hook_event_name: "Stop", session_id: "s1", cwd: dir }).reason, /src\/new\.ts/);
});

test("Claude Code: a switch to an unrelated branch does not report that branch's old findings", (t) => {
  const dir = repo(t);
  hook(dir, "claude", { hook_event_name: "SessionStart", session_id: "s1", cwd: dir });
  git(dir, "checkout", "-q", "--orphan", "other");
  put(dir, "src/new.ts", LOG);
  commit(dir);
  assert.equal(hook(dir, "claude", { hook_event_name: "Stop", session_id: "s1", cwd: dir }), null);
});

test("Cursor: follow-up message, and silence when the user stopped it", (t) => {
  const dir = repo(t);
  put(dir, "src/new.ts", LOG);
  const stop = { hook_event_name: "stop", conversation_id: "c1", workspace_roots: [dir], status: "completed", loop_count: 0 };
  assert.equal(hook(tmpdir(), "cursor", { ...stop, status: "aborted" }), null);
  assert.match(hook(tmpdir(), "cursor", stop).followup_message, /src\/new\.ts/);
  assert.equal(hook(tmpdir(), "cursor", { ...stop, loop_count: 1 }), null);
});

test("a hook that gets nonsense says nothing", (t) => {
  const dir = repo(t);
  put(dir, "src/new.ts", LOG);
  for (const x of ["", "not json", "null", "[]", "{\"hook_event_name\":\"PreToolUse\"}"]) assert.equal(hook(dir, "claude", x), null, x);
});

test("secret values are never repeated", (t) => {
  const dir = repo(t);
  const secret = "sk_" + "live_" + "a1B2".repeat(6);
  put(dir, "src/pay.ts", `export const key = "${secret}";\n`);
  const r = hook(dir, "claude", { hook_event_name: "Stop", session_id: "s", cwd: dir });
  assert.match(r.reason, /VT-SEC-001/);
  assert.ok(!r.reason.includes(secret));
});
