#!/usr/bin/env node
import "../src/node-version.js"; // first: an old Node.js gets a clear message
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { listFiles, readFiles } from "../src/files.js";
import { RULES } from "../src/rules.js";
import { readHuman, sameButDate } from "../src/privacy-yaml.js";
import { VERSION, scanFiles } from "../src/scan.js";
import { toSarif } from "../src/sarif.js";
import { check, commitOf, findRoot, runHook } from "../lib/check.js";
import { apiBase, detectCi, detectGit, projectName, upload, uploadBody } from "../lib/upload.js";

// The rules have their own version (VERSION, in privacy.yaml and SARIF): the CLI can get new commands with the same rules.
const CLI_VERSION = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;
const args = process.argv.slice(2);
const cmd = args[0] && !args[0].startsWith("-") ? args.shift() : args.includes("--help") || args.includes("-h") ? "help" : "scan";
const flag = (n) => args.includes(n);
const opt = (n, d) => { const i = args.indexOf(n); return i > -1 && args[i + 1] ? args[i + 1] : d; };
const tty = process.stdout.isTTY && !flag("--json") && opt("--sarif") !== "-" && !(flag("--upload") && flag("--dry-run"));
const c = (code, s) => (tty ? `\x1b[${code}m${s}\x1b[0m` : s);
const SEV = { risk: ["31", "✗ risk"], warn: ["33", "! warn"], info: ["36", "· info"] };

if (cmd === "explain") {
  const r = RULES[args[0]];
  if (!r) { console.log(`Unknown rule. Rules: ${Object.keys(RULES).join(", ")}`); process.exit(2); }
  console.log(`${c("1", args[0])} · ${r.severity} · ${r.title}\n\nWhy: ${r.why}\n\nFix: ${r.fix}`);
  process.exit(0);
}
if (cmd === "rules") { for (const [id, r] of Object.entries(RULES)) console.log(`${id.padEnd(13)} ${r.severity.padEnd(5)} ${r.title}`); process.exit(0); }
if (cmd === "check") await runCheck();
if (cmd !== "scan") { console.log("Usage: npx veritrail-cli scan [dir] [--json] [--sarif <file>|-] [--no-write] [--fail-on risk|warn|never] [--show-ignored]\n                                [--upload --project <name|id>] [--dry-run]\n       npx veritrail-cli check [dir] [--base <commit>] [--json] [--fail-on risk|warn|info|never] [--hook claude|cursor]\n       npx veritrail-cli explain <rule>\n       npx veritrail-cli rules"); process.exit(cmd === "help" ? 0 : 2); }

const valued = ["--fail-on", "--out", "--sarif", "--project"].map((n) => opt(n, "")).filter(Boolean);
const root = path.resolve(args.find((a) => !a.startsWith("-") && !valued.includes(a)) || ".");
const started = Date.now();
const files = readFiles(root, listFiles(root));
const yamlFile = opt("--out") ? path.resolve(opt("--out")) : path.join(root, "privacy.yaml");
const { human, vendorIds, ignores, customVendors } = readHuman(path.join(root, "privacy.yaml"));
const r = scanFiles(files, { name: path.basename(root), human, vendorIds, ignores, customVendors });
// Unchanged apart from the date: leave the file alone, so a rescan gives no diff.
const before = existsSync(yamlFile) ? readFileSync(yamlFile, "utf8") : null;
const unchanged = sameButDate(before, r.yaml);
if (!flag("--no-write") && !unchanged) writeFileSync(yamlFile, r.yaml);
// SARIF for GitHub code scanning and other CI tools: to a file, or to stdout with "--sarif -".
if (flag("--sarif")) {
  const target = opt("--sarif", "veritrail.sarif");
  const sarif = JSON.stringify(toSarif(r, { version: VERSION }), null, 2);
  if (target === "-") console.log(sarif); else writeFileSync(path.resolve(target), sarif);
}

if (flag("--sarif") && opt("--sarif") === "-") { /* stdout is the SARIF document */ }
else if (flag("--upload") && flag("--dry-run")) { /* stdout is the upload body */ }
else if (flag("--json")) {
  const { yaml, counts, activities, uploads, accounts, ...out } = r;
  console.log(JSON.stringify(out, null, 2));
} else {
  console.log(`${c("32", "◆")} Veritrail ${CLI_VERSION} · scanning ${path.relative(process.cwd(), root) || "."} (${r.files} files)\n`);
  for (const x of r.findings) {
    const [col, label] = SEV[x.severity];
    console.log(`${c(col, label.padEnd(6))}  ${c("1", x.rule.padEnd(12))} ${x.title}`);
    console.log(`        ${c("2", x.file ? `${x.file}${x.line ? ":" + x.line : ""}` : "")}${x.file ? "  " : ""}${x.detail}`);
    if (x.path) console.log(c("2", `        path: ${x.path.map((s) => `${s.file}:${s.line} ${s.label}`).join(" → ")}`));
  }
  // Who receives personal data, as far as the way through the code shows (not Go, Java and Kotlin).
  const out = r.flows.filter((x) => x.kind !== "log" && x.kind !== "storage");
  if (out.length) {
    console.log(`\n${c("1", "Personal data to others")}  followed through the code; a path that is not found does not mean that no data is sent`);
    for (const x of out.slice(0, 10)) console.log(`        ${x.data.join(", ")} → ${c("1", x.name)}  ${c("2", `${x.file}:${x.line}`)}`);
    if (out.length > 10) console.log(c("2", `        … and ${out.length - 10} more (--json lists all, with every step)`));
  }
  // Decisions recorded with veritrail-ignore or in privacy.yaml: shown so they stay visible, never counted.
  if (r.suppressed.length) {
    console.log(`\n${c("1", "Ignored")}  ${r.suppressed.length} finding${r.suppressed.length === 1 ? "" : "s"} you decided about${flag("--show-ignored") ? ":" : ` (--show-ignored to list)`}`);
    if (flag("--show-ignored")) for (const x of r.suppressed) console.log(`        ${c("2", `${x.rule} ${x.file ? `${x.file}:${x.line}` : ""}`)}  ${x.suppressed.reason} ${c("2", `(${x.suppressed.at})`)}`);
  }
  for (const p of r.ignoreProblems) console.log(`${c("33", "!")} veritrail-ignore without a reason at ${p.file}${p.line ? ":" + p.line : ""} (${p.rules.join(", ")}) – add one after a colon; nothing was ignored.`);
  if (r.builtWith.length) console.log(`\n${c("1", "Built with")}  ${r.builtWith.join(", ")}`);
  console.log(`${r.builtWith.length ? "" : "\n"}${c("1", "Data map")}  ${r.activities} processing activities · ${r.vendors.length} vendors (${r.vendors.map((v) => v.name).join(", ") || "none"})`);
  if (r.unknown.length) {
    console.log(`\n${c("1", "Services we do not know")}  Is one of these a vendor that gets personal data? Add it under vendors: in privacy.yaml with custom: true.`);
    for (const u of r.unknown.slice(0, 10)) console.log(`  ${c("33", "?")} ${u.name}  ${c("2", `${u.evidence[0].file}:${u.evidence[0].line}`)}${u.receives ? `  gets: ${u.receives.join(", ")}` : ""}`);
    if (r.unknown.length > 10) console.log(`    … and ${r.unknown.length - 10} more (--json lists all)`);
  }
  console.log(`${c("1", "Findings")}  ${c("31", r.counts.risk + " risk")} · ${c("33", r.counts.warn + " warn")} · ${c("36", r.counts.info + " info")}`);
  console.log(flag("--no-write") ? "" : `${c("32", "✓")} ${unchanged ? "privacy.yaml unchanged" : "wrote " + path.relative(process.cwd(), yamlFile)}`);
  console.log(c("2", `Run "npx veritrail-cli explain <rule>" for why and how to fix. ${((Date.now() - started) / 1000).toFixed(1)}s`));
}
// --upload: the result (never the code) goes to a Veritrail CLI project for monitoring, notifications and proofs.
// Messages go to stderr, so --json and "--sarif -" stay clean on stdout. Exit code 3 when the upload fails.
if (flag("--upload")) {
  const say = (s) => process.stderr.write(s + "\n");
  const project = projectName(opt("--project") || process.env.VERITRAIL_PROJECT || "");
  if (!project) { say(`${c("31", "✗")} --upload needs --project <name> (or VERITRAIL_PROJECT): the CLI project in Veritrail, e.g. --project acme-shop. A new name creates the project.`); process.exit(3); }
  const body = uploadBody(r, { project, ...detectGit(root), ci: detectCi() });
  if (flag("--dry-run")) {
    say(`${c("2", "Dry run: this is what --upload would send (nothing was sent).")}`);
    console.log(JSON.stringify(body, null, 2));
  } else {
    try {
      const res = await upload(body, { token: process.env.VERITRAIL_TOKEN, base: apiBase() });
      say(`${c("32", "✓")} uploaded to Veritrail${res?.created ? " (new CLI project)" : ""}: ${res?.project?.url ?? ""}`);
    } catch (e) {
      say(`${c("31", "✗")} ${e.message}`);
      process.exit(3);
    }
  }
}

const order = { risk: 0, warn: 1, info: 2 };
const failOn = opt("--fail-on", "risk");
const fail = failOn === "never" ? false : r.findings.some((x) => order[x.severity] <= order[failOn]);
process.exit(fail ? 1 : 0);

/** check: only what the changes since the last commit add. Writes nothing. Exit 0 nothing new, 1 new findings, 2 cannot check. */
async function runCheck() {
  const failOn = opt("--fail-on", "warn");
  if (!["risk", "warn", "info", "never"].includes(failOn)) { console.error("--fail-on is risk, warn, info or never."); process.exit(2); }
  if (flag("--hook")) {
    // Called by an AI coding tool: whatever goes wrong here must never stand in the developer's way.
    try {
      let text = "";
      for await (const part of process.stdin) text += part;
      const answer = failOn === "never" ? null : runHook(opt("--hook") === "cursor" ? "cursor" : "claude", JSON.parse(text), { failOn });
      if (answer) process.stdout.write(JSON.stringify(answer) + "\n");
    } catch (e) { if (process.env.VERITRAIL_DEBUG) console.error(e); }
    process.exitCode = 0;
    // Let stdout drain before leaving.
    await new Promise((done) => process.stdout.write("", done));
    process.exit(0);
  }
  const started = Date.now();
  const taken = ["--fail-on", "--base"].map((n) => opt(n, "")).filter(Boolean);
  const dir = args.find((a) => !a.startsWith("-") && !taken.includes(a));
  const root = dir ? (findRoot(path.resolve(dir)) && path.resolve(dir)) : findRoot(process.cwd());
  if (!root) { console.error("check compares with the last commit and needs a git repository. Use scan for a folder without git."); process.exit(2); }
  const ref = opt("--base", "HEAD"), base = commitOf(root, ref);
  if (!base && flag("--base")) { console.error(`No such commit or branch: ${ref}`); process.exit(2); }
  const res = check(root, base);
  const hit = res.findings.some((x) => ({ risk: ["risk"], warn: ["risk", "warn"], info: ["risk", "warn", "info"], never: [] })[failOn].includes(x.severity));
  if (flag("--json")) console.log(JSON.stringify({ base, changed: res.changed, findings: res.findings }, null, 2));
  else {
    const since = flag("--base") ? ref : base ? "the last commit" : "the start (no commits yet)";
    console.log(`${c("32", "◆")} Veritrail · checking what changed since ${since} (${res.changed} file${res.changed === 1 ? "" : "s"})\n`);
    for (const x of res.findings) {
      const [col, label] = SEV[x.severity];
      console.log(`${c(col, label.padEnd(6))}  ${c("1", x.rule.padEnd(12))} ${x.title}`);
      console.log(`        ${c("2", x.file ? `${x.file}${x.line ? ":" + (x.lines ?? [x.line]).join(",") : ""}` : "")}${x.file ? "  " : ""}${x.detail}\n        Fix: ${RULES[x.rule].fix}`);
    }
    console.log(res.findings.length ? `\n${res.findings.length} new finding${res.findings.length === 1 ? "" : "s"}. Older ones: npx veritrail-cli scan` : `${c("32", "✓")} No new findings`);
    console.log(c("2", `${((Date.now() - started) / 1000).toFixed(1)}s`));
  }
  process.exit(hit ? 1 : 0);
}
