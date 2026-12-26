// Decisions and corrections must survive rescans, and a rescan of unchanged code must not rewrite privacy.yaml.
// Run: node --test test/*.test.js
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const BIN = path.resolve(import.meta.dirname, "../bin/veritrail.js");
const run = (dir, ...a) => { try { return execFileSync(process.execPath, [BIN, "scan", dir, ...a], { encoding: "utf8" }); } catch (e) { return e.stdout; } };

function fixture() {
  const dir = mkdtempSync(path.join(tmpdir(), "vt-drift-"));
  mkdirSync(path.join(dir, "src"));
  mkdirSync(path.join(dir, "supabase/migrations"), { recursive: true });
  writeFileSync(path.join(dir, "package.json"), JSON.stringify({ name: "drift", dependencies: { "@supabase/supabase-js": "2", pusher: "5" } }, null, 2));
  writeFileSync(path.join(dir, "supabase/migrations/001.sql"), "create table bookings (id uuid primary key, email text, phone text);\nalter table bookings enable row level security;\n");
  // Users sign in with Supabase Auth, so the app has accounts (and VT-DSR-001 applies).
  writeFileSync(path.join(dir, "src/db.ts"), "import { createClient } from \"@supabase/supabase-js\";\nexport const sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_ANON_KEY);\nexport const me = () => sb.auth.getUser();\n");
  writeFileSync(path.join(dir, "src/mail.ts"), "// veritrail-ignore VT-VEN-001: SCCs signed with Pusher\nimport Pusher from \"pusher\";\nexport const r = new Pusher({ key: process.env.PUSHER_KEY });\n");
  return dir;
}

test("a rescan of unchanged code leaves privacy.yaml untouched", () => {
  const dir = fixture();
  run(dir);
  const first = readFileSync(path.join(dir, "privacy.yaml"), "utf8");
  const out = run(dir);
  assert.match(out, /privacy\.yaml unchanged/);
  assert.equal(readFileSync(path.join(dir, "privacy.yaml"), "utf8"), first);
  rmSync(dir, { recursive: true, force: true });
});

test("# human values, custom vendors and ignore entries survive rescans", () => {
  const dir = fixture();
  run(dir);
  const file = path.join(dir, "privacy.yaml");
  let y = readFileSync(file, "utf8");
  y = y.replace(/name: "TODO: company name"   # human/, 'name: "Demo ApS"   # human')
    .replace(/purpose: "TODO: why is this data processed\?"   # human/, 'purpose: "Bookings"   # human')
    .replace(/retention: "TODO[^"]*"   # human/, 'retention: "12 months"   # human')
    .replace("# ignore:   # human", "  - id: acme-crm\n    name: Acme CRM   # human\n    custom: true   # human\n    country: DK   # human\n    transfer: eu   # human\n    dpa: yes   # human\nignore:   # human\n  - rule: VT-DSR-001\n    path: \"*\"\n    reason: support deletes accounts within 30 days\n# was:");
  writeFileSync(file, y);
  run(dir);
  const once = readFileSync(file, "utf8");
  run(dir);
  const twice = readFileSync(file, "utf8");
  for (const s of ['"Demo ApS"', '"Bookings"', '"12 months"', "id: acme-crm", "custom: true", "rule: VT-DSR-001", "support deletes accounts within 30 days"]) assert.ok(twice.includes(s), `kept: ${s}`);
  assert.equal(twice, once, "the second rescan changes nothing");
  const json = JSON.parse(run(dir, "--no-write", "--json"));
  assert.ok(json.suppressed.some((f) => f.rule === "VT-DSR-001"), "privacy.yaml ignore applies");
  assert.ok(json.suppressed.some((f) => f.rule === "VT-VEN-001" && f.vendor === "pusher"), "inline ignore applies");
  rmSync(dir, { recursive: true, force: true });
});

test("SARIF and the exit code agree, and decisions are suppressed with their reason", () => {
  const dir = fixture();
  writeFileSync(path.join(dir, "src/log.ts"), "export function f(user: { email: string }) { console.log(\"user\", user.email); }\n");
  const sarifFile = path.join(dir, "out.sarif");
  let code = 0;
  try { execFileSync(process.execPath, [BIN, "scan", dir, "--no-write", "--sarif", sarifFile, "--fail-on", "risk"]); } catch (e) { code = e.status; }
  const json = JSON.parse(run(dir, "--no-write", "--json"));
  const results = JSON.parse(readFileSync(sarifFile, "utf8")).runs[0].results;
  const open = results.filter((x) => !x.suppressions);
  assert.equal(code, json.findings.some((f) => f.severity === "risk") ? 1 : 0);
  assert.equal(open.length, json.findings.length);
  assert.equal(open.filter((x) => x.level === "error").length, json.findings.filter((f) => f.severity === "risk").length);
  const sup = results.filter((x) => x.suppressions);
  assert.equal(sup.length, json.suppressed.length);
  assert.ok(sup.every((x) => x.suppressions[0].justification.length > 0));
  rmSync(dir, { recursive: true, force: true });
});

test("human values whose table or vendor is gone are kept as comments and come back with the entry", () => {
  const dir = fixture();
  run(dir);
  const file = path.join(dir, "privacy.yaml");
  let y = readFileSync(file, "utf8").replace(/purpose: "TODO: why is this data processed\?"   # human/, 'purpose: "Bookings"   # human');
  const i = y.indexOf("id: pusher"), j = y.indexOf('dpa: "TODO', i);
  y = y.slice(0, j) + "dpa: yes   # human" + y.slice(y.indexOf("\n", j));
  writeFileSync(file, y);
  const sql = path.join(dir, "supabase/migrations/001.sql");
  writeFileSync(sql, readFileSync(sql, "utf8").replaceAll("bookings", "appointments"));
  writeFileSync(path.join(dir, "package.json"), JSON.stringify({ name: "drift", dependencies: { "@supabase/supabase-js": "2" } }));
  rmSync(path.join(dir, "src/mail.ts"));
  run(dir); run(dir);
  const gone = readFileSync(file, "utf8");
  assert.match(gone, /^#   processing:bookings\.purpose: "Bookings"$/m);
  assert.match(gone, /^#   vendors:pusher\.dpa: yes$/m);
  writeFileSync(sql, readFileSync(sql, "utf8").replaceAll("appointments", "bookings"));
  run(dir);
  const back = readFileSync(file, "utf8");
  assert.match(back, /purpose: "Bookings"   # human/);
  assert.doesNotMatch(back, /^#   processing:bookings/m);
  rmSync(dir, { recursive: true, force: true });
});

test("evidence prefers code over env examples, RLS says where, and an unknown region says so", () => {
  const dir = fixture();
  writeFileSync(path.join(dir, ".env.sample"), "SUPABASE_URL=\nPOSTHOG_KEY=\n");
  writeFileSync(path.join(dir, "src/db.ts"), "import { createClient } from \"@supabase/supabase-js\";\nexport const db = createClient(process.env.SUPABASE_URL!, \"k\");\n");
  run(dir);
  const y = readFileSync(path.join(dir, "privacy.yaml"), "utf8");
  const block = (id) => y.slice(y.indexOf(`- id: ${id}\n`), y.indexOf("\n  - id:", y.indexOf(`- id: ${id}\n`) + 1));
  assert.match(block("supabase"), /evidence: (src\/db\.ts|package\.json):\d+   # detected – (import|package)/);
  assert.match(block("supabase"), /country: unknown   # detected/);
  assert.match(y, /access_control: "row level security \(supabase\/migrations\/001\.sql:2\)"/);
  assert.match(y, /scanner: "veritrail \d+\.\d+\.\d+"   # detected\n  rules: \d+/);
  rmSync(dir, { recursive: true, force: true });
});
