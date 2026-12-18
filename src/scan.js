import { parseSql } from "./sql.js";
import { detectVendors } from "./vendors.js";
import { runRules } from "./rules.js";
import { buildYaml, parseHuman } from "./privacy-yaml.js";
import { applySuppressions } from "./suppress.js";

export const VERSION = "0.5.0";
const ORDER = { risk: 0, warn: 1, info: 2 };

/**
 * Scans files that are already read ([{ path, text, lines }]) and returns findings, the data map and privacy.yaml.
 * Pure: no disk or network, so the CLI and the app share it.
 */
export function scanFiles(files, { name = "system", human, vendorIds, ignores } = {}) {
  // Without values from the caller, use the privacy.yaml in the scanned files (e.g. a repository fetched from GitHub).
  if (human === undefined) {
    const own = files.find((f) => f.path === "privacy.yaml");
    const parsed = own ? parseHuman(own.text) : { human: new Map(), vendorIds: null };
    human = parsed.human;
    if (vendorIds === undefined) vendorIds = parsed.vendorIds;
    if (ignores === undefined) ignores = parsed.ignores;
  }
  if (ignores === undefined) ignores = [];
  if (vendorIds === undefined) vendorIds = null;
  const tables = parseSql(files);
  const vendors = detectVendors(files);
  const accountsFile = files.find((x) => /\.auth\.(signUp|signInWithPassword|signInWithOtp|signInWithOAuth)\(/.test(x.text));
  const uploads = [];
  for (const x of files) x.lines.forEach((l, i) => {
    const m = l.match(/storage\s*\.from\(\s*["'`]([\w-]+)["'`]\s*\)\s*\.(upload|createSignedUploadUrl|uploadToSignedUrl)/) || (/\.(upload|createSignedUploadUrl|uploadToSignedUrl)\(/.test(l) && (x.lines[i - 1] || "").match(/storage\s*\.from\(\s*["'`]([\w-]+)["'`]/));
    if (m && !uploads.some((u) => u.bucket === m[1])) uploads.push({ bucket: m[1], source: `${x.path}:${i + 1}`, removed: files.some((y) => /storage[\s\S]{0,80}\.remove\(/.test(y.text)) });
  });
  // Decisions recorded in the code or privacy.yaml (with a reason) take a finding out of the open list.
  const { kept: findings, suppressed, problems: ignoreProblems } = applySuppressions(runRules({ files, tables, vendors, existingVendorIds: vendorIds }), files, ignores);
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
  const yaml = buildYaml({ system, builtWith, tables, vendors, uploads, accounts: accountsFile ? accountsFile.path : null, findings, version: VERSION, human, ignores });
  const count = (s) => findings.filter((x) => x.severity === s).length;
  const personal = tables.filter((t) => t.personal && t.schema === "public");
  return {
    version: VERSION, system, builtWith, files: files.length, findings, yaml, suppressed, ignoreProblems,
    counts: { risk: count("risk"), warn: count("warn"), info: count("info") },
    activities: personal.length + uploads.length + (accountsFile ? 1 : 0),
    vendors: vendors.map((v) => ({ id: v.id, name: v.name, country: v.country, transfer: v.transfer, category: v.category, evidence: v.evidence })),
    processing: tables.filter((t) => t.personal).map((t) => ({ table: t.name, rls: t.rls, fields: t.fields.map((x) => ({ column: x.column, category: x.pii.category })) })),
    uploads, accounts: accountsFile ? accountsFile.path : null,
  };
}
