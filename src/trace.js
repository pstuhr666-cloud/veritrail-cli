import { project } from "./flow.js";
import { projectLang } from "./flow-lang.js";
import { isTestFile } from "./files.js";
import { RULES, isCliOutput } from "./rules.js";
import { VENDORS } from "./vendors.js";

// The way personal data takes through the code, for JavaScript and TypeScript (flow.js) and
// for Python, PHP, C# and Ruby (flow-lang.js): added to the findings the
// rules made, as new findings where the rules saw nothing, and as recipients in the data map. Only file names, line
// numbers and names from the code are kept, never the code itself or text in it.
// A way that is not found means exactly that. It never means that no data goes there.

const RULE = { log: "VT-LOG-001", storage: "VT-STORE-001", url: "VT-URL-001", ai: "VT-AI-001" };
const FOLLOWED = /\.((m|c)?(j|t)sx?|py|php|cs|rb)$/, GENERATED = /(^|\/)(migrations?|Migrations|db\/migrate|locale|lang|translations|stubs)\/.*\.(py|php|cs|rb)$|\.(Designer|g|generated)\.cs$|_pb2(_grpc)?\.py$/;
const MAX_FLOWS = 100, MAX_STEPS = 8;
const WORDS = { person: "person record", request: "form data", conversation: "what users write" };
export const word = (c) => WORDS[c] ?? c.replace(/_/g, " ");
const SPECIAL = /^(health|national_id|religion|ethnicity|sexual_orientation|political|union|biometric|genetic)$/;

/** Every place where personal data leaves, with the way it took. Empty when there is no code in a language it can follow. */
export function traceData(files, { vendors = [], limitMs } = {}) {
  const code = files.filter((f) => FOLLOWED.test(f.path) && !GENERATED.test(f.path) && !isTestFile(f.path));
  if (!code.length) return [];
  const script = code.filter((f) => /\.(m|c)?(j|t)sx?$/.test(f.path)), rest = code.filter((f) => !/\.(m|c)?(j|t)sx?$/.test(f.path)), opts = { ai: vendors.some((v) => v.category === "ai"), limitMs }, found = [];
  // Each on its own: code nested too deep to follow in one language must not hide what is found in another.
  if (script.length) try { found.push(...project([...script, ...files.filter((f) => /(^|\/)(ts|js)config[\w.]*\.json$/.test(f.path))], opts)); } catch { /* left out */ }
  if (rest.length) try { found.push(...projectLang(rest, opts)); } catch { /* left out */ }
  const text = new Map(code.map((f) => [f.path, f.text]));
  const by = new Map();
  for (const x of found) {
    if (x.kind === "database") continue; // the tables are in the data map already
    // Same as the rule: a command-line tool that prints for the person who ran it is not logging.
    if (x.kind === "log" && isCliOutput(x.file, text.get(x.file), x.to)) continue;
    const v = x.kind === "log" || x.kind === "storage" ? null : recipient(x.to, vendors);
    const to = v?.id ?? x.to, key = [x.kind, to, x.file, x.key ?? ""].join("|");
    const g = by.get(key) ?? by.set(key, { kind: x.kind, to, name: v?.name ?? (x.kind === "ai" ? "AI model" : x.to === "smtp" ? "Email (SMTP)" : x.to), vendor: v?.id ?? null, file: x.file, lines: [], data: new Set(), from: [], browser: x.browser, ...(x.key ? { key: x.key } : {}) }).get(key);
    if (!g.lines.includes(x.line)) g.lines.push(x.line);
    for (const c of x.data) g.data.add(c);
    g.from.push(...x.from.map((l) => ({ ...l, line: x.line })));
  }
  // log.info(user) calls the project's own logger, which calls console.log: one leak, shown where the data is handed over.
  const logged = new Set([...by.values()].filter((g) => g.kind === "log").flatMap((g) => g.lines.map((n) => `${g.file}:${n}`)));
  for (const [k, g] of by) if (g.kind === "log" && g.from.every((l) => l.path.some((p) => (p.file !== g.file || !g.lines.includes(p.line)) && logged.has(`${p.file}:${p.line}`)))) by.delete(k);
  return [...by.values()].map(({ from, data, lines, ...g }) => {
    const best = from.toSorted((a, b) => rank(b) - rank(a))[0];
    lines.sort((a, b) => a - b);
    return { ...g, line: best.line, lines, data: [...data], what: best.what, cat: best.cat, path: steps(best) };
  });
}

/** Which vendor in the data map a name from the code is. "ai" is the only AI provider of the project, if there is one. */
function recipient(to, vendors) {
  if (to === "ai") { const ai = vendors.filter((v) => v.category === "ai"); return ai.length === 1 ? ai[0] : null; }
  return vendors.find((v) => v.id === to) ?? vendors.find((v) => v.custom && v.urls?.some((u) => u.replace(/^https?:\/\//, "").split("/")[0] === to)) ?? VENDORS.find((v) => v.id === to) ?? null;
}
/** The most telling way first: from where the data comes in, through the most files, without detours. */
const rank = (l) => (l.table || /^(request|form)/.test(l.cat) || /request|form|signed-in|answer from/.test(l.what) || /\.(body|json\(|formData\(|auth\.get)/.test(l.path[0].text) ? 1000 : 0) + new Set(l.path.map((p) => p.file)).size * 20 - l.path.length;

function steps(l) {
  const all = l.path.map((p, i) => ({ file: p.file, line: p.line, label: i === 0 && l.table ? `table ${l.table}` : i === 0 && /^(signed-in|answer from|form$)/.test(l.what) ? l.what : i === 0 && l.what.startsWith(`${label(p.text)}.`) ? l.what : label(p.text) }));
  if (all.length <= MAX_STEPS) return all;
  // Too long to read: keep both ends and the steps where the data enters another file.
  const must = new Set([0, 1, all.length - 1]);
  all.forEach((s, i) => { if (i && all[i - 1].file !== s.file && must.size < MAX_STEPS) must.add(i); });
  for (let i = all.length - 2; i > 1 && must.size < MAX_STEPS; i--) must.add(i);
  return all.filter((_, i) => must.has(i));
}
/** Names only: text in quotes and everything after the first bracket is left out. A table's name is in the data map too. */
function label(text) {
  const table = String(text).match(/\.from\(\s*["'`]([\w.-]+)["'`]/); if (table) return `table ${table[1]}`;
  const t = String(text).replace(/(["'`]).*?(\1|$)/g, "…").replace(/^(await|new|return)\s+/, "").replace(/\s*\.\s*/g, ".").trim();
  const name = t.match(/^[\w$?.!]+(?:\[\d*\])?/)?.[0].replace(/[?!]/g, "").replace(/\.$/, "") ?? "…";
  const rest = t.slice(t.match(/^[\w$?.!]+(?:\[\d*\])?/)?.[0].length ?? 0);
  return name.slice(0, 60) + (/^\s*=/.test(rest) ? " = …" : /^\s*\(/.test(rest) ? "(…)" : "");
}

/** Puts the ways on the findings the rules made, and adds a finding where the rules saw nothing in that file. */
export function addTraces(findings, traces) {
  for (const t of traces) {
    const rule = RULE[t.kind]; if (!rule) continue;
    const same = findings.filter((f) => f.rule === rule);
    if (t.kind === "ai") { const f = same.find((x) => x.vendor === t.vendor && t.vendor); if (f) put(f, t); continue; } // the provider itself is found by the rules
    if (t.kind === "url") {
      const f = same.find((x) => x.detail.includes(` sent to ${t.vendor ? VENDORS.find((v) => v.id === t.vendor)?.urls?.find((u) => x.detail.includes(u)) ?? t.to : t.to}`));
      if (f) put(f, t); else findings.push(make(rule, t, `${t.data.map(word).join(", ")} sent to ${t.name}`));
      continue;
    }
    const here = same.filter((f) => f.file === t.file);
    const hit = here.find((f) => (f.lines ?? [f.line]).some((n) => t.lines.includes(n)));
    if (hit) { put(hit, t); continue; }
    if (here.length) continue; // already said about this file
    const what = t.data.map(word).join(", ");
    if (t.kind === "log") {
      const f = { ...make(rule, t, t.lines.length === 1 ? `${t.to}(${t.what}…) – ${what}` : `${t.lines.length} places (lines ${t.lines.slice(0, 6).join(", ")}${t.lines.length > 6 ? " …" : ""}) – ${what}`), line: t.lines[0], lines: t.lines };
      if (t.browser && /^console\./.test(t.to)) { f.severity = "warn"; f.detail += " – in the browser console"; }
      findings.push(f);
    } else {
      const f = make(rule, t, `${t.to.replace(".setItem", "")}${t.key ? ` key "${t.key}"` : ""} – ${what}`);
      if (t.data.some((c) => SPECIAL.test(c))) f.severity = "risk";
      findings.push(f);
    }
  }
  return findings;
}
const make = (rule, t, detail) => ({ rule, severity: RULES[rule].severity, title: RULES[rule].title, file: t.file, line: t.line, detail, path: t.path });
/** The longest way wins when several reach the same finding. */
const put = (f, t) => { if (t.path.length > 1 && (!f.path || f.path.length < t.path.length)) f.path = t.path; };

/** What each vendor receives, as far as the code shows. */
export function receives(id, traces) {
  const mine = traces.filter((t) => t.vendor === id);
  if (!mine.length) return null;
  const best = mine.toSorted((a, b) => b.path.length - a.path.length)[0];
  return { data: [...new Set(mine.flatMap((t) => t.data.map(word)))], file: best.file, line: best.line };
}

/** For the data map: at most 100, recipients before logs and storage. */
export const flowList = (traces) => traces.toSorted((a, b) => (a.kind === "log" || a.kind === "storage" ? 1 : 0) - (b.kind === "log" || b.kind === "storage" ? 1 : 0)).slice(0, MAX_FLOWS)
  .map((t) => ({ kind: t.kind, to: t.to, name: t.name, data: t.data.map(word), file: t.file, line: t.line, places: t.lines.length, path: t.path }));
