// Findings the team has decided about, recorded next to the code: a comment in the file, or an entry in
// privacy.yaml. Every suppression needs a reason, so it documents a decision instead of hiding a problem.
//
//   // veritrail-ignore VT-STORE-002: tokens live on an encrypted, private volume
//   # veritrail-ignore VT-LOG-001, VT-URL-001: debug build only
//   // veritrail-ignore-file VT-PII-001: generated fixtures with fake data
//
// A line comment covers its own line and the next code line. privacy.yaml:
//
//   ignore:   # human
//     - rule: VT-STORE-002
//       path: internal/aulaapi/tokenstore.go
//       reason: tokens live on an encrypted, private volume

const RULE = /VT-[A-Z0-9]+-\d{3}/g;
const INLINE = /veritrail-ignore(-file)?\s+((?:VT-[A-Z0-9]+-\d{3}\s*,?\s*)+)(?:[:\-–]\s*(.*?))?\s*(?:\*\/|-->)?\s*$/;

/** privacy.yaml's ignore: list (rule, path glob, reason). */
export function parseIgnores(text) {
  const out = [];
  let inside = false, cur = null;
  for (const raw of String(text ?? "").split(/\r?\n/)) {
    if (/^ignore:/.test(raw)) { inside = true; continue; }
    if (inside && /^\S/.test(raw) && !/^#/.test(raw)) inside = false;
    if (!inside) continue;
    const item = raw.match(/^\s*-\s*rule:\s*["']?(VT-[A-Z0-9]+-\d{3})["']?/);
    if (item) { cur = { rule: item[1], path: "*", reason: "" }; out.push(cur); continue; }
    const kv = raw.match(/^\s+(path|reason):\s*(.*?)\s*(#.*)?$/);
    if (kv && cur) cur[kv[1]] = kv[2].replace(/^["']|["']$/g, "");
  }
  return out;
}

const globRe = (g) => new RegExp("^" + g.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*\*/g, "\u0000").replace(/\*/g, "[^/]*").replace(/\u0000/g, ".*") + "$");

/**
 * Splits findings into those still open and those suppressed with a reason. Comments without a reason do not
 * suppress anything; they are returned as problems so the developer can add one.
 */
export function applySuppressions(findings, files, ignores = []) {
  const byFile = new Map(files.map((x) => [x.path, x]));
  const problems = [];
  const inlineFor = (path) => {
    const x = byFile.get(path);
    if (!x) return [];
    if (!x._ignores) {
      x._ignores = [];
      x.lines.forEach((l, i) => {
        const m = l.match(INLINE);
        if (!m) return;
        const rules = m[2].match(RULE) ?? [];
        const reason = (m[3] ?? "").trim();
        if (reason.length < 3) { problems.push({ file: path, line: i + 1, rules }); return; }
        // Own line, or the next line that holds code when the comment stands alone.
        let next = i + 1;
        while (next < x.lines.length && !x.lines[next].trim()) next++;
        x._ignores.push({ rules, reason, whole: Boolean(m[1]), lines: [i + 1, next + 1], at: i + 1 });
      });
    }
    return x._ignores;
  };
  for (const ig of ignores) if (!ig.reason || ig.reason.length < 3) problems.push({ file: "privacy.yaml", line: 0, rules: [ig.rule] });
  const kept = [], suppressed = [];
  for (const f of findings) {
    // A finding that covers several lines (one log finding per file) is ignored only when every line is.
    const own = f.file ? inlineFor(f.file).filter((g) => g.rules.includes(f.rule)) : [];
    const per = (f.lines ?? [f.line]).map((ln) => own.find((g) => g.whole || g.lines.includes(ln)));
    const hit = per.length && per.every(Boolean) ? per[0] : null;
    if (hit) { suppressed.push({ ...f, suppressed: { reason: hit.reason, source: "code", at: `${f.file}:${hit.at}` } }); continue; }
    const yml = ignores.find((g) => g.rule === f.rule && g.reason && g.reason.length >= 3 && (g.path === "*" || g.path === "" || (f.file && globRe(g.path).test(f.file))));
    if (yml) { suppressed.push({ ...f, suppressed: { reason: yml.reason, source: "privacy.yaml", at: "privacy.yaml" } }); continue; }
    kept.push(f);
  }
  return { kept, suppressed, problems };
}
