// Reads Python, PHP, C# and Ruby into one small tree that flow-lang.js can follow data through. It is not a compiler:
// it knows names, calls, assignments, functions and classes, and steps over what it does not understand. Nothing is run.
//
// Expressions: str { v, parts } · id { n } · get { o, n } · idx { o, i } · call { f, args: [{ n, v }], block } ·
//   new { c, args, init } · obj { f: [[key, value]] } · arr { e } · bin { op, a, b } · set { to, v, op } ·
//   fn { params, body } · comp { v, fors } · seq { body } · none
// Statements: the same, plus ret { v } · each { to, it, body } · def (a named fn) · class { n, bases, body } · use { n, from, as }

const LANG = { py: "py", php: "php", cs: "cs", rb: "rb" };
export const langOf = (path) => /\.blade\.php$/.test(path) ? null : LANG[path.match(/\.(\w+)$/)?.[1]] ?? null;

const OPS = {
  py: ["**=", "//=", ">>=", "<<=", "...", ":=", "->", "**", "//", "<<", ">>", "<=", ">=", "==", "!=", "+=", "-=", "*=", "/=", "%=", "&=", "|=", "^=", "@="],
  php: ["<=>", "**=", "...", "<<=", ">>=", "===", "!==", "??=", "?->", "->", "=>", "::", "++", "--", "<=", ">=", "==", "!=", "<>", "&&", "||", "??", "?:", "+=", "-=", "*=", "/=", ".=", "%=", "&=", "|=", "^=", "<<", ">>", "**"],
  cs: ["??=", "=>", "?.", "??", "::", "++", "--", "<=", ">=", "==", "!=", "&&", "||", "+=", "-=", "*=", "/=", "%=", "&=", "|=", "^=", "->", ".."],
  rb: ["<=>", "===", "**=", "...", "<<=", ">>=", "&&=", "||=", "=>", "->", "::", "&.", "..", "**", "==", "!=", ">=", "<=", "&&", "||", "=~", "!~", "+=", "-=", "*=", "/=", "%=", "|=", "&=", "^=", "<<", ">>"],
};
const WORD = /[A-Za-z_\u0080-\uffff][\w\u0080-\uffff]*/y, NUM = /(0[xXbBoO][\da-fA-F_]+|\d[\d_]*(\.\d[\d_]*|\.(?![\w.]))?([eE][+-]?\d+)?)[A-Za-z]*/y;
const CLOSE = { "(": ")", "[": "]", "{": "}", "<": ">" };

/** Tokens: t (id, var, key, str, num, op), v, line, nl (first on its line), col (its indentation), sp (space before it). */
export function lex(src, lang, line = 1) {
  const out = []; let i = 0, nl = true, sp = false, col = 0, start = 0; const heredocs = [];
  const push = (t, v, extra) => { out.push({ t, v, line, nl, sp, col, ...extra }); nl = false; sp = false; };
  const lines = (s) => { for (const c of s) if (c === "\n") line++; };
  /** Reads text up to `end`, with the expressions written inside it. */
  const string = (end, { raw = false, mode = "", dbl = false, open = null } = {}) => {
    const at = line; let v = "", nest = 0; const parts = [];
    while (i < src.length) {
      const c = src[i];
      if (open && c === open) nest++; else if (open && c === end && nest) { nest--; v += c; i++; continue; }
      if (src.startsWith(end, i)) { if (dbl && src.startsWith(end + end, i)) { v += end; i += 2; continue; } i += end.length; break; }
      if (c === "\n") { line++; if (end.length === 1 && lang === "py") break; }
      if (c === "\\" && raw && lang === "py") { if (src[i + 1] === "\n") line++; v += c + (src[i + 1] ?? ""); i += 2; continue; }
      if (c === "\\" && !raw) { if (src[i + 1] === "\n") line++; v += src[i + 1] ?? ""; i += 2; continue; }
      const hole = (open) => { // from after the opening brace to its closing one
        let d = 1, j = open, q = null, cut = -1;
        for (; j < src.length; j++) { const x = src[j]; if (q) { if (x === "\\") j++; else if (x === q) q = null; continue; } if (x === '"' || x === "'") { q = x; continue; } if ("([{".includes(x)) d++; else if (")]}".includes(x)) { if (--d === 0) break; } else if (d === 1 && cut < 0 && ((x === ":" && src[j + 1] !== ":" && src[j - 1] !== ":" && /py|cs/.test(lang)) || (x === "!" && lang === "py" && src[j + 1] !== "="))) cut = j; }
        parts.push({ src: src.slice(open, cut > -1 ? cut : j), line }); v += "{}"; lines(src.slice(open, j)); i = j + 1;
      };
      if (mode === "$$") { if (c === "{" && src[i + 1] === "{") { const from = i + 2; hole(from); if (src[i] === "}") i++; continue; } v += c; i++; continue; }
      if ((mode === "f" || mode === "$") && c === "{") { if (src[i + 1] === "{") { v += "{"; i += 2; continue; } hole(i + 1); continue; }
      if (mode === "rb" && c === "#" && src[i + 1] === "{") { hole(i + 2); continue; }
      if (mode === "php") {
        if (c === "{" && src[i + 1] === "$") { hole(i + 1); continue; }
        const m = c === "$" && src.slice(i, i + 160).match(/^\$[A-Za-z_]\w*(->[A-Za-z_]\w*|\[(\w+|'[^']*'|\$\w+)\])?/);
        if (m) { parts.push({ src: m[0].replace(/\[([A-Za-z_]\w*)\]/, "['$1']"), line }); v += "{}"; i += m[0].length; continue; }
      }
      v += c; i++;
    }
    out.push({ t: "str", v, parts, line: at, nl, sp, col }); nl = false; sp = false;
  };
  const operand = () => { const p = out.at(-1); return !p || (p.t === "op" && !/^[)\]}]$/.test(p.v)) || p.t === "key" || (p.t === "id" && /^(return|if|unless|and|or|not|when|in|puts|elsif|while|until|then|do)$/.test(p.v)); };
  let code = lang !== "php" || line > 1 || !/<\?/.test(src);
  while (i < src.length) {
    if (!code) { const m = /<\?(php|=)?/g; m.lastIndex = i; const x = m.exec(src); if (!x) break; lines(src.slice(i, x.index)); i = x.index + x[0].length; code = true; nl = true; if (x[1] === "=") push("id", "echo"); continue; }
    const c = src[i];
    if (c === "\n") {
      i++; line++; nl = true; start = i; sp = true;
      if (heredocs.length) for (const h of heredocs.splice(0)) { // Ruby: the text starts on the next line
        let body = "", at = line;
        while (i < src.length) { let e = src.indexOf("\n", i); if (e < 0) e = src.length; const l = src.slice(i, e); i = e + 1; line++; if (l.trim() === h.id) break; body += l + "\n"; }
        const sub = h.raw ? [] : [...body.matchAll(/#\{([^{}]*(?:\{[^{}]*\}[^{}]*)*)\}/g)]; h.tok.v = h.raw ? body : body.replace(/#\{([^{}]*(?:\{[^{}]*\}[^{}]*)*)\}/g, "{}"); h.tok.parts = sub.map((m) => ({ src: m[1], line: at + body.slice(0, m.index).split("\n").length - 1 }));
      }
      col = 0; while (src[i] === " " || src[i] === "\t") { col += src[i] === "\t" ? 8 - (col % 8) : 1; i++; }
      if (lang === "rb" && i === start && src.startsWith("=begin", i)) { const e = src.indexOf("\n=end", i); const to = e < 0 ? src.length : e + 5; lines(src.slice(i, to)); i = to; }
      continue;
    }
    if (/\s/.test(c)) { i++; sp = true; continue; }
    if (c === "\\" && src[i + 1] === "\n") { i += 2; line++; sp = true; continue; }
    if (lang === "php" && c === "?" && src[i + 1] === ">") { i += 2; code = false; push("op", ";"); continue; }
    if (c === "#" && lang === "php" && src[i + 1] === "[") { let d = 0; i++; do { if (src[i] === "[") d++; if (src[i] === "]") d--; if (src[i] === "\n") line++; i++; } while (d && i < src.length); continue; }
    if ((c === "#" && lang !== "cs") || (c === "#" && lang === "cs" && nl) || (c === "/" && src[i + 1] === "/" && (lang === "php" || lang === "cs"))) { while (i < src.length && src[i] !== "\n" && !(lang === "php" && src.startsWith("?>", i))) i++; continue; }
    if (c === "/" && src[i + 1] === "*" && (lang === "php" || lang === "cs")) { let e = src.indexOf("*/", i + 2); if (e < 0) e = src.length; lines(src.slice(i, e)); i = e + 2; sp = true; continue; }
    if (lang === "py") { const m = src.slice(i, i + 5).match(/^([rRbBuUfFtT]{0,2})("""|'''|"|')/); if (m) { i += m[0].length; string(m[2], { raw: /r/i.test(m[1]), mode: /f/i.test(m[1]) ? "f" : "" }); continue; } }
    if (lang === "cs") {
      const m = src.slice(i, i + 9).match(/^(\$*@?\$*)("""+|")/);
      if (m) { i += m[0].length; const at = m[1].includes("@"); string(m[2], { raw: at || m[2].length > 1, dbl: at, mode: m[1].includes("$$") ? "$$" : m[1].includes("$") ? "$" : "" }); continue; }
      if (c === "'") { i++; string("'"); continue; }
      if (c === "@") { i++; continue; }
    }
    if (lang === "php") {
      if (c === "'") { i++; string("'"); continue; } if (c === '"' || c === "`") { i++; string(c, { mode: "php" }); continue; }
      const h = c === "<" && src.slice(i, i + 80).match(/^<<<[ \t]*(['"]?)(\w+)\1\r?\n/);
      if (h) { i += h[0].length; line++; const e = new RegExp(`\\n?[ \\t]*\\b${h[2]}\\b`, "g"); e.lastIndex = i - 1; const x = e.exec(src); const body = src.slice(i, x ? x.index : src.length), at = line; const sub = h[1] === "'" ? [] : [...body.matchAll(/\{(\$[^{}]+)\}|(\$[A-Za-z_]\w*(?:->\w+|\[['"]?\w+['"]?\])?)/g)];
        push("str", sub.length ? body.replace(/\{(\$[^{}]+)\}|(\$[A-Za-z_]\w*(?:->\w+|\[['"]?\w+['"]?\])?)/g, "{}") : body, { parts: sub.map((s) => ({ src: s[1] ?? s[2].replace(/\[([A-Za-z_]\w*)\]/, "['$1']"), line: at + body.slice(0, s.index).split("\n").length - 1 })) }); lines(body); i = x ? x.index + x[0].length : src.length; if (x?.[0].startsWith("\n")) line++; continue; }
      if (c === "$" && /[A-Za-z_]/.test(src[i + 1] ?? "")) { WORD.lastIndex = i + 1; const w = WORD.exec(src)[0]; i += w.length + 1; push("var", w); continue; }
      if (c === "\\") { i++; continue; } // \Stripe\Customer: the parts are joined below
    }
    if (lang === "rb") {
      if (c === "'") { i++; string("'"); if (src[i] === ":" && src[i + 1] !== ":") { i++; out.at(-1).t = "key"; } continue; }
      if (c === '"' || c === "`") { i++; string(c, { mode: "rb" }); if (src[i] === ":" && src[i + 1] !== ":" && c === '"') { i++; out.at(-1).t = "key"; } continue; }
      const h = c === "<" && src.slice(i, i + 60).match(/^<<[~-]?(["'`]?)([A-Z_]\w*)\1/);
      if (h) { i += h[0].length; push("str", "", { parts: [] }); heredocs.push({ id: h[2], raw: h[1] === "'", tok: out.at(-1) }); continue; }
      const p = c === "%" && (nl || operand() || (sp && out.at(-1)?.t === "id" && !/\s/.test(src[i + 1] ?? " "))) && src.slice(i, i + 3).match(/^%([wWiIqQrx]?)([[({<|!/])/);
      if (p) { i += p[0].length; string(CLOSE[p[2]] ?? p[2], { mode: /[wiq]/.test(p[1]) ? "" : "rb", open: CLOSE[p[2]] ? p[2] : null }); if (p[1] === "r") while (/[a-z]/.test(src[i] ?? "")) i++; if (/[wi]/i.test(p[1])) { out.at(-1).parts = []; } continue; }
      const o = c === ":" && src[i - 1] !== ":" && src.slice(i + 1, i + 5).match(/^(\[\]=?|===?|=~|<=>|<<|>>|<=|>=|!=|\*\*|[+\-*\/%<>!&|^])(?![\s\w"'(])/);
      if (o) { i += o[0].length + 1; push("str", o[0], { parts: [], sym: true }); continue; }
      if (c === ":" && (/[A-Za-z_"']/.test(src[i + 1] ?? "") || /^:(@@?|\$)[A-Za-z_]/.test(src.slice(i, i + 4))) && src[i - 1] !== ":") { if (src[i + 1] === "'") { i += 2; string("'"); continue; } if (src[i + 1] === '"') { i += 2; string('"', { mode: "rb" }); continue; } const m = src.slice(i + 1, i + 80).match(/^(?:@@?|\$)?[A-Za-z_]\w*(?:[?!](?!=)|=(?![=~>]))?/)[0]; i += m.length + 1; push("str", m, { parts: [], sym: true }); continue; }
      if (c === "/" && (operand() || (sp && !/[\s=]/.test(src[i + 1] ?? " ") && out.at(-1)?.t === "id"))) { let j = i + 1, set = false; for (; j < src.length && src[j] !== "\n"; j++) { if (src[j] === "\\") j++; else if (src[j] === "[") set = true; else if (src[j] === "]") set = false; else if (src[j] === "/" && !set) break; } i = j + 1; while (/[a-z]/.test(src[i] ?? "")) i++; push("num", "/"); continue; }
      const v = (c === "@" || c === "$") && src.slice(i, i + 80).match(/^(@@?|\$)[A-Za-z_]\w*/);
      if (v) { i += v[0].length; push(v[1] === "$" ? "id" : "var", v[0].slice(v[1].length)); continue; }
    }
    if (c === "." && /\d/.test(src[i + 1] ?? "") && operand()) { i++; continue; }
    if (/\d/.test(c)) { NUM.lastIndex = i; const m = NUM.exec(src)[0]; i += m.length; push("num", m); continue; }
    WORD.lastIndex = i; let w = WORD.exec(src)?.[0];
    if (w) {
      if (lang === "rb") {
        const e = src[i + w.length], f = src[i + w.length + 1]; if ((e === "?" || e === "!") && (f !== "=" || src[i + w.length + 2] === "=")) w += e;
        i += w.length; const prev = out.at(-1);
        if (src[i] === ":" && src[i + 1] !== ":" && !(prev?.t === "op" && /^(\?|\.|&\.)$/.test(prev.v))) { i++; push("key", w); continue; }
        push("id", w); continue;
      }
      i += w.length;
      // PHP names with a namespace are one name here: the parts, joined by a backslash.
      if (lang === "php") while (src[i] === "\\" && /[A-Za-z_]/.test(src[i + 1] ?? "")) { WORD.lastIndex = i + 1; const x = WORD.exec(src)[0]; w += "\\" + x; i += x.length + 1; }
      push("id", w); continue;
    }
    const op = OPS[lang].find((o) => src.startsWith(o, i)) ?? c; i += op.length; push("op", op);
  }
  return out;
}

const NONE = { k: "none" };
const END = { t: "end", v: "", nl: true, line: 0, col: -1, sp: true };
const ASSIGN = new Set(["=", "+=", ".=", "??=", "||=", "&&=", "-=", "*=", "/=", "%=", "|=", "&=", "^=", "<<=", ">>=", "**=", "//=", "@=", ":="]);
/** Level (higher binds tighter) and what it does with data: join both, keep either, keep the last, or answer yes/no. */
const BIN = {
  "??": [3, "or"], "?:": [3, "or"], "||": [4, "or"], or: [2, "or"], xor: [2, "no"], "&&": [5, "and"], and: [2, "and"],
  "|": [7, "or"], "^": [7, "no"], "&": [7, "no"], "==": [8, "no"], "!=": [8, "no"], "===": [8, "no"], "!==": [8, "no"], "<>": [8, "no"], "=~": [8, "no"], "!~": [8, "no"], "<=>": [8, "no"], "<": [9, "no"], ">": [9, "no"], "<=": [9, "no"], ">=": [9, "no"], in: [9, "no"], is: [9, "no"], not: [9, "no"], instanceof: [9, "no"],
  "<<": [10, "join"], ">>": [10, "no"], "..": [10, "no"], "...": [10, "no"], "+": [11, "join"], "-": [11, "no"], ".": [11, "join"], "*": [12, "no"], "/": [12, "no"], "//": [12, "no"], "%": [12, "join"], "**": [13, "no"], "@": [12, "no"],
};
const RB_STOP = /^(do|end|if|unless|while|until|then|and|or|rescue|ensure|else|elsif|when|in|not)$/, RB_VALUE = /^(nil|true|false|self|not|defined\?|lambda|proc|if|case|begin)$/;
const PY_STOP = /^(if|else|for|in|is|and|or|not|as|async|from|import|return|elif)$/;
const CS_MOD = /^(public|private|protected|internal|static|readonly|const|async|virtual|override|sealed|abstract|partial|extern|unsafe|volatile|required|new|file|implicit|explicit|operator|event|delegate|ref|init)$/;
const PHP_MOD = /^(public|private|protected|static|final|abstract|readonly|var)$/;

/** The tree of one file, or null when it is no language read here. */
export function parse(path, text) {
  const lang = langOf(path); if (!lang) return null;
  return new Parser(lex(text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n"), lang), lang).file();
}

class Parser {
  constructor(toks, lang) { this.s = toks; this.i = 0; this.lang = lang; this.deep = 0; this.level = 0; this.vars = new Set(); }
  get t() { return this.s[this.i] ?? END; }
  peek(n = 1) { return this.s[this.i + n] ?? END; }
  is(v) { const t = this.t; return t.v === v && (t.t === "op" || t.t === "id"); }
  eat(v) { if (this.is(v)) { this.i++; return true; } return false; }
  need(v) { if (!this.eat(v)) throw new Error(`expected ${v}`); }
  /** The expression ends here: a new line outside brackets, in the languages where that counts. */
  get over() { const t = this.t; return t === END || (t.nl && !this.deep && (this.lang === "py" || this.lang === "rb")); }
  node(k, line, x) { return { k, line, ...x }; }
  /** Runs f inside brackets (new lines do not count) or, with 0, back at statement level. */
  within(n, f) { const had = this.deep, noDo = this.noDo; this.deep = n; if (n) this.noDo = false; try { return f(); } finally { this.deep = had; this.noDo = noDo; } }
  match(at) { const open = this.s[at].v, close = CLOSE[open]; let d = 0; for (let j = at; j < this.s.length; j++) { const t = this.s[j]; if (t.t !== "op") continue; if (t.v === open) d++; else if (t.v === close && --d === 0) return j; } return this.s.length; }
  skip() { this.i = Math.min(this.match(this.i) + 1, this.s.length); }

  file() { const body = []; while (this.t !== END) this.safe(body, -1); return this.node("file", 1, { body }); }
  /** One statement; what cannot be read is stepped over, so one odd line never hides the rest of the file. */
  safe(body, indent) {
    const at = this.i, had = this.deep;
    try { const x = this.statement(indent); if (x) body.push(x); }
    catch { this.deep = had; this.i = Math.max(this.i, at + 1); if (this.lang === "py" || this.lang === "rb") while (this.t !== END && !this.t.nl) this.i++; else { this.i = at; this.over1(); } }
    if (this.i === at) this.i++;
  }
  /** Past one statement or member without reading it: to its ";" or the end of its block, never past the block around it. */
  over1() { for (let d = 0; this.t !== END; this.i++) { if (this.t.t !== "op") continue; const v = this.t.v; if (/^[([{]$/.test(v)) d++; else if (/^[)\]}]$/.test(v)) { if (d === 0) return; if (--d === 0 && v === "}" && !/^[),;.\]?:]$|^(\?\.|->|=|=>)$/.test(this.peek().v)) { this.i++; return; } } else if (v === ";" && d === 0) { this.i++; return; } } }
  statement(indent) { const had = this.i; this.eat2(";"); if (this.t === END || (this.i > had && this.is("}"))) return null; if (++this.level > 150) { this.level--; throw new Error("too deep"); } try { return this[this.lang](indent); } finally { this.level--; } }
  eat2(v) { while (this.eat(v)); }
  simple() { // an expression as a statement, also "a, b = c"
    let e = this.expr();
    if (this.is(",") && (this.lang === "py" || this.lang === "rb")) { const list = [e]; while (!this.over && this.eat(",")) { if (this.over || this.is("=")) break; list.push(this.expr(1)); } const last = list.at(-1); if (last?.k === "set") { list[list.length - 1] = last.to; e = this.node("set", last.line, { to: this.node("arr", last.line, { e: list }), v: last.v, op: "=" }); } else e = this.node("arr", e.line, { e: list }); if (this.is("=")) { const line = this.t.line; this.i++; e = this.node("set", line, { to: e, v: this.list(), op: "=" }); } }
    return e;
  }
  list() { const a = this.expr(); if (!this.is(",") || this.over) return a; const e = [a]; while (!this.over && this.eat(",")) { if (this.over) break; e.push(this.expr(1)); } return this.node("arr", a.line, { e }); }

  // ---- Expressions ----
  expr(min = 0) {
    if (++this.level > 200) { this.level--; throw new Error("too deep"); }
    try {
      let a = this.unary();
      for (;;) {
        if (this.over) return a;
        const t = this.t, line = t.line; if (t.t !== "op" && t.t !== "id") return a;
        if (ASSIGN.has(t.v) && t.t === "op") { if (min > 1 && t.v !== "=" ) return a; this.i++; if (this.lang === "rb" && a.k === "id") this.vars.add(a.n); this.lang === "php" && this.eat("&"); const v = this.lang === "py" || (this.lang === "rb" && !this.deep) ? this.list() : this.expr(1); a = this.node("set", line, { to: a, v, op: t.v }); continue; }
        if (this.lang === "py") {
          if (t.v === "if") { if (min > 1) return a; const at = this.i; this.i++; this.expr(2); if (!this.eat("else")) { this.i = at; return a; } a = this.node("bin", line, { op: "or", a, b: this.expr(1) }); continue; }
          if ((t.v === "for" || (t.v === "async" && this.peek().v === "for")) && this.deep) return a;
        } else if (t.v === "?" && t.t === "op") {
          if (min > 1) return a; this.i++;
          if (this.lang === "rb" && this.t.t === "key") { const k = this.t; this.i++; a = this.node("bin", line, { op: "or", a: this.node("id", k.line, { n: k.v }), b: this.expr(1) }); continue; }
          const x = this.expr(1); if (!this.eat(":")) { if (this.t.t === "str" && this.t.sym) { /* a ? b :c */ } else throw new Error("ternary"); } a = this.node("bin", line, { op: "or", a: x, b: this.expr(1) }); continue;
        }
        if (this.lang === "cs" && t.t === "id") {
          if (t.v === "is") { this.i++; this.pattern(); if (this.t.t === "id" && !/^(and|or|when)$/.test(this.t.v)) { const to = this.node("id", line, { n: this.t.v }); this.i++; a = this.node("bin", line, { op: "no", a: this.node("set", line, { to, v: a, op: "=" }), b: NONE }); } else a = this.node("bin", line, { op: "no", a, b: NONE }); while (this.is("and") || this.is("or")) { this.i++; this.pattern(); } continue; }
          if (t.v === "as") { this.i = Math.max(this.type(this.i + 1), this.i + 2); continue; }
          if (t.v === "switch" && this.peek().v === "{") { this.i++; a = this.arms(line, a); continue; }
          if (t.v === "with" && this.peek().v === "{") { this.i++; const init = this.init(); a = this.node("bin", line, { op: "or", a, b: init }); continue; }
        }
        const b = BIN[t.v]; if (!b || (t.t === "id" && !/^(or|and|xor|in|is|not|instanceof)$/.test(t.v)) || (t.v === "in" && this.lang !== "py") || (t.v === "?:" && this.lang !== "php")) return a;
        if (t.v === "." && this.lang !== "php") return a;
        if (this.lang === "cs" && t.t === "id") return a;
        if (this.lang === "rb" && min >= 1 && t.t === "id") return a;
        if (b[0] < min) return a;
        this.i++; if (t.v === "is") this.eat("not"); if (t.v === "not") this.eat("in");
        if (/^\.\.\.?$/.test(t.v) && (this.over || /^[)\],;]$/.test(this.t.v) || this.is("then"))) { a = NONE; continue; }
        const r = this.expr(b[0] + 1); a = this.node("bin", line, { op: b[1], a, b: r });
      }
    } finally { this.level--; }
  }
  pattern() { this.eat("not"); if (this.t.t === "op" && /^[<>]=?$/.test(this.t.v)) this.i++; if (this.is("{") || this.is("(") || this.is("[")) { this.skip(); return; } const e = this.type(this.i, true); if (e > this.i) { this.i = e; while (this.is("[") && this.peek().v === "]") this.i += 2; } else this.unary(); if (this.is("(")) this.skip(); if (this.is("{")) this.skip(); }
  unary() {
    const t = this.t, line = t.line; if (t === END) throw new Error("end");
    if (t.t === "op") {
      if (/^(!|~|-|\+|\+\+|--)$/.test(t.v)) { this.i++; const e = this.expr(13); return t.v === "!" ? this.node("bin", line, { op: "no", a: e, b: NONE }) : e; }
      if (this.lang === "py" && t.v === "...") { this.i++; return NONE; }
      if (/^(\.\.|\*|&|\*\*|\.\.\.)$/.test(t.v) && /^[)\],|]$/.test(this.peek().v)) { this.i++; return NONE; }
      if (/^(&|\*|\*\*|\.\.\.|@|\^|\.\.)$/.test(t.v)) { this.i++; return this.within(this.deep, () => ({ ...this.expr(6), spread: t.v === "*" || t.v === "**" || t.v === "..." })); }
    } else if (t.t === "id") {
      if (t.v === "not" || t.v === "defined?") { this.i++; return this.node("bin", line, { op: "no", a: this.expr(6), b: NONE }); }
      if (this.lang === "py" && t.v === "await") { this.i++; return this.unary(); }
      if (this.lang === "py" && t.v === "yield") { this.i++; this.eat("from"); return this.over || this.is(")") ? NONE : this.list(); }
      if (this.lang === "cs" && /^(await|throw|ref|out|in|checked)$/.test(t.v) && this.peek().t !== "op") { this.i++; if (t.v === "out") { const e = this.type(this.i); if (e > this.i && this.s[e]?.t === "id") this.i = e; } return this.unary(); }
      if (this.lang === "php" && /^(clone|print|throw|include|include_once|require|require_once|yield)$/.test(t.v) && this.peek().v !== "::") { this.i++; if (/^(include|require)/.test(t.v)) { this.expr(); return NONE; } if (this.is(";") || this.is(")")) return NONE; let e = this.expr(1); if (this.eat("=>")) e = this.expr(1); return t.v === "print" ? this.node("call", line, { f: this.node("id", line, { n: "print" }), args: [{ v: e }] }) : e; }
    }
    return this.postfix(this.primary());
  }
  str(t) {
    const parts = (t.parts ?? []).map((p) => { try { const q = new Parser(lex(p.src, this.lang, Math.max(p.line, this.lang === "php" ? 2 : 1)), this.lang); q.vars = this.vars; q.deep = 1; q.level = this.level; return q.expr(); } catch { return NONE; } });
    return this.node("str", t.line, { v: t.v, parts });
  }
  primary() {
    const t = this.t, line = t.line, L = this.lang; this.i++;
    if (t.t === "str") { let e = this.str(t); while (this.t.t === "str" && !this.t.sym && (L === "py" || L === "rb") && !this.over) { const n = this.str(this.t); this.i++; e = { ...e, v: e.v + n.v, parts: [...e.parts, ...n.parts] }; } return e; }
    if (t.t === "num") return NONE;
    if (t.t === "var") return this.node(L === "rb" ? "get" : "id", line, L === "rb" ? { o: this.node("id", line, { n: "self" }), n: t.v, own: true } : { n: t.v, var: true });
    if (t.t === "key") { this.i--; return this.pairs(null, line); } // Ruby: puts a: 1
    if (t.t === "op") {
      if (t.v === "(") {
        if (L === "cs") {
          const end = this.match(this.i - 1); if (this.s[end + 1]?.v === "=>") { const params = this.params(end); this.i = end + 2; return this.arrow(params, line); }
          const e = this.type(this.i), n = this.s[e + 1]; if (this.s[e]?.v === ")" && n && (n.t === "id" ? !/^(is|as|switch|with|and|or|when|in)$/.test(n.v) : n.t === "str" || n.t === "num" || n.v === "(")) { this.i = e + 1; return this.unary(); }
        }
        if (L === "php" && this.t.t === "id" && this.peek().v === ")" && /^(string|int|integer|float|bool|boolean|array|object|double)$/i.test(this.t.v)) { this.i += 2; const e = this.expr(13); return /string|array|object/i.test(this.s[this.i]?.v ?? "") ? e : e; }
        return this.within(1, () => {
          if (this.eat(")")) return this.node("arr", line, { e: [] });
          if (L === "rb") { const body = []; while (!this.is(")") && this.t !== END) { body.push(this.modifiers(this.expr())); this.eat2(";"); } this.need(")"); return body.length === 1 ? body[0] : this.node("seq", line, { body }); }
          const e = this.item(")"); if (e.length === 1 && !e.tuple) { this.need(")"); return e[0]; } this.need(")"); return this.node("arr", line, { e: [...e] });
        });
      }
      if (t.v === "[") return this.within(1, () => {
        if (L === "py") { const e = this.item("]"); this.need("]"); return e.length === 1 && e[0].k === "comp" ? e[0] : this.node("arr", line, { e: [...e] }); }
        return this.pairs("]", line);
      });
      if (t.v === "{") return L === "py" ? this.within(1, () => this.pairs("}", line)) : L === "rb" ? this.within(1, () => this.pairs("}", line)) : (this.i--, this.init());
      if (t.v === "->" && L === "rb") { const params = this.is("(") ? this.params(this.match(this.i), true) : []; const v = new Set(this.vars); let body; if (this.eat("{")) body = this.within(0, () => this.until("}")); else { this.need("do"); body = this.within(0, () => this.rbBody(["end"])); this.eat("end"); } this.vars = v; return this.node("fn", line, { params, body }); }
      if (t.v === "::") return this.primary();
      if (t.v === ".." || t.v === "...") return NONE;
      throw new Error(`unexpected ${t.v}`);
    }
    if (t.t !== "id") throw new Error("unexpected");
    if (L === "py" && t.v === "lambda") { const params = []; while (!this.is(":") && this.t !== END) { if (this.t.t === "id") { params.push({ n: this.t.v, line }); this.i++; if (this.eat("=")) params.at(-1).def = this.expr(1); } else this.i++; } this.need(":"); return this.node("fn", line, { params, body: [this.node("ret", line, { v: this.expr(1) })] }); }
    if (L === "php") {
      if (t.v === "static" && /^(fn|function)$/i.test(this.t.v)) return this.primary();
      if ((t.v === "function" || t.v === "fn") && (this.is("(") || this.is("&"))) {
        this.eat("&"); const params = this.params(this.match(this.i), true); if (this.eat("use")) this.skip(); if (this.eat(":")) { while (!this.is("{") && !this.is("=>") && this.t !== END) this.i++; }
        if (t.v === "fn") { this.need("=>"); return this.node("fn", line, { params, body: [this.node("ret", line, { v: this.expr(1) })] }); }
        this.need("{"); return this.node("fn", line, { params, body: this.within(0, () => this.until("}")), closure: true });
      }
      if (t.v === "match" && this.is("(")) { this.skip(); return this.arms(line, NONE); }
      if ((t.v === "array" || t.v === "list") && this.is("(")) { this.i++; return this.within(1, () => this.pairs(")", line)); }
    }
    if (t.v === "new" && (L === "php" || L === "cs")) return this.create(line);
    if (L === "cs") {
      if (t.v === "async" && (this.t.t === "id" || this.is("("))) return this.primary();
      if (this.is("=>")) { this.i++; return this.arrow([{ n: t.v, line }], line); }
      if (/^(typeof|nameof|sizeof|default)$/.test(t.v)) { if (this.is("(")) this.skip(); return NONE; }
      if (t.v === "from" && this.t.t === "id" && (this.peek().v === "in" || this.peek(2).v === "in")) {
        if (this.peek().v !== "in") this.i++; const to = this.node("id", line, { n: this.t.v }); this.i += 2; const it = this.expr(3);
        for (let d = 0; this.t !== END && !(d === 0 && (this.is("select") || this.is(";") || this.is(")"))); this.i++) { if (/^[([{]$/.test(this.t.v)) d++; if (/^[)\]}]$/.test(this.t.v)) d--; }
        return this.eat("select") ? this.node("comp", line, { v: this.expr(1), fors: [{ to, it }] }) : it;
      }
    }
    if (L === "rb") {
      if (/^(if|unless|while|until|case|begin)$/.test(t.v)) { this.i--; return this.within(0, () => this.rb()); }
      if (/^(nil|true|false|__method__|__FILE__)$/.test(t.v)) return NONE;
      if (t.v === "yield") return this.over ? NONE : this.command(this.node("id", line, { n: "yield" })) ?? NONE;
      if (t.v === "def") { this.i--; return this.rb(); }
    }
    if (/^(None|True|False|null|true|false|NULL|TRUE|FALSE)$/.test(t.v)) return NONE;
    return this.node("id", line, { n: t.v });
  }
  /** Items up to a closing bracket, incl. Python's "x for x in y". */
  item(close) {
    const out = []; while (!this.is(close) && this.t !== END) { let e = this.lang === "py" && this.is(":") ? NONE : this.expr(); if (this.lang === "cs" && this.t.t === "id" && !BIN[this.t.v]) this.i++; if (this.is("for") || (this.is("async") && this.peek().v === "for")) e = this.comp(e); if (this.is(":") && this.lang === "py") { this.i++; if (!this.is(close) && !this.is(",") && !this.is(":")) this.expr(); while (this.eat(":")) if (!this.is(close)) this.expr(); } if (this.is(":") && this.lang === "cs") { this.i++; e = this.expr(); } out.push(e); if (!this.eat(",")) break; out.tuple = true; } return out;
  }
  comp(v) { const line = this.t.line, fors = []; while (this.is("for") || this.is("async") || this.is("if")) { if (this.eat("if")) { this.expr(2); continue; } this.eat("async"); this.need("for"); const to = [this.target()]; while (this.eat(",")) { if (this.is("in")) break; to.push(this.target()); } this.need("in"); fors.push({ to: to.length > 1 ? this.node("arr", line, { e: to }) : to[0], it: this.expr(2) }); } return this.node("comp", line, { v, fors }); }
  target() { if (this.is("(") || this.is("[")) { const close = CLOSE[this.t.v], line = this.t.line; this.i++; const e = []; while (!this.is(close) && this.t !== END) { e.push(this.target()); this.eat(","); } this.i++; return this.node("arr", line, { e }); } this.eat("*"); this.eat("&"); return this.postfix(this.primary(), true); }
  /** { a: 1, "b" => 2, **c }, [1, 2] and PHP's ['a' => 1]: an obj when it has keys, otherwise an arr. Without `close`: the rest of a Ruby call. */
  pairs(close, line) {
    const f = [], e = [];
    while (this.t !== END && !(close && this.is(close)) && !(!close && this.over)) {
      const t = this.t; if (this.eat(",")) continue;
      if (t.t === "key") { this.i++; const v = this.is(",") || (close && this.is(close)) || (!close && this.over) ? this.node("id", t.line, { n: t.v }) : this.expr(1); f.push([t.v, v]); }
      else if (this.lang === "py" && this.is("**")) { this.i++; e.push({ ...this.expr(1), spread: true }); }
      else {
        const k = this.expr(1);
        if (this.is("=>") || (this.is(":") && this.lang === "py")) { this.i++; let v = this.expr(1); if (this.is("for") || this.is("async")) { const c = this.comp(v); this.eat(close); return c; } f.push([k.k === "str" ? k.v : this.lang === "php" && k.k === "id" && !k.var ? k.n : "", v]); }
        else if (this.is("for") || this.is("async")) { const c = this.comp(k); this.eat(close); return c; }
        else e.push(k);
      }
      if (!this.eat(",")) break;
    }
    if (close) this.need(close);
    return f.length || (close === "}" && !e.length) || e.some((x) => x.spread && close === "}") ? this.node("obj", line, { f, more: e }) : this.node("arr", line, { e });
  }
  arms(line, on) { // match and switch: the values after =>
    this.need("{"); return this.within(1, () => { let v = NONE; while (!this.is("}") && this.t !== END) { for (let d = 0; this.t !== END && !(d === 0 && (this.is("=>") || this.is("}"))); this.i++) { if (/^[([{]$/.test(this.t.v)) d++; if (/^[)\]}]$/.test(this.t.v)) d--; } if (!this.eat("=>")) break; const e = this.expr(1); v = v === NONE ? e : this.node("bin", line, { op: "or", a: v, b: e }); this.eat(","); } this.need("}"); return this.node("bin", line, { op: "and", a: on, b: v }); });
  }
  arrow(params, line) { if (this.eat("{")) return this.node("fn", line, { params, body: this.within(0, () => this.until("}")), closure: true }); return this.node("fn", line, { params, body: [this.node("ret", line, { v: this.expr(1) })], closure: true }); }
  create(line) {
    let c = "";
    if (this.lang === "php") { if (this.t.t === "id") { c = this.t.v; this.i++; if (c === "class") { if (this.is("(")) this.skip(); while (!this.is("{") && this.t !== END) this.i++; this.skip(); return NONE; } } else if (this.t.t === "var") { this.i++; } else if (this.is("(")) this.skip(); }
    else { const e = this.type(this.i, true); if (e > this.i) { c = this.typeName(this.i, e); this.i = e; } this.eat("?"); while (this.is("[")) this.skip(); }
    const args = this.is("(") ? this.args() : []; const init = this.lang === "cs" && this.is("{") ? this.init() : null;
    return c || !init ? this.node("new", line, { c, args, init }) : init;
  }
  init() { // C#: { Email = x, ["a"] = y, { "k", v }, z }
    const line = this.t.line; this.need("{"); return this.within(1, () => { const f = [], e = []; while (!this.is("}") && this.t !== END) {
      if (this.is("[")) { this.i++; const k = this.expr(); this.need("]"); this.need("="); f.push([k.k === "str" ? k.v : "", this.expr(1)]); }
      else if (this.is("{")) { this.i++; const k = this.expr(1); if (this.eat(",")) f.push([k.k === "str" ? k.v : "", this.expr(1)]); while (!this.is("}") && this.t !== END) this.i++; this.i++; }
      else if (this.t.t === "id" && this.peek().v === "=") { const n = this.t.v; this.i += 2; f.push([n, this.expr(1)]); }
      else { const x = this.expr(1); if (x.k === "get") f.push([x.n, x]); else if (x.k === "id") f.push([x.n, x]); e.push(x); }
      if (!this.eat(",")) break; } this.need("}"); return this.node("obj", line, { f, more: e.filter((x) => x.k !== "get" && x.k !== "id") }); });
  }
  args() { // from "(" to ")"
    this.need("("); const had = this.noDo; this.noDo = false; return this.within(1, () => { const out = []; while (!this.is(")") && this.t !== END) { out.push(this.arg()); if (!this.eat(",")) break; } this.need(")"); this.noDo = had; return out; });
  }
  arg() {
    const t = this.t, n = this.peek();
    if (t.t === "key") { this.i++; if (this.is(",") || this.is(")") || this.is("}") || this.over) return { n: t.v, v: this.node("id", t.line, { n: t.v }) }; return { n: t.v, v: this.expr(1) }; }
    if (t.t === "id" && n.t === "op" && ((this.lang === "py" && n.v === "=") || (n.v === ":" && (this.lang === "php" || this.lang === "cs")))) { this.i += 2; return { n: t.v, v: this.expr(1) }; }
    let v = this.expr(1); if (this.lang === "py" && (this.is("for") || this.is("async"))) v = this.comp(v);
    if (this.lang === "rb" && this.is("=>")) { this.i++; return { n: v.k === "str" ? v.v : "", v: this.expr(1) }; }
    return { v };
  }
  postfix(e, noCall = false) {
    for (;;) {
      const t = this.t, L = this.lang;
      if (t === END) return e;
      const dot = t.t === "op" && (L === "php" ? /^(->|\?->|::)$/ : L === "rb" ? /^(\.|&\.|::)$/ : L === "cs" ? /^(\.|\?\.|::|->)$/ : /^\.$/).test(t.v);
      if (dot && (!this.over || L === "rb" || this.deep)) {
        const n = this.peek(); if (L === "rb" && t.nl && !this.deep && t.v === "::") return e;
        if (n.t === "id" || n.t === "key" || (n.t === "var" && L === "php")) { this.i += 2; if (n.t === "key") { this.i--; this.s[this.i] = { ...n, t: "op", v: ":" }; }
          // PHP: $user->{$x}, Foo::class
          if (n.v === "class" && t.v === "::") return NONE; e = this.node("get", n.line, { o: e, n: n.v, sep: t.v }); if (L === "rb" && !noCall && !this.over) { const c = this.command(e); if (c) return c; } continue; }
        if (L === "rb" && n.v === "[") { this.i++; if (this.peek().v === "]") this.i += 2; if (this.is("(")) e = this.node("idx", t.line, { o: e, i: this.args()[0]?.v ?? NONE }); continue; }
        if (L === "rb" && n.v === "(") { this.i++; e = this.node("call", t.line, { f: e, args: this.args() }); continue; }
        if (L === "php" && n.v === "{") { this.i++; this.skip(); e = this.node("get", t.line, { o: e, n: "" }); continue; }
        if (L === "cs" && n.v === "[") { this.i++; continue; }
        throw new Error("name expected");
      }
      if (this.over) return e;
      if (t.v === "(" && t.t === "op" && !noCall && (L !== "rb" || !t.sp)) { const line = e.k === "get" ? e.line : t.line; e = this.node("call", line, { f: e, args: this.args() }); if (L === "rb") this.block(e); continue; }
      if (t.v === "[" && t.t === "op" && (L !== "rb" || !t.sp || (e.k === "id" && this.vars.has(e.n)))) { this.i++; const i = this.within(1, () => { if (this.is("]")) return NONE; const x = this.item("]"); return x[0] ?? NONE; }); this.need("]"); e = this.node("idx", t.line, { o: e, i }); continue; }
      if (L === "cs") {
        if (t.v === "<" && (e.k === "id" || e.k === "get")) { const end = this.generic(this.i); if (end > 0 && /^[().;,\]]$/.test(this.s[end]?.v ?? "")) { e = { ...e, of: this.typeName(this.i + 1, end - 1) }; this.i = end; continue; } }
        if (t.v === "!" && t.t === "op" && !t.sp && this.peek().v !== "=") { this.i++; continue; }
        if (t.v === "?" && !t.sp && this.peek().v === "[") { this.i++; continue; }
      }
      if (t.t === "op" && (t.v === "++" || t.v === "--") && L !== "py") { this.i++; continue; }
      if (L === "rb" && !noCall) { if ((e.k === "id" && !this.vars.has(e.n)) || e.k === "call") { const c = e.k === "id" ? this.command(e) : null; if (c) return c; if (this.block(e.k === "call" ? e : null, e)) { if (e.k !== "call") e = this.made; continue; } } else if (e.k === "get" && this.block(null, e)) { e = this.made; continue; } }
      return e;
    }
  }
  /** Ruby: a call without brackets – puts user.email, mail to: x. */
  command(f) {
    const t = this.t, n = this.peek(); if (this.over || !t.sp || (f.k === "id" && this.vars.has(f.n))) return null;
    const starts = t.t === "str" || t.t === "num" || t.t === "var" || t.t === "key" || (t.t === "id" && (!RB_STOP.test(t.v) || (t.v === "not"))) || (t.t === "op" && !n.sp && /^(\[|->|::|\*|&|\*\*|-|:|!)$/.test(t.v)) || (t.t === "op" && t.v === "->") || (t.t === "op" && t.v === "[" && f.k === "id");
    if (!starts || (t.t === "id" && RB_STOP.test(t.v) && !RB_VALUE.test(t.v))) return null;
    const args = [], node = this.node("call", f.line, { f, args });
    const had = this.noDo; this.noDo = true; try { do { args.push(this.arg()); } while (this.t !== END && this.is(",") && ++this.i); } finally { this.noDo = had; }
    this.block(node, null, true); return node;
  }
  block(call, e, only) { // do |x| … end, { |x| … }
    const t = this.t; if (this.over || !((t.t === "id" && t.v === "do" && !this.noDo) || (t.t === "op" && t.v === "{" && !only))) return false;
    if (!call) { call = this.made = this.node("call", e.line, { f: e, args: [] }); }
    this.i++; const had = new Set(this.vars), stop = this.noDo; this.noDo = false; const params = [];
    if (this.is("|")) { this.i++; while (!this.is("|") && this.t !== END) { if (this.t.t === "id" || this.t.t === "key") { params.push({ n: this.t.v, line: t.line }); this.vars.add(this.t.v); } this.i++; } this.i++; } else if (this.is("||")) this.i++;
    const body = this.within(0, () => (t.v === "{" ? this.until("}") : this.rbBody(["end"]))); if (t.v === "do") this.eat("end");
    this.vars = had; this.noDo = stop; call.block = this.node("fn", t.line, { params, body, closure: true }); return true;
  }
  until(close) { const body = []; while (!this.is(close) && this.t !== END) this.safe(body, -1); this.eat(close); return body; }

  /** Parameters between here and `end` (the closing bracket). `move` leaves the reader after it. */
  params(end, move) {
    if (this.is("(")) this.i++; const out = [], L = this.lang;
    while (this.i < end) {
      let j = this.i, d = 0, eq = -1; for (; j < end; j++) { const v = this.s[j].t === "op" ? this.s[j].v : ""; if (/^[([{]$/.test(v) || (v === "<" && L === "cs")) d++; else if (/^[)\]}]$/.test(v) || (v === ">" && L === "cs")) d--; else if (v === "," && d <= 0) break; else if (v === "=" && d <= 0 && eq < 0) eq = j; }
      const head = this.s.slice(this.i, eq > -1 ? eq : j); let p = null;
      if (L === "py") { const at = head.findIndex((x) => x.t === "id"), colon = head.findIndex((x) => x.v === ":"); if (at > -1 && !head.some((x, k) => k < at && x.v === "/")) p = { n: head[at].v, type: colon > -1 ? head.slice(colon + 1).map((x) => x.v).join("") : "", star: head[0].v.startsWith("*"), line: head[at].line }; }
      else if (L === "php") { const at = head.findIndex((x) => x.t === "var"); if (at > -1) { const w = head.slice(0, at).filter((x) => x.t === "id"); p = { n: head[at].v, type: w.filter((x) => !PHP_MOD.test(x.v)).map((x) => x.v).join("|"), keep: w.some((x) => /^(public|private|protected|readonly)$/.test(x.v)), star: head[at - 1]?.v === "...", line: head[at].line }; } }
      else if (L === "cs") { let k = 0; const h = head.slice(); while (h[0]?.v === "[") { let q = 0; do { if (h[0].v === "[") q++; if (h[0].v === "]") q--; h.shift(); } while (q && h.length); } while (h[k] && /^(this|ref|out|in|params|scoped)$/.test(h[k].v)) k++; const at = h.length - 1; if (at >= 0 && h[at].t === "id") p = { n: h[at].v, type: h.slice(k, at).map((x) => x.v).join(""), body: head.some((x) => /^From(Body|Form|Query)$/.test(x.v)), line: h[at].line }; }
      else { const x = head.find((y) => y.t === "id" || y.t === "key"); if (x) p = { n: x.v, key: x.t === "key", star: head[0].v.startsWith("*"), line: x.line }; }
      if (p) { if (eq > -1) { const at = this.i; this.i = eq + 1; try { p.def = this.within(1, () => this.expr(1)); } catch { /* a default that cannot be read */ } this.i = at; } if (L === "rb") this.vars.add(p.n); out.push(p); }
      this.i = j + 1;
    }
    this.i = move ? end + 1 : end; return out;
  }

  // ---- Python ----
  suite(indent) { // after ":"
    this.need(":"); const body = []; if (!this.t.nl) { while (this.t !== END && !this.t.nl) { this.safe(body, indent); this.eat2(";"); } return body; }
    const col = this.t.col; if (col <= indent) return body; while (this.t !== END && this.t.col >= col) { this.safe(body, col); } return body;
  }
  py(indent) {
    const t = this.t, line = t.line, col = t.nl ? t.col : indent;
    if (this.is("@")) { this.i++; const d = this.expr(); const x = this.py(col); if (x) x.decor = [d, ...(x.decor ?? [])]; return x; }
    if (t.t === "id") {
      if (t.v === "async" && /^(def|for|with)$/.test(this.peek().v)) { this.i++; const x = this.py(col); return x; }
      if (t.v === "def") { const n = this.peek().v; this.i += 2; if (this.is("[")) this.skip(); const params = this.params(this.match(this.i), true); while (!this.is(":") && this.t !== END) { if (this.is("[")) this.skip(); else this.i++; } return this.node("def", line, { n, params, body: this.within(0, () => this.suite(col)) }); }
      if (t.v === "class" && this.peek().t === "id") { const n = this.peek().v; this.i += 2; if (this.is("[")) this.skip(); const bases = []; if (this.is("(")) { const e = this.match(this.i); for (let j = this.i; j < e; j++) if (this.s[j].t === "id") bases.push(this.s[j].v); this.i = e + 1; } return this.node("class", line, { n, bases, body: this.within(0, () => this.suite(col)) }); }
      if (t.v === "import") { this.i++; const out = []; do { let from = this.t.v; this.i++; while (this.eat(".")) { from += "." + this.t.v; this.i++; } let as = from.split(".")[0]; if (this.eat("as")) { as = this.t.v; this.i++; } out.push(this.node("use", line, { n: "*", from, as })); } while (this.eat(",")); return out.length === 1 ? out[0] : this.node("seq", line, { body: out }); }
      if (t.v === "from") { this.i++; let from = ""; while (this.t !== END && !this.is("import")) { from += this.t.v; this.i++; } this.i++; const br = this.eat("("), out = []; while (this.t !== END && (br ? !this.is(")") : !this.t.nl)) { if (this.t.t === "id") { const n = this.t.v; let as = n; this.i++; if (this.eat("as")) { as = this.t.v; this.i++; } out.push(this.node("use", line, { n, from, as })); } else this.i++; } if (br) this.eat(")"); return this.node("seq", line, { body: out }); }
      if (/^(if|elif|while)$/.test(t.v)) { this.i++; const c = this.within(0, () => this.expr()); return this.node("seq", line, { body: [c, ...this.suite(col)] }); }
      if (/^(else|try|finally)$/.test(t.v)) { this.i++; return this.node("seq", line, { body: this.suite(col) }); }
      if (t.v === "except") { this.i++; while (!this.is(":") && this.t !== END) this.i++; return this.node("seq", line, { body: this.suite(col) }); }
      if (t.v === "for") { this.i++; const to = [this.target()]; while (this.eat(",")) { if (this.is("in")) break; to.push(this.target()); } this.need("in"); const it = this.list(); return this.node("each", line, { to: to.length > 1 ? this.node("arr", line, { e: to }) : to[0], it, body: this.suite(col) }); }
      if (t.v === "with") { this.i++; const br = this.is("(") && this.s[this.match(this.i) + 1]?.v === ":" && this.s.slice(this.i, this.match(this.i)).some((x) => x.v === "as"); if (br) this.i++; const body = []; do { const e = this.within(br ? 1 : 0, () => this.expr()); if (this.eat("as")) body.push(this.node("set", e.line ?? line, { to: this.target(), v: e, op: "=", held: true })); else body.push(e); } while (this.eat(",") && !this.is(")")); if (br) this.eat(")"); return this.node("seq", line, { body: [...body, ...this.suite(col)] }); }
      if (t.v === "return") { this.i++; return this.node("ret", line, { v: this.over || this.is(";") ? NONE : this.list() }); }
      if (/^(pass|break|continue)$/.test(t.v)) { this.i++; return null; }
      if (/^(global|nonlocal|del|raise|assert)$/.test(t.v)) { this.i++; const e = this.over ? null : this.simple(); if (this.eat("from")) this.expr(); return /raise|assert/.test(t.v) ? e : null; }
      if ((t.v === "match" || t.v === "case") && !this.peek().nl && this.peek().t !== "op") { let j = this.i; while (this.s[j] && !this.s[j + 1]?.nl && this.s[j + 1]) j++; if (this.s[j]?.v === ":") { this.i = j; return this.node("seq", line, { body: this.suite(col) }); } }
    }
    const e = this.simple();
    if (this.is(":") && !this.t.nl && /^(id|get|idx)$/.test(e.k)) { this.i++; let d = 0, type = ""; while (this.t !== END && !(this.t.nl && d <= 0) && !(d <= 0 && this.is("="))) { if (/^[([{]$/.test(this.t.v)) d++; if (/^[)\]}]$/.test(this.t.v)) d--; type += this.t.v; this.i++; } if (this.eat("=")) return this.node("set", line, { to: e, v: this.list(), op: "=", type }); return this.node("decl", line, { to: e, type }); }
    return e;
  }

  // ---- PHP ----
  php() {
    const t = this.t, line = t.line;
    if (this.eat("{")) return this.node("seq", line, { body: this.until("}") });
    if (this.is("}") || this.is(")")) { this.i++; return null; }
    if (t.t === "id" && this.peek().v !== "::" && !(this.is("static") && this.peek().v === "::")) {
      const w = t.v.toLowerCase();
      if (w === "namespace") { this.i++; if (this.t.t === "id") this.i++; return this.eat("{") ? this.node("seq", line, { body: this.until("}") }) : null; }
      if (w === "use") { this.i++; const out = []; let kind = ""; if (/^(function|const)$/.test(this.t.v)) { kind = this.t.v; this.i++; } while (!this.is(";") && this.t !== END) { const from = this.t.v; this.i++; if (this.is("{")) { this.i++; while (!this.is("}") && this.t !== END) { if (this.t.t === "id") { const n = this.t.v; let as = n.split("\\").pop(); this.i++; if (this.eat("as")) { as = this.t.v; this.i++; } out.push(this.node("use", line, { n: as, from: `${from}\\${n}`, as, kind })); } else this.i++; } this.i++; } else { let as = from.split("\\").pop(); if (this.eat("as")) { as = this.t.v; this.i++; } out.push(this.node("use", line, { n: from.split("\\").pop(), from, as, kind })); } this.eat(","); if (this.is("{")) this.skip(); } return this.node("seq", line, { body: out }); }
      if (/^(abstract|final|readonly)$/.test(w) && /^(class|abstract|final|readonly)$/i.test(this.peek().v)) { this.i++; return this.php(); }
      if (/^(class|interface|trait|enum)$/.test(w) && this.peek().t === "id") { const n = this.peek().v, bases = []; this.i += 2; while (!this.is("{") && this.t !== END) { if (this.t.t === "id" && !/^(extends|implements)$/.test(this.t.v)) bases.push(this.t.v.split("\\").pop()); this.i++; } this.i++; const body = []; while (!this.is("}") && this.t !== END) { const at = this.i; try { const x = this.phpMember(); if (x) body.push(x); } catch { this.deep = 0; this.i = at; this.over1(); } if (this.i === at) this.i++; } this.i++; return this.node("class", line, { n, bases, body }); }
      if (w === "function" && (this.peek().t === "id" || (this.peek().v === "&" && this.peek(2).t === "id"))) { this.i++; this.eat("&"); return this.phpFn(line); }
      if (/^(if|elseif|while|switch)$/.test(w)) { this.i++; const c = this.within(1, () => { this.need("("); const e = this.expr(); this.need(")"); return e; }); return this.node("seq", line, { body: [c, ...this.phpBody()] }); }
      if (w === "else") { this.i++; if (this.is("if")) return this.php(); return this.node("seq", line, { body: this.phpBody() }); }
      if (/^(try|finally|do)$/.test(w)) { this.i++; return this.node("seq", line, { body: this.phpBody() }); }
      if (w === "catch" || w === "declare") { this.i++; this.skip(); return this.node("seq", line, { body: this.is(";") ? [] : this.phpBody() }); }
      if (w === "for") { this.i++; const end = this.match(this.i); this.i++; const body = []; while (this.i < end) { this.safe(body, 0); } this.i = end + 1; return this.node("seq", line, { body: [...body, ...this.phpBody()] }); }
      if (w === "foreach") { this.i++; this.need("("); const [it, k, v] = this.within(1, () => { const e = this.expr(); this.need("as"); this.eat("&"); let a = this.unary(), b = null; if (this.eat("=>")) { this.eat("&"); b = this.unary(); } this.need(")"); return [e, b ? a : null, b ?? a]; }); return this.node("each", line, { to: v, key: k, it, body: this.phpBody() }); }
      if (w === "case" || w === "default") { this.i++; while (!this.is(":") && !this.is(";") && !this.is("=>") && this.t !== END) this.i++; this.i++; return null; }
      if (/^(endif|endforeach|endwhile|endfor|endswitch|break|continue|goto)$/.test(w)) { while (!this.is(";") && this.t !== END) this.i++; return null; }
      if (w === "return") { this.i++; const v = this.is(";") ? NONE : this.expr(); this.eat(";"); return this.node("ret", line, { v }); }
      if (w === "echo") { this.i++; const args = []; do args.push({ v: this.expr() }); while (this.eat(",")); return this.node("call", line, { f: this.node("id", line, { n: "echo" }), args }); }
      if (/^(global|const)$/.test(w) || (w === "static" && this.peek().t === "var")) { this.i++; if (w === "static") return this.expr(); while (!this.is(";") && this.t !== END) this.i++; return null; }
    }
    const e = this.expr(); if (this.t !== END && !this.eat(";") && !this.is("}") && !this.is(")")) throw new Error("; expected"); return e;
  }
  phpBody() { if (this.eat(":")) { const body = []; while (this.t !== END && !/^(endif|endforeach|endwhile|endfor|endswitch|else|elseif)$/i.test(this.t.v)) this.safe(body, 0); return body; } const body = []; if (this.is(";")) { this.i++; return body; } this.safe(body, 0); return body; }
  phpFn(line, mods = []) { const n = this.t.v; this.i++; const params = this.params(this.match(this.i), true); while (!this.is("{") && !this.is(";") && this.t !== END) this.i++; const body = this.eat("{") ? this.within(0, () => this.until("}")) : null; return body ? this.node("def", line, { n, params, body, stat: mods.includes("static") }) : null; }
  phpMember() {
    const line = this.t.line, mods = []; if (this.eat(";")) return null;
    if (this.is("use")) { while (!this.is(";") && !this.is("{") && this.t !== END) this.i++; if (this.is("{")) this.skip(); return null; }
    while (PHP_MOD.test(this.t.v) && this.t.t === "id") { mods.push(this.t.v); this.i++; }
    if (this.is("const") || this.is("case")) { while (!this.is("=") && !this.is(";") && this.t !== END) this.i++; const n = this.s[this.i - 1].v; if (!this.eat("=")) return null; const v = this.expr(); return this.node("field", line, { n, v, type: "" }); }
    if (this.eat("function")) { this.eat("&"); return this.phpFn(line, mods); }
    let type = ""; while (this.t.t !== "var" && this.t !== END && !this.is(";") && !this.is("}")) { if (this.t.t === "id") type += (type ? "|" : "") + this.t.v; this.i++; }
    if (this.t.t !== "var") return null; const n = this.t.v; this.i++; const v = this.eat("=") ? this.expr() : NONE; if (this.is("{")) this.skip(); this.eat(";"); return this.node("field", line, { n, v, type });
  }

  // ---- C# ----
  /** Index after a type that starts at j, or j when there is none. */
  type(j, bare) {
    const from = j; if (this.s[j]?.t !== "id" && this.s[j]?.v !== "(") return from;
    if (this.s[j].v === "(") { const e = this.match(j); if (this.s[j + 1]?.t !== "id" || e >= this.s.length || !this.s.slice(j, e).some((x) => x.v === ",") || this.s.slice(j + 1, e).some((x) => x.t === "str" || x.t === "num" || (x.t === "op" && !/^[.,<>?[\]()]$/.test(x.v)))) return from; j = e + 1; }
    else { if (/^(return|await|new|if|else|throw|var|in|is|as|yield|case|when|not)$/.test(this.s[j].v) && this.s[j].v !== "var") return from; j++; while ((this.s[j]?.v === "." || this.s[j]?.v === "::") && this.s[j + 1]?.t === "id") j += 2; }
    if (this.s[j]?.v === "<") { const e = this.generic(j); if (e < 0) return from; j = e; }
    if (bare) return j;
    while (this.s[j]?.v === "?" || (this.s[j]?.v === "[" && /^[\],]$/.test(this.s[j + 1]?.v ?? ""))) { if (this.s[j].v === "?") j++; else j = this.match(j) + 1; }
    return j;
  }
  generic(j) { let d = 0; for (let k = j; k < Math.min(j + 60, this.s.length); k++) { const t = this.s[k]; if (t.v === "<" && t.t === "op") d++; else if (t.v === ">" && t.t === "op") { if (--d === 0) return k + 1; } else if (!(t.t === "id" || /^(,|\.|\?|\[|\]|\(|\)|::)$/.test(t.v))) return -1; } return -1; }
  typeName(a, b) { return this.s.slice(a, b).map((x) => x.v).join(""); }
  cs() {
    const t = this.t, line = t.line;
    if (this.eat("{")) return this.node("seq", line, { body: this.until("}") });
    if (this.is("}") || this.is(")")) { this.i++; return null; }
    if (this.is("[") && /^(assembly|module)$/.test(this.peek().v) && this.peek(2).v === ":") { this.skip(); return null; }
    if (this.is("[")) { const e = this.match(this.i); if (/^(id)$/.test(this.s[e + 1]?.t ?? "") || this.s[e + 1]?.v === "[") { this.i = e + 1; return this.cs(); } }
    if (t.t === "id") {
      const kind = this.csClass(); if (kind) return kind;
      if (t.v === "global" && this.peek().v === "using") { this.i++; return this.cs(); }
      if (t.v === "using" && !this.is2("(")) {
        const e = this.type(this.i + 1); if (this.peek().v === "static" || this.s[e]?.v === ";" || this.s[this.i + 2]?.v === "=" ) { this.i++; this.eat("static"); let as = ""; if (this.peek().v === "=") { as = this.t.v; this.i += 2; } let from = ""; while (!this.is(";") && this.t !== END) { from += this.t.v; this.i++; } this.eat(";"); return this.node("use", line, { n: "*", from, as: as || from.split(".").pop() }); }
        this.i++; return this.cs();
      }
      if (t.v === "namespace") { this.i++; while (!this.is("{") && !this.is(";") && this.t !== END) this.i++; return this.eat("{") ? this.node("seq", line, { body: this.until("}") }) : null; }
      if (/^(if|while|switch|lock|using|fixed|for)$/.test(t.v) && this.is2("(")) { this.i++; const end = this.match(this.i); this.i++; const body = []; while (this.i < end) { const at = this.i; try { const x = this.csSimple(); if (x) body.push(x); } catch { this.i = end; } this.eat(";"); this.eat(","); if (this.i === at) this.i++; } this.i = end + 1; const b = []; if (!this.eat(";")) this.safe(b, 0); return this.node("seq", line, { body: [...body, ...b] }); }
      if (t.v === "await" && this.peek().v === "foreach") { this.i++; return this.cs(); }
      if (t.v === "foreach") { this.i++; this.need("("); const e = this.is("(") || this.is("var") && this.peek().v === "(" ? -1 : this.type(this.i); let to; if (e < 0) { this.eat("var"); to = this.within(1, () => this.target()); } else { this.i = e; to = this.node("id", line, { n: this.t.v }); this.i++; } this.need("in"); const it = this.within(1, () => this.expr()); this.need(")"); const b = []; this.safe(b, 0); return this.node("each", line, { to, it, body: b }); }
      if (/^(else|try|finally|do|unsafe|checked)$/.test(t.v)) { this.i++; const b = []; this.safe(b, 0); return this.node("seq", line, { body: b }); }
      if (t.v === "catch") { this.i++; if (this.is("(")) this.skip(); if (this.eat("when")) this.skip(); const b = []; this.safe(b, 0); return this.node("seq", line, { body: b }); }
      if (t.v === "case" || (t.v === "default" && this.peek().v === ":")) { while (!this.is(":") && !this.is(";") && this.t !== END) this.i++; this.i++; return null; }
      if (/^(break|continue|goto)$/.test(t.v) || (t.v === "yield" && this.peek().v === "break")) { while (!this.is(";") && this.t !== END) this.i++; return null; }
      if (t.v === "await" && this.peek().v === "using") { this.i++; return this.cs(); }
      if (t.v === "throw" && this.is2(";")) { this.i += 2; return null; }
      if (t.v === "return" || (t.v === "yield" && this.peek().v === "return")) { this.i += t.v === "yield" ? 2 : 1; const v = this.is(";") ? NONE : this.expr(); this.eat(";"); return this.node("ret", line, { v }); }
      // A function inside a function: Type Name(…) { … } or => …
      const j = CS_MOD.test(t.v) ? this.i + 1 : this.i, e = this.type(j); if (e > j && this.s[e]?.t === "id" && this.s[e + 1]?.v === "(" && /^(\{|=>)$/.test(this.s[this.match(e + 1) + 1]?.v ?? "")) { this.i = e; return this.csFn(line); }
    }
    const x = this.csSimple(); if (this.t !== END && !this.eat(";") && !this.is("}")) throw new Error("; expected"); return x;
  }
  is2(v) { return this.peek().v === v && this.peek().t === "op"; }
  csSimple() { // a declaration or an expression
    const line = this.t.line; let j = this.i; while (this.s[j]?.v === "const" || this.s[j]?.v === "await" && this.s[j + 1]?.v === "using") j++;
    if (this.s[j]?.v === "var" && this.s[j + 1]?.v === "(") { this.i = j + 1; const to = this.within(1, () => this.target()); this.need("="); return this.node("set", line, { to, v: this.expr(), op: "=" }); }
    const e = this.type(j);
    if (e > j && this.s[e]?.t === "id" && /^(=|;|,|\)|in)$/.test(this.s[e + 1]?.v ?? "") && !/^(is|as|and|or|switch|with)$/.test(this.s[e].v)) { const type = this.typeName(j, e); this.i = e; const body = []; do { const to = this.node("id", this.t.line, { n: this.t.v }); this.i++; body.push(this.eat("=") ? this.node("set", line, { to, v: this.expr(1), op: "=", type }) : this.node("decl", line, { to, type })); } while (this.eat(",")); return body.length === 1 ? body[0] : this.node("seq", line, { body }); }
    return this.expr();
  }
  csFn(line, mods = []) {
    const n = this.t.v; this.i++; if (this.is("<")) { const e = this.generic(this.i); if (e > 0) this.i = e; } const params = this.params(this.match(this.i), true);
    while (!this.is("{") && !this.is("=>") && !this.is(";") && this.t !== END) { if (this.is("(")) this.skip(); else this.i++; }
    let body = null; if (this.eat("{")) body = this.within(0, () => this.until("}")); else if (this.eat("=>")) { const l = this.t.line; body = [this.node("ret", l, { v: this.expr() })]; this.eat(";"); } else this.eat(";");
    return body ? this.node("def", line, { n, params, body, stat: mods.includes("static") }) : null;
  }
  csClass() {
    let j = this.i; while (CS_MOD.test(this.s[j]?.v ?? "")) j++; if (!/^(class|record|struct|interface|enum)$/.test(this.s[j]?.v ?? "") || this.s[j + 1]?.t !== "id") return null;
    const kind = this.s[j].v, line = this.s[j].line; j++; if (/^(class|struct)$/.test(this.s[j].v) && kind === "record") j++; const n = this.s[j].v; this.i = j + 1; if (this.is("<")) this.i = Math.max(this.generic(this.i), this.i + 1);
    const primary = this.is("(") ? this.params(this.match(this.i), true) : []; const bases = [];
    while (!this.is("{") && !this.is(";") && this.t !== END) { if (this.is("<")) { const e = this.generic(this.i); this.i = e > 0 ? e : this.i + 1; } else if (this.is("(")) this.skip(); else { if (this.t.t === "id") bases.push(this.t.v); this.i++; } }
    const body = []; if (this.eat("{")) { if (kind === "enum") { this.i--; this.skip(); } else { while (!this.is("}") && this.t !== END) { const at = this.i; try { const x = this.csMember(n); if (x) body.push(...(Array.isArray(x) ? x : [x])); } catch { this.deep = 0; this.i = at; this.over1(); } if (this.i === at) this.i++; } this.i++; } } else this.eat(";");
    return this.node("class", line, { n, bases, body, primary, data: kind !== "class" });
  }
  csMember(cls) {
    if (this.eat(";")) return null; while (this.is("[")) this.skip(); const inner = this.csClass(); if (inner) return inner; const line = this.t.line, mods = []; while (CS_MOD.test(this.t.v) && this.t.t === "id") { mods.push(this.t.v); this.i++; }
    if (this.t.v === cls && this.peek().v === "(") { const f = this.csFn(line, mods); if (f) f.n = "constructor"; return f; }
    if (this.is("~")) { while (!this.is("{") && this.t !== END) this.i++; this.skip(); return null; }
    const e = this.type(this.i); if (e <= this.i || this.s[e]?.t !== "id") throw new Error("member"); const type = this.typeName(this.i, e); this.i = e;
    while (this.peek().v === "." && this.peek(2).t === "id") this.i += 2; // an interface's method, named in full
    if (this.peek().v === "(" || (this.peek().v === "<" && this.s[this.generic(this.i + 1)]?.v === "(")) return this.csFn(line, mods);
    if (this.is("this")) { while (!this.is("{") && !this.is("=>") && this.t !== END) this.i++; if (this.is("{")) this.skip(); return null; }
    const n = this.t.v; this.i++; const out = [];
    if (this.is("{")) { this.skip(); out.push(this.node("field", line, { n, type, v: this.eat("=") ? this.expr() : NONE })); } else if (this.eat("=>")) out.push(this.node("def", line, { n, params: [], body: [this.node("ret", line, { v: this.expr() })], getter: true })); else { out.push(this.node("field", line, { n, type, v: this.eat("=") ? this.expr() : NONE })); while (this.eat(",")) { const m = this.t.v; this.i++; out.push(this.node("field", line, { n: m, type, v: this.eat("=") ? this.expr() : NONE })); } }
    this.eat(";"); return out;
  }

  // ---- Ruby ----
  rbBody(stop) { const body = []; while (this.t !== END && !(this.t.t === "id" && stop.includes(this.t.v))) this.safe(body, 0); return body; }
  modifiers(e) { // x if y, x rescue z
    while (!this.over && this.t.t === "id" && /^(if|unless|while|until|rescue|and|or)$/.test(this.t.v)) { const w = this.t.v, line = this.t.line; this.i++; const c = this.expr(); e = w === "rescue" || w === "or" ? this.node("bin", line, { op: "or", a: e, b: c }) : this.node("seq", line, { body: [c, e] }); } return e;
  }
  rb() {
    const t = this.t, line = t.line;
    if (t.t === "op" && /^[})\]]$/.test(t.v)) { this.i++; return null; }
    if (t.t === "id") {
      if (t.v === "end") { this.i++; return null; }
      if (/^(module|class)$/.test(t.v)) {
        this.i++; if (this.eat("<<")) { this.expr(); const body = this.rbBody(["end"]); this.eat("end"); for (const b of body) if (b.k === "def") b.stat = true; return this.node("seq", line, { body }); }
        let n = this.t.v, ns = ""; this.i++; while (this.eat("::")) { ns += `${n}::`; n = this.t.v; this.i++; } const bases = []; if (this.eat("<")) { while (!this.t.nl && !this.is(";") && this.t !== END) { if (this.t.t === "id") bases.push(this.t.v); this.i++; } }
        const had = this.vars; this.vars = new Set(); const body = this.within(0, () => this.rbBody(["end"])); this.eat("end"); this.vars = had; return this.node(t.v === "class" ? "class" : "mod", line, { n, ns, bases, body });
      }
      if (t.v === "def") {
        this.i++; let stat = false, n = this.t.v; if (this.t.t === "key") { this.i++; } else { this.i++; if (this.is(".")) { stat = true; this.i++; n = this.t.v; this.i++; } } while (!this.is("(") && !this.t.sp && !this.t.nl && this.t.t === "op" && !this.is(";")) this.i++;
        const had = this.vars; this.vars = new Set(); let params = [];
        if (this.is("(") && !this.t.nl) params = this.params(this.match(this.i), true); else if (!this.t.nl && !this.is("=") && !this.is(";")) { let j = this.i; while (this.s[j] && !this.s[j].nl && this.s[j].v !== ";") j++; params = this.params(j); this.i = j; }
        let body; if (this.is("=") && !this.t.nl) { this.i++; body = [this.simple()]; } else { body = this.within(0, () => this.rbBody(["end"])); this.eat("end"); }
        this.vars = had; return this.node("def", line, { n: n.replace(/=$/, ""), params, body, stat, last: true });
      }
      if (/^(if|unless|elsif|while|until|when)$/.test(t.v)) { this.i++; const had = this.noDo; this.noDo = true; const c = this.within(0, () => { const e = [this.expr()]; while (this.eat(",")) e.push(this.expr()); return this.node("seq", line, { body: e }); }); this.noDo = had; if (t.v === "when") { this.eat("then"); return this.node("seq", line, { body: [c] }); } this.eat("then"); this.eat("do"); if (t.v === "elsif") return this.node("seq", line, { body: [c] }); const body = this.rbBody(["end"]); this.eat("end"); return this.modified(this.node("seq", line, { body: [c, ...body], alt: true })); }
      if (/^(else|ensure|then|begin)$/.test(t.v)) { this.i++; if (t.v !== "begin") return null; const body = this.rbBody(["end"]); this.eat("end"); return this.modified(this.node("seq", line, { body, alt: true })); }
      if (t.v === "rescue") { this.i++; while ((!this.t.nl || this.s[this.i - 1].v === ",") && this.t !== END && !this.is("then")) this.i++; return null; }
      if (t.v === "case") { this.i++; const c = this.t.nl ? NONE : this.expr(); const body = this.rbBody(["end"]); this.eat("end"); return this.modified(this.node("seq", line, { body: [c, ...body], alt: true })); }
      if (t.v === "for") { this.i++; const to = this.target(); while (this.eat(",")) this.target(); this.need("in"); const had = this.noDo; this.noDo = true; const it = this.expr(); this.noDo = had; this.eat("do"); if (to.k === "id") this.vars.add(to.n); const body = this.rbBody(["end"]); this.eat("end"); return this.node("each", line, { to, it, body }); }
      if (t.v === "return") { this.i++; const none = this.over || /^(if|unless)$/.test(this.t.v); const r = this.node("ret", line, { v: none ? NONE : this.list() }); return this.modifiers(r); }
      if (/^(private|public|protected|next|break|redo|retry|module_function)$/.test(t.v) && (this.peek().nl || this.peek() === END || (/^(private|public|protected)$/.test(t.v) && this.peek().v === "def") || (/^(next|break)$/.test(t.v)))) { this.i++; if (this.is("def")) return this.rb(); if (this.over || this.t.t === "id" && RB_STOP.test(this.t.v)) return this.over ? null : this.modifiers(NONE); return this.modifiers(this.expr()); }
    }
    return this.modifiers(this.simple());
  }
  modified(e) { return this.postfix(e); }
}
