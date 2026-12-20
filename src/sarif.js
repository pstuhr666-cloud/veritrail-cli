import { RULES } from "./rules.js";

// SARIF 2.1.0 – the format GitHub code scanning, GitLab and most CI tools read. One result per finding, with the
// file and line; findings without a place (e.g. "no export function") point at the repository root.
// Findings ignored with a reason are included as suppressed results with that reason as the justification, so a
// decision stays visible and auditable in code scanning instead of silently disappearing. They never fail a build.

const LEVEL = { risk: "error", warn: "warning", info: "note" };
const HELP = "https://veritrail.eu/docs/rules/";

export function toSarif(r, { version }) {
  const all = [...r.findings, ...(r.suppressed ?? [])];
  const used = [...new Set(all.map((f) => f.rule))];
  return {
    $schema: "https://json.schemastore.org/sarif-2.1.0.json",
    version: "2.1.0",
    runs: [{
      tool: { driver: {
        name: "Veritrail", version, informationUri: "https://veritrail.eu", semanticVersion: version,
        rules: used.map((id) => ({
          id, name: id.replace(/-/g, ""), shortDescription: { text: RULES[id]?.title ?? id },
          fullDescription: { text: RULES[id]?.why ?? "" }, help: { text: `Fix: ${RULES[id]?.fix ?? ""}`, markdown: `**Fix:** ${RULES[id]?.fix ?? ""}\n\n[Rule documentation](${HELP})` },
          helpUri: HELP, defaultConfiguration: { level: LEVEL[RULES[id]?.severity] ?? "warning" },
          properties: { tags: ["privacy", "gdpr"] },
        })),
      } },
      results: all.map((f) => ({
        ruleId: f.rule, level: LEVEL[f.severity] ?? "warning",
        message: { text: `${f.title}: ${f.detail}` },
        locations: [{ physicalLocation: { artifactLocation: { uri: f.file || "privacy.yaml" }, ...(f.file && f.line ? { region: { startLine: f.line } } : {}) } }],
        // Stable across runs for the same finding, so code scanning can track it.
        partialFingerprints: { veritrail: `${f.rule}|${f.file ?? ""}|${String(f.detail).replace(/\d+/g, "#")}` },
        ...(f.suppressed ? { suppressions: [{ kind: f.suppressed.source === "code" ? "inSource" : "external", status: "accepted", justification: `${f.suppressed.reason} (${f.suppressed.at})` }] } : {}),
      })),
    }],
  };
}
