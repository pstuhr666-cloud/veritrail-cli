// Follows personal data through a JavaScript/TypeScript project: from where it comes in (a field, a request body, a
// Supabase/Prisma row) through variables, objects, templates and functions, also in other files, to where it leaves
// (log, browser storage, AI prompt, another company). The code is parsed, never executed. trace.js turns this into findings.
import * as ts from "./ts-parser.js";
import { classifyField, isPersonObject } from "./pii.js";
import { VENDORS } from "./vendors.js";
const K = ts.SyntaxKind;

export const snake = (s) => s.replace(/([a-z0-9])([A-Z])/g, "$1_$2").toLowerCase();
const NOT_DATA = /(^|_)(id|ids|uuid|key|count|length|size|status|types?|kinds?|valid|verified|error|errors|enabled|sent|exists|template|subject|label|placeholder|regex|schema|config|service|provider|url|path|token|hash|hashed|masked)$|^(is|has|should|can|show|set|on|handle|send|get|validate|use|no|with)_/;
const NOT_PERSON = /^(tool|file|pkg|package|project|repo|repository|vendor|rule|bucket|table|column|field|event|err|error|e|cmd|command|step|job|task|key|model|route|page|component|module|product|item|category|plan|tag|role|team|org|organization|company|city|country|store|shop|game|room|channel|template|node|el|element|input|target|env|config|options|props|theme|icon|process|window|document|navigator|constructor|class|func|fn|voice|agent|course|lesson|skill|technology|service|workflow|server|network|token|chain|wallet)s?$/i;
export const TALK = /^(messages|message|user_?message|prompt|user_?prompt|user_?input|input|conversation|chat|chat_?history|history|transcript|question|query|content)$/i;
export const CONTAINER = /^(data|body|user|users|profile|profiles|session|result|results|rows|row|items|item|record|records|payload|values|form|current|value|json|docs|list)$/i;
/** These calls hand the data on in the same or another shape. Any other unknown call is assumed to return something else. */
const KEEPS = /^(stringify|parse|String|toString|toLowerCase|toUpperCase|trim|trimStart|trimEnd|concat|join|slice|substring|substr|split|replace|replaceAll|normalize|encodeURIComponent|encodeURI|assign|filter|find|sort|reverse|flat|at|pop|shift|entries|values|from|fromEntries|padStart|padEnd|structuredClone|cloneDeep|render|renderAsync|renderToStaticMarkup|then|json|text|formData|data|parseAsync|safeParse|append|convertToCoreMessages|convertToModelMessages|useMemo|useRef|useState)$/;
/** Hashing, masking and encrypting ends the trail. */
export const CLEANS = /mask|redact|hash|encrypt|anonym|pseudonym|scrub|obfuscat|digest|sanitizeLog/i;
const HTTP = /^(fetch|ky|got|axios|\$fetch|ofetch)$/, VERB = /^(get|post|put|patch|request|delete)$/;
const GEN = /(chat\.completions\.(create|stream)|responses\.create|messages\.(create|stream)|embeddings\.create|completions\.create|createChatCompletion|createCompletion|generateContent(Stream)?|sendMessage(Stream)?)$/, GEN_FN = /^(generateText|streamText|generateObject|streamObject|embed|embedMany)$/;
const LOG = /^(console\.(log|info|warn|error|debug|table|dir)|(\w*\.)?(\w*[lL]og(ger)?)\.(info|warn|warning|error|debug|trace|log|fatal))$/;

const byPackage = (p) => VENDORS.find((v) => v.packages?.some((x) => x === p || p.startsWith(x + "/")) || v.prefixes?.some((x) => p.startsWith(x)));
export const byHost = (h) => VENDORS.find((v) => v.urls?.some((u) => h === u || h.endsWith("." + u) || (h + "/").startsWith(u)));

// A value: labels = personal data in it; fields = the same per property, when known; str = its fixed text, when known.
export const val = (labels = [], extra = {}) => ({ labels: new Map(labels.map((l) => [l.id, l])), ...extra });
export const NONE = val();
/** What else a value can be: fixed text, a vendor's client, a function … (the last ones only in flow-lang.js). */
const ALSO = ["str", "vendor", "supa", "fn", "setter", "inst", "cls", "mod", "base", "attr"];
export const merge = (a, b) => {
  if (a === b || b === NONE) return a; if (a === NONE) return b;
  const out = { labels: new Map([...b.labels, ...a.labels]), form: a.form || b.form };
  for (const k of ALSO) out[k] = a[k] ?? b[k];
  if (a.fields || b.fields) { out.fields = new Map(a.fields); for (const [k, v] of b.fields ?? []) out.fields.set(k, out.fields.has(k) ? merge(out.fields.get(k), v) : v); }
  if (out.labels.size > 40) out.labels = new Map([...out.labels].slice(0, 40));
  return out;
};
/** All data in a value, including its properties. */
export const all = (v, depth = 0) => { const m = new Map(v.labels); if (v.fields && depth < 5) for (const f of v.fields.values()) for (const [k, l] of all(f, depth + 1)) if (!m.has(k)) m.set(k, l); return m; };
export const size = (v, d = 0) => v.labels.size + ALSO.reduce((n, k) => n + (v[k] ? 1 : 0), 0) + (v.fields && d < 5 ? [...v.fields.values()].reduce((n, f) => n + 1 + size(f, d + 1), 0) : 0);

/** Is everything in b already in a? Then merging them teaches nothing, and the costly merge can be left out. */
export const covers = (a, b, d = 0) => {
  if (a === b || b === NONE) return true;
  for (const k of ALSO) if (b[k] != null && a[k] == null) return false;
  for (const k of b.labels.keys()) if (!a.labels.has(k)) return false;
  if (b.fields) for (const [k, f] of b.fields) { const g = a.fields?.get(k); if (!g || (d < 5 && !covers(g, f, d + 1))) return false; }
  return true;
};

/** Belongs to a company or a place, not to a person: the hotel's address, the clinic's number, the sender's mailbox. */
const COMPANY = /(^|_)(settings?|site|company|business|organi[sz]ation|org|hotel|clinic|venue|branch|store|shop|restaurant|office|warehouse|brand(ing)?|support|public|firm|supplier|merchant)(_|$)/i;
/** The same data next to it tells what a bare "name" is: { name, email } is a person, { name, privateKey } a machine. */
const PERSONAL_NEAR = /^(e_?mail|phone|telephone|tel|mobile|message|password|first_?name|last_?name|address|age|gender|birth\w*|dob|\w+_(email|phone))$/i, MACHINE_NEAR = /(private_?key|client_?secret|api_?key|service_?account)|^(owner|repo|branch)$/i;
/** The app's own endpoints that answer with a person. */
const PERSON_API = /\/(login|log-in|signin|sign-in|register|signup|sign-up|me|users?|profiles?|account|customers?|patients?|members?|contacts?)(\/|\?|$|\{)/i;

/** What kind of personal data a name stands for, or null. base: what it is a part of; near: is such a name next to it? */
export function category(name, { base, isPerson = false, near, text }) {
  const s = snake(name); if (/^[A-Z][A-Z0-9_]+$/.test(name) || NOT_DATA.test(s)) return null;
  const c = classifyField(name); if (!c || c.category === "credentials") return null;
  // A bare "name", an "address" of a machine and a person's reference say too little on their own.
  if (near(MACHINE_NEAR) || (s === "client_email" && /private_key|service_account/i.test(text))) return null;
  if (/^(name|display_name|nom)$/.test(s) && !isPerson && !near(PERSONAL_NEAR) && !(base && (isPersonObject(base) || /user|author|customer|patient|member|contact|profile/i.test(base)))) return null;
  if (base && /user_?agent/i.test(base)) return null;
  if (base && NOT_PERSON.test(base) && !/^(input|target|e|event|item)$/i.test(base)) return null;
  // The name of an error, checked as one in this file: e instanceof Error, catch (e).
  if (s === "name" && /^\w+$/.test(base ?? "") && new RegExp(`\\b${base}\\s+instanceof\\s+\\w*Error|catch\\s*\\(\\s*${base}\\b`).test(text)) return null;
  if (c.category === "patient_ref") return null;
  if (/^(phone|email|address|name|location)$/.test(c.category) && (COMPANY.test(snake(base ?? "")) || COMPANY.test(s))) return null;
  // An address or a position is personal only when something says whose it is: a person, a form about one, the browser's own position.
  if (/^(address|location)$/.test(c.category) && !isPerson && !(base && (isPersonObject(base) || /user|customer|patient|member|contact|profile|employee|guest|applicant|tenant|resident|shipping|billing|^coords$|^position$/i.test(base))) && !near(/^(e_?mail|phone|first_?name|last_?name|full_?name|birth\w*|dob|\w+_(email|phone))$/i)) return null;
  return c.category;
}

/** One file on its own (step A). */
export const flows = (path, text, opts) => project([{ path, text }], opts);

/** All files together (step B): what a file exports is known where it is imported. */
export function project(files, { ai = false, limitMs = 10_000 } = {}) {
  const until = Date.now() + limitMs;
  const world = { changed: true, version: 0, stack: [], owner: new Map(), mods: new Map(), ai, aliases: aliases(files) };
  const code = files.filter((f) => /\.(m|c)?(j|t)sx?$/.test(f.path) && !/\.d\.ts$/.test(f.path));
  for (const f of code) if (Date.now() < until) try { world.mods.set(f.path, analyse(f.path, f.text, world)); } catch { /* a file the parser cannot read is left out */ }
  world.resolve = (from, spec) => { const k = `${from}|${spec}`; world.seen ??= new Map(); if (!world.seen.has(k)) world.seen.set(k, find(world, from, spec)); return world.seen.get(k); };
  // Repeat until nothing new is learnt: a function can be called above, below or in another file than where it is written.
  let pass = 0;
  for (; world.changed && pass < 12 && Date.now() < until; pass++) { world.changed = false; for (const m of world.mods.values()) m.reset();
    // A file is read again only when it, or a file it builds on, has learnt something since it was last read.
    for (const m of world.mods.values()) { const at = world.version; if (m.seen !== undefined && newest(m) <= m.seen) continue; world.stack = [m]; m.pass(); m.seen = at; } }
  world.stack = [];
  for (const m of world.mods.values()) m.reset();
  const out = [...world.mods.values()].flatMap((m) => m.sinks()); project.passes = pass; return out;
}
/** The latest thing learnt in this file and all files it reads from, directly or through others. */
function newest(m) {
  let v = 0; const done = new Set([m]);
  for (const x of done) { if (x.version > v) v = x.version; for (const y of x.reads) done.add(y); }
  return v;
}
/** "@/lib/x" → which folders: from every tsconfig/jsconfig, and the usual src/ and root when there is none. */
function aliases(files) {
  const out = [];
  for (const f of files) if (/(^|\/)(ts|js)config[\w.]*\.json$/.test(f.path)) {
    const dir = f.path.includes("/") ? f.path.slice(0, f.path.lastIndexOf("/") + 1) : "", o = config(f)?.compilerOptions; if (!o) continue;
    const base = norm(dir + (o.baseUrl ?? "."));
    for (const [k, to] of Object.entries(o.paths ?? {})) for (const t of Array.isArray(to) ? to : []) out.push({ dir, key: k.replace(/\*$/, ""), star: k.endsWith("*"), to: norm(`${base}/${t.replace(/\*$/, "")}`) + (t.endsWith("/*") ? "/" : "") });
  }
  return out;
}
/** tsconfig.json with its comments and trailing commas, read by the same parser. */
function config(f) {
  const read = (n) => ts.isObjectLiteralExpression(n) ? Object.fromEntries(n.properties.filter((p) => ts.isPropertyAssignment(p) && ts.isStringLiteralLike(p.name)).map((p) => [p.name.text, read(p.initializer)]))
    : ts.isArrayLiteralExpression(n) ? n.elements.map(read) : ts.isStringLiteralLike(n) ? n.text : null;
  const e = ts.createSourceFile("c.ts", `(${f.text.replace(/^\uFEFF/, "")}\n)`, ts.ScriptTarget.Latest, true).statements[0]?.expression;
  return e && ts.isParenthesizedExpression(e) ? read(e.expression) : null;
}
const norm = (p) => { const o = []; for (const x of p.split("/")) { if (x === "" || x === ".") continue; if (x === "..") o.pop(); else o.push(x); } return o.join("/"); };
function find(world, from, spec) {
  const at = (p) => { p = norm(p); const bare = p.replace(/\.(m|c)?jsx?$/, ""); for (const q of [p, ...[p, bare].flatMap((b) => [".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", "/index.ts", "/index.tsx", "/index.js", "/index.jsx"].map((e) => b + e))]) if (world.mods.has(q)) return world.mods.get(q); return null; };
  if (spec.startsWith(".")) return at(from.slice(0, from.lastIndexOf("/") + 1) + spec);
  for (const a of world.aliases.filter((a) => from.startsWith(a.dir)).sort((a, b) => b.dir.length - a.dir.length)) if (a.star ? spec.startsWith(a.key) : spec === a.key) { const m = at(a.to + spec.slice(a.key.length)); if (m) return m; }
  if (/^[@~]\//.test(spec)) { let d = from; while (d.includes("/") || d) { d = d.includes("/") ? d.slice(0, d.lastIndexOf("/")) : ""; for (const x of ["", "src/", "app/"]) { const m = at(`${d}/${x}${spec.slice(2)}`); if (m) return m; } if (!d) break; } }
  return null;
}

function analyse(path, text, world) {
  const aiRepo = world.ai;
  const kind = /\.tsx$/.test(path) ? ts.ScriptKind.TSX : /\.(jsx|js|mjs|cjs)$/.test(path) ? ts.ScriptKind.JSX : ts.ScriptKind.TS;
  const sf = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, kind);
  const lines = new Map(), lineOf = (n) => { let l = lines.get(n); if (!l) lines.set(n, l = sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1); return l; };
  const src = (n) => n.getText(sf).replace(/\s+/g, " ").slice(0, 90);
  const isFn = (n) => ts.isFunctionLike(n) && n.body;
  const ai = /["'](openai|@anthropic-ai\/|@ai-sdk\/|ai|@google\/gen|@mistralai|groq-sdk|cohere|@langchain|langchain|replicate|ollama|llamaindex)|api\.(openai|anthropic|groq|mistral)\.|generativelanguage|openrouter\.ai|createChatCompletion/.test(text);
  const browser = /^\s*["']use client["']/m.test(text) || (/\.(tsx|jsx)$/.test(path) && !/(^|\/)(api|server)\//.test(path)) || /(^|\/)(hooks|components|contexts?)\//.test(path);

  const chatty = /chat|assistant|\buse-app\b/i.test(path + text.slice(0, 3000));
  /** Something new is known in a file: the files that build on it are looked at again. */
  const learnt = (m) => { m.version = ++world.version; world.changed = true; };

  // 1. Every name and the scope it belongs to.
  const scopes = new Map(), bindings = [];
  const isScope = (n) => ts.isSourceFile(n) || ts.isFunctionLike(n) || ts.isBlock(n) || ts.isForStatement(n) || ts.isForOfStatement(n) || ts.isForInStatement(n) || ts.isCatchClause(n) || ts.isCaseBlock(n);
  const scopeOf = (n) => { let p = n.parent; while (p && !isScope(p)) p = p.parent; return p ?? sf; };
  const declare = (scope, name, extra = {}) => { const m = scopes.get(scope) ?? scopes.set(scope, new Map()).get(scope); let b = m.get(name); if (!b) { b = { name, v: NONE, home: api, ...extra }; m.set(name, b); bindings.push(b); } return b; };
  const names = (pat, f) => { if (ts.isIdentifier(pat)) f(pat); else for (const e of pat.elements) if (ts.isBindingElement(e)) names(e.name, f); };
  const nodes = [], fnVal = (n) => { world.owner.set(n, api); return val([], { fn: n }); };
  const api = { path, version: 0, reads: new Set() };
  const reading = (m) => { world.stack.at(-1)?.reads.add(m); world.stack.push(m); };
  (function walk(n) {
    nodes.push(n);
    if (ts.isVariableDeclaration(n)) names(n.name, (i) => declare(ts.isCatchClause(n.parent) ? n.parent : scopeOf(n), i.text, { line: lineOf(i), node: i }));
    else if (ts.isParameter(n) && n.parent.body) names(n.name, (i) => declare(n.parent, i.text, { line: lineOf(i), param: true, node: i, text: n.type?.kind === K.StringKeyword }));
    else if (ts.isFunctionDeclaration(n) && n.name) declare(scopeOf(n), n.name.text, { line: lineOf(n) }).v = fnVal(n);
    else if (ts.isClassDeclaration(n) && n.name) declare(scopeOf(n), n.name.text, { line: lineOf(n), fixed: true }).v = classVal(n);
    else if (ts.isImportDeclaration(n) && n.importClause) {
      const from = n.moduleSpecifier.text, known = byPackage(from)?.id, c = n.importClause, add = (i, take) => { const vendor = known ?? (/^[.@~]/.test(from) && VENDORS.find((v) => v.id === i.text.toLowerCase())?.id); const b = declare(sf, i.text, { line: lineOf(i), fixed: true, from, take }); b.v = val([], vendor ? { vendor } : {}); };
      if (!c.isTypeOnly) { if (c.name) add(c.name, "default"); if (c.namedBindings) ts.isNamespaceImport(c.namedBindings) ? add(c.namedBindings.name, "*") : c.namedBindings.elements.forEach((e) => add(e.name, (e.propertyName ?? e.name).text)); }
    }
    ts.forEachChild(n, walk);
  })(sf);
  function members(n) { const m = new Map(); for (const x of n.members ?? n.properties) if ((ts.isMethodDeclaration(x) || ts.isGetAccessor(x)) && x.body && x.name) m.set(x.name.getText(sf), fnVal(x)); else if (ts.isPropertyDeclaration(x) && x.initializer && (ts.isArrowFunction(x.initializer) || ts.isFunctionExpression(x.initializer))) m.set(x.name.getText(sf), fnVal(x.initializer)); return m; }
  function classVal(n) { return val([], { fields: members(n), cls: true }); }
  const at = new Map(); // which name an identifier stands for never changes once the file is read
  const lookup = (id) => { let b = at.get(id); if (b === undefined) { let p = id.parent; b = null; while (p && !b) { b = scopes.get(p)?.get(id.text) ?? null; p = p.parent; } at.set(id, b); } return b; };

  // 2. What a name says about the data.
  const source = (cat, what, node, extra = {}) => ({ id: `${cat}:${what}:${path}:${lineOf(node)}`, cat, what, path: [{ file: path, line: lineOf(node), text: src(node) }], ...extra });
  /** Names declared or used next to this one: parameters of the function, keys of the same object or pattern. */
  const siblings = (node) => {
    let p = node; for (let i = 0; i < 6 && p; i++, p = p.parent) {
      if (ts.isObjectBindingPattern(p)) return p.elements.map((e) => (e.propertyName ?? e.name).getText(sf));
      if (ts.isObjectLiteralExpression(p)) return p.properties.map((e) => e.name?.getText(sf) ?? "");
      if (ts.isFunctionLike(p)) return p.parameters.flatMap((q) => { const o = []; names(q.name, (i) => o.push(i.text)); return o; });
    }
    return [];
  };
  const near = (node, re) => siblings(node).some((x) => re.test(snake(x)));
  /** What an imported name is, asked in the file it comes from. */
  const imported = (b) => { if (!b.take || b.v.vendor) { if (!b.take || !/^[.@~]/.test(b.from)) return b.v; } const m = world.resolve(path, b.from); if (!m) return b.v; const v = m.give(b.take); return v === NONE ? b.v : v; };
  const byName = (name, node, base, isPerson = false) => {
    const cat = category(name, { base, isPerson, text, near: (re) => near(node, re) }); if (!cat) return null;
    return source(cat, base ? `${base}.${name}` : name, node);
  };
  const step = (v, node, note) => { // remember the way: one step per place the data was handed on
    const one = (l) => { const last = l.path.at(-1), line = lineOf(node); return (last.line === line && last.file === path) || l.path.length > 9 ? l : { ...l, path: [...l.path, { file: path, line, text: note }] }; };
    if (!v.labels.size && !v.fields) return v;
    return { ...v, labels: new Map([...v.labels].map(([k, l]) => [k, one(l)])), ...(v.fields && { fields: new Map([...v.fields].map(([k, f]) => [k, { ...f, labels: new Map([...f.labels].map(([a, l]) => [a, one(l)])) }])) }) };
  };

  let memo = new Map(), returns = new Map(), depth = 0;
  const join = (b, v) => { if (b.fixed || covers(b.v, v)) return; const next = merge(b.v, v); if (size(next) > size(b.v) && size(next) < 400) { b.v = next; learnt(b.home); } };

  const prop = (v, name, node, baseName) => {
    if (v.fields?.has(name)) return v.fields.get(name);
    const s = snake(name);
    if (/^(length|size|id|ok|status|error|message_id|role|type|created_at|updated_at|token|model)$/.test(s)) return NONE;
    const out = val([], { vendor: v.vendor, supa: v.supa });
    const whole = [...v.labels.values()].filter((l) => l.whole);
    const named = byName(name, node, baseName, whole.some((l) => l.cat === "person"));
    if (named) { const l = whole[0] ? { ...named, path: [...whole[0].path, ...(whole[0].path.at(-1).line === lineOf(node) && whole[0].path.at(-1).file === path ? [] : named.path)] } : named; return { ...out, labels: new Map([[l.id, l]]) }; }
    if ((ai || (aiRepo && !/^(input|query|conversation)$/.test(s))) && TALK.test(s) && s !== "content" && whole.some((l) => l.cat === "request")) { const l = { ...source("conversation", name, node), ...(!ai && { weak: true }) }; return { ...out, labels: new Map([[l.id, l]]) }; }
    if (whole.length && (CONTAINER.test(name) || isPersonObject(name) || /^\d+$/.test(name))) return { ...out, labels: new Map(whole.map((l) => [l.id, l])) };
    // A part of plain text or a conversation is still that data; an unknown field of a row says nothing.
    const plain = [...v.labels.values()].filter((l) => !l.whole);
    return { ...out, labels: new Map(plain.filter((l) => l.cat === "conversation").map((l) => [l.id, l])) };
  };

  const bind = (pat, v, node, baseName) => {
    if (ts.isIdentifier(pat)) { const b = lookup(pat) ?? null; if (b) join(b, step(v, node, `${pat.text} = …`)); return; }
    pat.elements.forEach((e, i) => {
      if (!ts.isBindingElement(e)) return;
      if (e.dotDotDotToken) return bind(e.name, v, node);
      const key = ts.isArrayBindingPattern(pat) ? String(i) : (e.propertyName ?? e.name).getText(sf);
      let part = prop(v, key, e, baseName); if (e.initializer) part = merge(part, ev(e.initializer));
      bind(e.name, part, node, key);
    });
  };

  const callName = (n) => { const e = n.expression; return ts.isPropertyAccessExpression(e) ? e.name.text : ts.isIdentifier(e) ? e.text : ""; };
  const rootOf = (e) => { while (ts.isPropertyAccessExpression(e) || ts.isCallExpression(e) || ts.isElementAccessExpression(e) || ts.isNonNullExpression(e) || ts.isParenthesizedExpression(e) || ts.isAwaitExpression(e)) e = e.expression; return e; };
  const chain = (n) => { const out = []; let e = n; while (e) { if (ts.isCallExpression(e)) { out.unshift({ name: callName(e), args: e.arguments, node: e }); e = ts.isPropertyAccessExpression(e.expression) ? e.expression.expression : null; } else if (ts.isPropertyAccessExpression(e) || ts.isAwaitExpression(e) || ts.isParenthesizedExpression(e)) e = e.expression; else e = null; } return out; };

  /** Rows read from Supabase or Prisma: which columns, from which table. */
  const rows = (n) => {
    const c = chain(n), from = c.find((x) => x.name === "from"), sel = c.find((x) => x.name === "select");
    if (from && sel && from.args[0] && ts.isStringLiteralLike(from.args[0])) {
      const table = from.args[0].text, cols = sel.args[0] && ts.isStringLiteralLike(sel.args[0]) ? sel.args[0].text : "*";
      const list = cols.replace(/\([^)]*\)/g, "").split(",").map((x) => x.trim().split(":").pop().trim()).filter(Boolean);
      const single = c.some((x) => /^(single|maybeSingle)$/.test(x.name)) ? "row" : "rows";
      const person = isPersonObject(table.replace(/^user_/, "")) || /user|profile|customer|patient|member|contact|lead/i.test(table);
      const hit = list.filter((x) => x !== "*" && byName(x, n, person ? "user" : undefined));
      if (hit.length || (list.includes("*") && person)) return val([], { fields: new Map([["data", val([source("person", `${table}(${hit.join(", ") || "*"})`, n, { whole: true, table, single })])]]) });
      return val([], { fields: new Map([["data", NONE]]) });
    }
    if (/\.(findMany|findUnique|findFirst|findUniqueOrThrow|findFirstOrThrow)$/.test(n.expression.getText(sf)) && ts.isPropertyAccessExpression(n.expression) && ts.isPropertyAccessExpression(n.expression.expression)) {
      const model = n.expression.expression.name.text; if (isPersonObject(model)) return val([source("person", `${model} (database)`, n, { whole: true, table: model })]);
    }
    if (/auth\.(getUser|getSession)$/.test(n.expression.getText(sf)) || /^(currentUser|getServerSession|auth|useUser|useSession)$/.test(callName(n))) return val([source("person", "signed-in user", n, { whole: true })]);
    if (/^(req|request|c\.req|ctx\.req|event\.request)$/.test(n.expression.expression?.getText(sf) ?? "") && /^(json|formData|text)$/.test(callName(n))) return val([source("request", "request body", n, { whole: true })], { form: true });
    return null;
  };

  function ev(n) {
    if (!n) return NONE;
    if (memo.has(n)) return memo.get(n);
    memo.set(n, NONE); if (depth > 60) return NONE; // recursion ends here
    depth++; const v = ev2(n); depth--; memo.set(n, v); return v;
  }
  function ev2(n) {
    switch (n.kind) {
      case K.StringLiteral: case K.NoSubstitutionTemplateLiteral: return val([], { str: n.text });
      case K.TemplateExpression: { let v = NONE, s = n.head.text; for (const p of n.templateSpans) { const x = ev(p.expression); v = merge(v, val([...all(x).values()])); s += (x.str ?? "{}") + p.literal.text; } return { ...v, labels: v.labels, str: s }; }
      case K.Identifier: {
        const b = lookup(n); if (!b) return NONE; if (b.fixed) return imported(b);
        // The name alone tells it for a parameter, or when we could not see where the value came from.
        if (!b.v.labels.size && !b.v.fields && (b.v.str == null || (b.param && (!b.v.str || b.v.str.includes("{}")))) && !b.v.fn && !b.v.vendor && !b.literal) {
          const l = byName(b.name, b.node ?? n); if (l) { l.id = `${l.cat}:${b.name}:${path}:${b.line}`; l.path = [{ file: path, line: b.line, text: b.name }]; return val([l]); }
          if (b.param && /^form_?data$/i.test(snake(b.name))) return val([{ id: `request:form:${path}:${b.line}`, cat: "request", what: "form", whole: true, path: [{ file: path, line: b.line, text: b.name }] }], { form: true });
          if (isPersonObject(b.name) && !b.text && !/^(client|contact|lead|booking)s?$/i.test(b.name) && !b.setterOf) return val([{ id: `person:${b.name}:${path}:${b.line}`, cat: "person", what: b.name, whole: true, path: [{ file: path, line: b.line, text: b.name }] }]);
          if ((ai || (aiRepo && chatty)) && (b.param || b.state) && /^(messages|chat_messages|user_?message|prompt|question|transcript|chat|conversation|chat_history)$/i.test(snake(b.name))) return val([{ id: `conversation:${b.name}:${path}:${b.line}`, cat: "conversation", what: b.name, path: [{ file: path, line: b.line, text: b.name }] }]);
        }
        return b.v;
      }
      case K.PropertyAccessExpression: {
        const t = n.expression.getText(sf); if (/^(req|request)$/.test(t) && n.name.text === "body") return val([source("request", "request body", n, { whole: true })]);
        const base = ts.isIdentifier(n.expression) ? n.expression.text : ts.isPropertyAccessExpression(n.expression) ? n.expression.name.text : undefined;
        if (t === "process.env" || /^(window|document|navigator|location|styles?|theme|z|yup|t|i18n|Schema)$/.test(t)) return NONE;
        const b = ts.isIdentifier(n.expression) ? lookup(n.expression) : null; if (b?.fixed) { const v = imported(b); return v.fields?.get(n.name.text) ?? val([], { vendor: v.vendor }); }
        return prop(ev(n.expression), n.name.text, n, base);
      }
      case K.ElementAccessExpression: { const a = n.argumentExpression; return a && ts.isStringLiteralLike(a) ? prop(ev(n.expression), a.text, n, ts.isIdentifier(n.expression) ? n.expression.text : undefined) : ev(n.expression); }
      case K.ObjectLiteralExpression: {
        const fields = new Map(); let v = NONE;
        for (const p of n.properties) {
          if (ts.isMethodDeclaration(p) && p.body) fields.set(p.name.getText(sf), fnVal(p));
          else if (ts.isPropertyAssignment(p)) fields.set(p.name.getText(sf).replace(/["']/g, ""), ev(p.initializer));
          else if (ts.isShorthandPropertyAssignment(p)) fields.set(p.name.text, shorthand(p));
          else if (ts.isSpreadAssignment(p)) { const s = ev(p.expression); v = merge(v, val([...s.labels.values()])); for (const [k, f] of s.fields ?? []) fields.set(k, f); }
        }
        return { ...v, labels: v.labels, fields };
      }
      case K.ArrayLiteralExpression: { let v = NONE; for (const e of n.elements) v = merge(v, ev(ts.isSpreadElement(e) ? e.expression : e)); return v; }
      case K.AwaitExpression: case K.ParenthesizedExpression: case K.AsExpression: case K.NonNullExpression: case K.SatisfiesExpression: case K.TypeAssertionExpression: case K.SpreadElement: return ev(n.expression);
      case K.ConditionalExpression: return merge(ev(n.whenTrue), ev(n.whenFalse));
      case K.BinaryExpression: {
        const o = n.operatorToken.kind;
        if (o === K.PlusToken) { const a = ev(n.left), b = ev(n.right); return { ...val([...all(a).values(), ...all(b).values()]), str: a.str != null || b.str != null ? (a.str ?? "{}") + (b.str ?? "{}") : undefined }; }
        if (o === K.BarBarToken || o === K.QuestionQuestionToken) return merge(ev(n.left), ev(n.right));
        if (o === K.AmpersandAmpersandToken || o === K.EqualsToken) return ev(n.right);
        return NONE;
      }
      case K.ArrowFunction: case K.FunctionExpression: return fnVal(n);
      case K.ThisKeyword: { let p = n.parent; while (p && !ts.isClassLike(p) && !ts.isObjectLiteralExpression(p)) p = p.parent; if (!p) return NONE;
        const m = members(p); // with what the class keeps: private client = new Stripe(…), or set in the constructor
        for (const x of p.members ?? []) {
          if (ts.isPropertyDeclaration(x) && x.initializer && !m.has(x.name.getText(sf))) { const v = ev(x.initializer); if (v.vendor || v.fields) m.set(x.name.getText(sf), v); }
          if (ts.isConstructorDeclaration(x)) for (const q of x.body?.statements ?? []) if (ts.isExpressionStatement(q) && ts.isBinaryExpression(q.expression) && ts.isPropertyAccessExpression(q.expression.left) && q.expression.left.expression.kind === K.ThisKeyword) { const v = ev(q.expression.right); if (v.vendor || v.fields) m.set(q.expression.left.name.text, v); }
        }
        return val([], { fields: m }); }
      case K.JsxElement: case K.JsxSelfClosingElement: case K.JsxFragment: {
        const v = [], open = ts.isJsxElement(n) ? n.openingElement : n; // what is written into the markup, e.g. an email template
        for (const a of open.attributes?.properties ?? []) { const e = ts.isJsxSpreadAttribute(a) ? a.expression : a.initializer?.expression; if (e && !ts.isFunctionLike(e)) v.push(...all(ev(e)).values()); }
        for (const c of n.children ?? []) { const e = ts.isJsxExpression(c) ? c.expression : c; if (e && !ts.isJsxText(e)) v.push(...all(ev(e)).values()); }
        return v.length ? val(v) : NONE;
      }
      case K.NewExpression: { const c = ev(n.expression), a = (n.arguments ?? []).map(ev); if (c.vendor) return val([], { vendor: c.vendor }); if (c.cls) return val([], { fields: c.fields }); return /^(Error|FormData|Date|Map|Set)$/.test(n.expression.getText(sf)) || !a.length ? NONE : /^(URLSearchParams|Blob|Request|URL)$/.test(n.expression.getText(sf)) ? merge(val([...a.flatMap((x) => [...all(x).values()])]), { ...NONE, str: a[0]?.str }) : NONE; }
      case K.CallExpression: return call(n);
    }
    return NONE;
  }
  const shorthand = (p) => { const fake = { text: p.name.text, parent: p.parent }; const b = lookup(fake); if (!b) return NONE; const had = memo.get(p.name); if (had) return had; const v = ev2Ident(p.name, b); return v; };
  const ev2Ident = (id) => ev(id);

  /** Runs a function of this file with these arguments; the answer is what its return statements carry. */
  const given = new Map(); // function -> everything any caller ever passed in
  /** A helper like trim(x) is called with many people's data: this call gets back only what this call put in. */
  const only = (v, drop, d = 0) => (!v.labels.size && !v.fields) || d > 5 ? v : { ...v, labels: new Map([...v.labels].filter(([k]) => !drop.has(k))), ...(v.fields && { fields: new Map([...v.fields].map(([k, f]) => [k, only(f, drop, d + 1)])) }) };
  function run(fn, args, node, label) {
    const mine = new Set(args.flatMap((a) => [...all(a).keys()])), ever = given.get(fn) ?? given.set(fn, new Set()).get(fn); for (const k of mine) if (!ever.has(k)) { ever.add(k); api.version = ++world.version; }
    return only(run2(fn, args, node, label), new Set([...ever].filter((k) => !mine.has(k))));
  }
  function run2(fn, args, node, label) {
    fn.parameters.forEach((p, i) => { const a = p.dotDotDotToken ? args.slice(i).reduce(merge, NONE) : args[i]; if (a && a !== NONE) bind(p.name, node ? step(a, node, label) : a, p); });
    if (!ts.isBlock(fn.body)) return ev(fn.body);
    return returns.get(fn) ?? NONE;
  }
  /** A function of any file: the arguments remember this call, then go on in the file that has the function. */
  const enter = (fn, args, node, label) => { const m = world.owner.get(fn); return !m || m === api ? run(fn, args, node, label) : m.run(fn, args.map((a) => (a === NONE ? a : step(a, node, label))), null, label); };
  function call(n) {
    const name = callName(n), full = n.expression.getText(sf), args = n.arguments.map(ev);
    if (CLEANS.test(name)) return NONE;
    const db = rows(n); if (db) return db;
    if (HTTP.test(full) || (/^(axios|ky|got|api|http|client|apiClient|axiosInstance|API)\./.test(full) && VERB.test(name))) {
      const u = args[0]?.str, host = u?.match(/^https?:\/\/([\w.-]+)/)?.[1];
      return u && PERSON_API.test(u) && (!host || /localhost|127\.0/.test(host) || u.startsWith("{}")) ? val([source("person", `answer from ${u.replace(/^\{\}/, "").slice(0, 40)}`, n, { whole: true })]) : NONE;
    }
    const target = ts.isIdentifier(n.expression) ? ev(n.expression) : NONE;
    if (target.setter) { join(target.setter, step(args[0]?.fn ? enter(args[0].fn, [], n, name) : args[0] ?? NONE, n, `${name}(…)`)); return NONE; }
    if (target.fn && target.fn.body) return enter(target.fn, args, n, `${name}(…)`);
    if (/^(createClient|createServerClient|createBrowserClient|createOpenAI|createAnthropic|twilio|Stripe)$/.test(name) && target.vendor) return val([], { vendor: target.vendor });
    if (name === "require" && args[0]?.str && /^[.@~]/.test(args[0].str)) { const m = world.resolve(path, args[0].str); if (m) return m.give("*"); }
    if (/^require$/.test(name) && args[0]?.str) return val([], { vendor: byPackage(args[0].str)?.id });
    if (/^useState$/.test(name.replace(/^React\./, ""))) return val([], { fields: new Map([["0", args[0]?.fn ? { ...run(args[0].fn, [], n, ""), str: undefined } : args[0] ?? NONE]]) });
    if (ts.isPropertyAccessExpression(n.expression)) {
      const self = ev(n.expression.expression), cb = args[0]?.fn, method = self.fields?.get(name)?.fn;
      if (method?.body) return enter(method, args, n, `${name}(…)`);
      if (self.form && name === "get" && args[0]?.str) { const l = byName(args[0].str, n) ?? (/^name$/.test(args[0].str) ? source("name", "form.name", n) : null); return l ? val([l]) : NONE; }
      if (cb && /^(map|flatMap|forEach|filter|find|some|every|reduce|then|sort)$/.test(name)) { const item = name === "reduce" ? [NONE, self] : [self]; const r = enter(cb, item, n, `.${name}(…)`); return /^(map|flatMap|then)$/.test(name) ? r : /^(filter|find|sort)$/.test(name) ? self : NONE; }
      if (/^(push|unshift|append|set)$/.test(name) && ts.isIdentifier(n.expression.expression)) { const b = lookup(n.expression.expression); if (b) for (const a of args) join(b, step(a, n, `${b.name}.${name}(…)`)); }
      if (KEEPS.test(name)) return /^(stringify|assign|parse|values|entries|from|fromEntries|parseAsync|safeParse)$/.test(name) ? { ...args.reduce(merge, self) } : merge(val([...self.labels.values()], { fields: self.fields, str: self.str, form: self.form }), name === "concat" ? args.reduce(merge, NONE) : NONE);
      return val([], { vendor: self.vendor });
    }
    if (KEEPS.test(name)) return args.reduce(merge, NONE);
    if (/prompt/i.test(name)) return val([...args.reduce((m, a) => new Map([...m, ...all(a)]), new Map()).values()]);
    return target.vendor ? val([], { vendor: target.vendor }) : NONE;
  }

  // 3. What this file hands out.
  const exportsOf = new Map(), stars = [];
  for (const n of sf.statements) {
    const pub = ts.canHaveModifiers(n) && ts.getModifiers(n)?.some((m) => m.kind === K.ExportKeyword), def = pub && ts.getModifiers(n).some((m) => m.kind === K.DefaultKeyword);
    if (pub && ts.isVariableStatement(n)) for (const d of n.declarationList.declarations) names(d.name, (i) => exportsOf.set(i.text, () => ev(i)));
    else if (pub && (ts.isFunctionDeclaration(n) || ts.isClassDeclaration(n))) { const get = () => (ts.isClassDeclaration(n) ? classVal(n) : n.body ? fnVal(n) : NONE); if (n.name) exportsOf.set(n.name.text, get); if (def) exportsOf.set("default", get); }
    else if (ts.isExportAssignment(n)) exportsOf.set("default", () => ev(n.expression));
    else if (ts.isExportDeclaration(n)) {
      const from = n.moduleSpecifier?.text;
      if (!n.exportClause) stars.push(from);
      else if (ts.isNamedExports(n.exportClause)) for (const e of n.exportClause.elements) { const take = (e.propertyName ?? e.name).text; exportsOf.set(e.name.text, from ? () => world.resolve(path, from)?.give(take) ?? val([], { vendor: byPackage(from)?.id }) : () => ev(e.propertyName ?? e.name)); }
    } else if (ts.isExpressionStatement(n) && ts.isBinaryExpression(n.expression)) {
      const l = n.expression.left.getText(sf), right = n.expression.right, m = l.match(/^(?:module\.)?exports(?:\.(\w+))?$/);
      if (m) exportsOf.set(m[1] ?? "module", () => ev(right));
    }
  }
  let giving = 0;
  api.give = (name) => {
    if (giving > 12) return NONE; giving++; reading(api);
    try {
      if (name === "*" || (name === "default" && !exportsOf.has("default"))) { if (exportsOf.has("module")) return exportsOf.get("module")(); if (name === "default") return NONE; return val([], { fields: new Map([...exportsOf].map(([k, f]) => [k, f()])) }); }
      if (exportsOf.has(name)) return exportsOf.get(name)();
      for (const s of stars) { const v = s && world.resolve(path, s)?.give(name); if (v && v !== NONE) return v; }
      return exportsOf.has("module") ? exportsOf.get("module")().fields?.get(name) ?? NONE : NONE;
    } finally { giving--; world.stack.pop(); }
  };
  api.run = (fn, args, node, label) => { reading(api); try { return run(fn, args, node, label); } finally { world.stack.pop(); } };
  api.reset = () => { memo = new Map(); };
  const work = nodes.filter((n) => (ts.isVariableDeclaration(n) && n.initializer) || (ts.isBinaryExpression(n) && [K.EqualsToken, K.PlusEqualsToken].includes(n.operatorToken.kind)) || (ts.isForOfStatement(n) && ts.isVariableDeclarationList(n.initializer)) || (ts.isReturnStatement(n) && n.expression) || ts.isCallExpression(n));
  api.pass = () => {
    for (const n of work) {
      if (ts.isVariableDeclaration(n) && n.initializer) {
        const i = n.initializer;
        if (ts.isIdentifier(n.name)) { const b = lookup(n.name); if (b && (ts.isLiteralExpression(i) || /^process\.env\b|^import\.meta\.env\b/.test(i.getText(sf)) || i.kind === K.TrueKeyword || i.kind === K.FalseKeyword || ts.isNumericLiteral(i) || ts.isNewExpression(i) || ts.isObjectLiteralExpression(i) || ts.isArrayLiteralExpression(i) || ts.isJsxElement(i) || (ts.isCallExpression(i) && /^(useForm|useRef|createContext|z|useTranslation|parseInt|Number|Boolean|require|createClient)/.test(i.expression.getText(sf))))) b.literal = true; }
        if (ts.isArrayBindingPattern(n.name) && ts.isCallExpression(i) && /(^|\.)useState$/.test(i.expression.getText(sf))) {
          const [a, s] = n.name.elements; const b = a && ts.isBindingElement(a) && ts.isIdentifier(a.name) ? lookup(a.name) : null;
          if (b) { b.state = true; join(b, ev(i).fields?.get("0") ?? NONE); if (b.v.str === "") b.v = { ...b.v, str: undefined }; }
          if (b && s && ts.isBindingElement(s) && ts.isIdentifier(s.name)) { const sb = lookup(s.name); sb.setterOf = b; if (!sb.v.setter) { sb.v = val([], { setter: b }); learnt(api); } }
        } else bind(n.name, ev(i), n, ts.isIdentifier(i) ? i.text : ts.isPropertyAccessExpression(i) ? i.name.text : undefined);
      } else if (ts.isBinaryExpression(n) && [K.EqualsToken, K.PlusEqualsToken].includes(n.operatorToken.kind)) {
        if (ts.isIdentifier(n.left)) bind(n.left, ev(n.right), n);
        else if (ts.isObjectLiteralExpression(n.left)) { const v = ev(n.right); for (const p of n.left.properties) if (ts.isShorthandPropertyAssignment(p)) { const b = lookup({ text: p.name.text, parent: p.parent }); if (b) join(b, step(prop(v, p.name.text, p), n, `${p.name.text} = …`)); } }
        else if (ts.isPropertyAccessExpression(n.left) && ts.isIdentifier(n.left.expression)) { const b = lookup(n.left.expression); const r = ev(n.right); if (b && r !== NONE) join(b, val([], { fields: new Map([[n.left.name.text, step(r, n, src(n.left) + " = …")]]) })); }
      } else if (ts.isForOfStatement(n) && ts.isVariableDeclarationList(n.initializer)) bind(n.initializer.declarations[0].name, ev(n.expression), n);
      else if (ts.isReturnStatement(n) && n.expression) { let p = n.parent; while (p && !ts.isFunctionLike(p)) p = p.parent; const v = ev(n.expression), old = returns.get(p) ?? NONE, next = !p || covers(old, v) ? old : merge(old, v); if (p && next !== old && size(next) > size(old)) { returns.set(p, next); learnt(api); } }
      else if (ts.isCallExpression(n)) ev(n);
    }
  };

  // 4. The places where data leaves.
  api.sinks = () => { const out = [];
  const add = (kind, n, labels, to, extra = {}) => {
    const list = [...labels.values()].filter((l) => !l.weak || kind === "ai");
    if (!list.length) return;
    out.push({ file: path, line: lineOf(n), kind, to, browser, data: [...new Set(list.map((l) => l.cat))], from: list.slice(0, 6).map((l) => ({ cat: l.cat, what: l.what, table: l.table, path: l.path.at(-1).line === lineOf(n) && l.path.at(-1).file === path ? l.path : [...l.path, { file: path, line: lineOf(n), text: src(n) }] })), ...extra });
  };
  const everything = (args) => new Map(args.flatMap((a) => [...all(ev(a))]));
  for (const n of nodes) {
    // An address at another company with personal data in it, also when no call shows (an <img>, a link).
    if (ts.isTemplateExpression(n) && /^https?:\/\/[\w.-]+\.\w+/.test(n.head.text)) { let p = n.parent; while (p && !ts.isCallExpression(p) && !ts.isBlock(p)) p = p.parent; const host = n.head.text.match(/^https?:\/\/([\w.-]+)/)[1]; if (!(p && ts.isCallExpression(p) && HTTP.test(p.expression.getText(sf)))) add("url", n, all(ev(n)), byHost(host)?.id ?? host); }
    if (!ts.isCallExpression(n)) continue;
    const full = n.expression.getText(sf).replace(/\?\./g, ".").replace(/\s+/g, ""), name = callName(n), args = [...n.arguments];
    if (LOG.test(full)) { add("log", n, everything(args), full); continue; }
    if (/(^|\.)(localStorage|sessionStorage|AsyncStorage)\.setItem$/.test(full) || /^Cookies\.set$/.test(full)) { add("storage", n, everything(args.slice(1)), full, { key: ev(args[0]).str }); continue; }
    const c = chain(n), table = c.find((x) => x.name === "from")?.args[0];
    if (/^(insert|upsert|update)$/.test(name) && table && ts.isStringLiteralLike(table)) { add("database", n, everything(args), `table ${table.text}`); continue; }
    if (/^(\w*prisma|db|tx)\.\w+\.(create|createMany|update|upsert)$/i.test(full)) { add("database", n, everything(args), `table ${full.split(".")[1]}`); continue; }
    if (/\.sendMail$/.test(full)) { add("vendor", n, everything(args), "smtp"); continue; }
    const near1 = ts.isPropertyAccessExpression(n.expression) ? ev(n.expression.expression) : ev(n.expression), recv = near1.vendor ? near1 : ts.isPropertyAccessExpression(n.expression) ? ev(rootOf(n.expression)) : near1;
    if ((KEEPS.test(name) && name !== "append") || /^(map|flatMap|forEach|push|get|catch|finally|on|test|includes|has)$/.test(name) || near1.fields?.get(name)?.fn) continue;
    if ((GEN.test(full) && (ai || recv.vendor)) || (GEN_FN.test(full) && ai)) { add("ai", n, everything(args), VENDORS.find((v) => v.id === recv.vendor && v.category === "ai")?.id ?? "ai"); continue; }
    const http = HTTP.test(full) || (/^(axios|ky|got)\./.test(full) && VERB.test(name));
    if (http && args[0]) {
      const u = ev(args[0]), host = u.str?.match(/^https?:\/\/([\w.-]+)/)?.[1]; if (!host || /localhost|127\.0\.0\.1/.test(host)) continue;
      const v = byHost(host), inUrl = all(u);
      if (inUrl.size) add("url", n, inUrl, v?.id ?? host);
      add(v?.category === "ai" ? "ai" : "vendor", n, everything(args.slice(1)), v?.id ?? host); continue;
    }
    if (recv.vendor) { const v = VENDORS.find((x) => x.id === recv.vendor); if (v.category === "database") { if (/^(insert|upsert|update|create|add|setDoc|addDoc|set)$/.test(name)) add("database", n, everything(args), v.id); } else if (args.length && !/^(constructEvent|constructEventAsync|createClient|useUser|auth|currentUser|init|Resend|useSession|clerkMiddleware)$/.test(name)) add("vendor", n, everything(args), v.id); }
  }
  return out;
  };
  return api;
}
