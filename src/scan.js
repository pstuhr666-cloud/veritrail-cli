import { parseSql } from "./sql.js";
import { detectVendors } from "./vendors.js";
import { erasureMap, runRules } from "./rules.js";
import { isDevConfig } from "./files.js";
import { buildYaml, parseHuman } from "./privacy-yaml.js";
import { applySuppressions } from "./suppress.js";
import { unknownServices } from "./unknown.js";
import { addTraces, flowList, receives, traceData, word } from "./trace.js";

export const VERSION = "0.13.0";
const ORDER = { risk: 0, warn: 1, info: 2 };

/**
 * Scans files that are already read ([{ path, text, lines }]) and returns findings, the data map and privacy.yaml.
 * Pure: no disk or network, so the CLI and the app share it.
 */
export function scanFiles(files, { name = "system", human, vendorIds, ignores, customVendors } = {}) {
  // Without values from the caller, use the privacy.yaml in the scanned files (e.g. a repository fetched from GitHub).
  if (human === undefined) {
    const own = files.find((f) => f.path === "privacy.yaml");
    const parsed = own ? parseHuman(own.text) : { human: new Map(), vendorIds: null, customVendors: [] };
    human = parsed.human;
    if (vendorIds === undefined) vendorIds = parsed.vendorIds;
    if (ignores === undefined) ignores = parsed.ignores;
    if (customVendors === undefined) customVendors = parsed.customVendors;
  }
  if (customVendors === undefined) customVendors = [];
  if (ignores === undefined) ignores = [];
  if (vendorIds === undefined) vendorIds = null;
  const tables = parseSql(files);
  // Catalogue vendors plus the team's own (custom: true in privacy.yaml). A custom vendor with no packages or URLs is
  // still documented, but has no evidence in the code and so raises no finding.
  // Files marked "veritrail-ignore-file VT-…: reason" (example code, docs in strings) do not count as evidence of a vendor.
  const marked = new Set(files.filter((f) => /veritrail-ignore-file\s+VT-/.test(f.text.slice(0, 500))).map((f) => f.path));
  const detected = detectVendors(files, customVendors.filter((c) => c.packages.length || c.urls.length))
    // …and neither does development or test config (.env.development, docker-compose.dev.yml): not what runs in production.
    .map((v) => ({ ...v, evidence: v.evidence.filter((e) => !marked.has(e.file) && !isDevConfig(e.file)) })).filter((v) => v.evidence.length);
  const vendors = [...detected, ...customVendors.filter((c) => !detected.some((d) => d.id === c.id)).map((c) => ({ ...c, evidence: [] }))];
  // People can correct where a vendor runs (self-hosted, EU region): "# human" values win over the catalogue.
  for (const v of vendors) {
    const own = (k) => human.get(`vendors:${v.id}.${k}`)?.replace(/^"(.*)"$/, "$1");
    if (own("country")) v.country = own("country");
    if (own("transfer")) v.transfer = /^check/i.test(own("transfer")) ? "check" : own("transfer");
    if (own("hosting")) v.hosting = own("hosting");
  }
  const accountsFile = files.find((x) => /\.auth\.(signUp|signInWithPassword|signInWithOtp|signInWithOAuth)\(/.test(x.text));
  const uploads = [];
  for (const x of files) if (x.text.includes("pload")) x.lines.forEach((l, i) => {
    const m = l.match(/storage\s*\.from\(\s*["'`]([\w-]+)["'`]\s*\)\s*\.(upload|createSignedUploadUrl|uploadToSignedUrl)/) || (/\.(upload|createSignedUploadUrl|uploadToSignedUrl)\(/.test(l) && (x.lines[i - 1] || "").match(/storage\s*\.from\(\s*["'`]([\w-]+)["'`]/));
    if (m && !uploads.some((u) => u.bucket === m[1])) uploads.push({ bucket: m[1], source: `${x.path}:${i + 1}`, removed: files.some((y) => /storage[\s\S]{0,80}\.remove\(/.test(y.text)) });
  });
  // The way the data takes through the code, also across files.
  const traces = traceData(files, { vendors });
  for (const v of vendors) { const r = receives(v.id, traces); if (r) v.receives = r; }
  // Decisions recorded in the code or privacy.yaml (with a reason) take a finding out of the open list.
  const { kept: findings, suppressed, problems: ignoreProblems } = applySuppressions(addTraces(runRules({ files, tables, vendors: vendors.filter((v) => v.evidence.length), existingVendorIds: vendorIds }), traces), files, ignores);
  findings.sort((a, b) => ORDER[a.severity] - ORDER[b.severity] || a.rule.localeCompare(b.rule));
  const builtWith = [];
  const has = (re) => files.some((x) => re.test(x.path));
  const pkgText = files.filter((x) => x.path.endsWith("package.json")).map((x) => x.text).join("\n");
  if (/lovable-tagger/.test(pkgText) || has(/^\.lovable\//) || files.some((x) => x.path.endsWith("integrations/supabase/client.ts") && /automatically generated/i.test(x.text))) builtWith.push("Lovable");
  if (has(/^\.bolt\//)) builtWith.push("Bolt");
  if (has(/^\.cursor(rules|\/)/)) builtWith.push("Cursor");
  if (has(/(^|\/)CLAUDE\.md$/)) builtWith.push("Claude Code");
  if (has(/^\.github\/copilot-instructions\.md$/)) builtWith.push("GitHub Copilot");
  const system = (() => { try { return JSON.parse(files.find((x) => x.path === "package.json")?.text || "{}").name || name; } catch { return name; } })();
  // Services in the code that are not on the vendor list: a person decides whether they get personal data.
  const unknown = unknownServices(files.filter((f) => !marked.has(f.path) && !isDevConfig(f.path)), { custom: customVendors }).map((u) => {
    const data = [...new Set(traces.filter((t) => t.kind === "vendor" && !t.vendor && t.to === u.name).flatMap((t) => t.data.map(word)))];
    return data.length ? { ...u, receives: data } : u;
  });
  const erasure = erasureMap(files, vendors.filter((v) => v.evidence.length));
  const yaml = buildYaml({ erasure, system, builtWith, tables, vendors, uploads, accounts: accountsFile ? accountsFile.path : null, findings, version: VERSION, human, ignores });
  const count = (s) => findings.filter((x) => x.severity === s).length;
  const personal = tables.filter((t) => t.personal && t.schema === "public");
  return {
    version: VERSION, system, builtWith, files: files.length, findings, yaml, suppressed, ignoreProblems,
    counts: { risk: count("risk"), warn: count("warn"), info: count("info") },
    activities: personal.length + uploads.length + (accountsFile ? 1 : 0),
    vendors: vendors.map((v) => ({ id: v.id, name: v.name, country: v.country, transfer: v.transfer, category: v.category, evidence: v.evidence, ...(v.hosting ? { hosting: v.hosting } : {}), ...(v.receives ? { receives: v.receives } : {}), ...(v.custom ? { custom: true } : {}) })),
    processing: tables.filter((t) => t.personal).map((t) => ({ table: t.name, rls: t.rls, fields: t.fields.map((x) => ({ column: x.column, category: x.pii.category })) })),
    // Where personal data leaves the code and the way it took: file names, lines and names, never the code.
    flows: flowList(traces),
    uploads, accounts: accountsFile ? accountsFile.path : null,
    unknown,
    // Where an account deletion reaches: per vendor that keeps a copy of the person, whether the code deletes it there.
    erasure: { deletePath: erasure.deletePath, vendors: erasure.map(({ vendor, name, keeps, reached, evidence }) => ({ vendor, name, keeps, reached, evidence })) },
  };
}
