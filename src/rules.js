import { classifyField, isPersonObject } from "./pii.js";
import { isClientFile, isTestFile } from "./files.js";

// The rule set. Each finding: { rule, severity, title, file, line, detail }.

export const RULES = {
  "VT-REG-001": { severity: "warn", title: "Non-EU cloud region", why: "Personal data stored or processed in a region outside the EU/EEA is a third-country transfer that needs a legal basis and must be documented.", fix: "Choose an EU region (e.g. eu-central-1 / Frankfurt, fra1, eu-west-1) or document the transfer basis in privacy.yaml." },
  "VT-SHEET-001": { severity: "risk", title: "Personal data in a spreadsheet or no-code store", why: "Spreadsheets and no-code tables usually lack access control, retention and a data processing agreement for the purpose.", fix: "Store the data in your database with access rules and a retention period, and keep spreadsheets for aggregated numbers only." },
  "VT-RLS-001": { severity: "risk", title: "Table with personal data and no Row Level Security", why: "With Supabase and similar backends the browser talks to the database directly. Without RLS anyone with the public key can read every row.", fix: "alter table <name> enable row level security; and add policies that tie rows to the signed-in user or organisation." },
  "VT-RLS-002": { severity: "warn", title: "Row Level Security cannot be verified", why: "The app reads and writes Supabase tables from the code, but the repository has no migrations, so nobody can see whether RLS is on.", fix: "Export the schema to supabase/migrations (supabase db pull) and enable RLS with policies on every table." },
  "VT-RLS-003": { severity: "risk", title: "Policy lets everyone read personal data", why: "A policy with using (true) makes every row readable for anyone with the public key – RLS is on, but it protects nothing.", fix: "Replace using (true) with a condition such as using (auth.uid() = user_id) or membership of the organisation." },
  "VT-BUCKET-001": { severity: "info", title: "Public storage bucket", why: "Files in a public bucket can be downloaded by anyone who has or guesses the URL.", fix: "Keep public buckets for public assets only (logos, images). Use a private bucket with signed URLs for documents and uploads." },
  "VT-STORE-001": { severity: "warn", title: "Personal data stored in the browser", why: "localStorage and sessionStorage are readable by any script on the page and stay on shared computers. Health or ID data there is a serious exposure.", fix: "Keep personal data on the server and store only an identifier or session token in the browser." },
  "VT-URL-001": { severity: "warn", title: "Personal data sent in a URL to a third party", why: "Names or emails in a URL are sent to another company and end up in their logs and in browser history.", fix: "Use a random id or a hash instead of the person's data, or generate the image/resource yourself." },
  "VT-LOG-001": { severity: "risk", title: "Personal data written to logs", why: "Logs end up at your hosting or monitoring provider, often outside the EU and readable by the whole team, for weeks.", fix: "Log identifiers instead of people, e.g. { id: user.id } instead of the user object, and keep log retention short." },
  "VT-CPR-001": { severity: "risk", title: "National ID number in code or test data", why: "CPR and similar national ID numbers are specially protected and must not appear in code, fixtures or logs.", fix: "Remove real numbers; use clearly fake ones in tests and never log the field." },
  "VT-SEC-001": { severity: "risk", title: "Secret exposed to the browser or committed", why: "Keys in client code or committed env files give anyone full access – including to all personal data.", fix: "Keep secret keys server-side (no NEXT_PUBLIC_/VITE_ prefix), rotate the exposed key and add env files to .gitignore." },
  "VT-AI-001": { severity: "warn", title: "Data sent to an AI model provider", why: "Prompts often contain personal data. The provider is a recipient (and usually outside the EU) and must be in your records with a transfer basis and a DPA.", fix: "Record the provider in privacy.yaml, use an EU or zero-retention option where possible, and avoid sending identifiers in prompts." },
  "VT-VEN-001": { severity: "warn", title: "Non-EU vendor without a verified transfer basis", why: "Sending personal data to a company outside the EU needs a valid transfer mechanism such as the EU-US Data Privacy Framework or standard contractual clauses.", fix: "Check the vendor on the official DPF list (dataprivacyframework.gov) or sign SCCs, and record the basis in privacy.yaml." },
  "VT-VEN-002": { severity: "warn", title: "Vendor not yet in privacy.yaml", why: "Every recipient of personal data belongs in the record of processing activities.", fix: "Run veritrail scan to update privacy.yaml, then review the vendor entry." },
  "VT-RET-001": { severity: "warn", title: "Personal data with no retention rule", why: "GDPR requires personal data to be deleted when it is no longer needed. Without a deletion job, data is kept forever.", fix: "Schedule deletion, e.g. with pg_cron: select cron.schedule('cleanup', '0 3 * * *', $$delete from <table> where created_at < now() - interval '24 months'$$);" },
  "VT-FONT-001": { severity: "warn", title: "Third-party request before consent", why: "Loading fonts, tags or pixels from another company's servers sends the visitor's IP address to them without consent (cf. Regional Court of Munich, 2022).", fix: "Self-host fonts (e.g. next/font) and load analytics or pixels only after consent." },
  "VT-DSR-001": { severity: "info", title: "No account deletion path found", why: "Users have the right to erasure. Without a deletion function the request has to be handled by hand in the database.", fix: "Add a 'delete my account' action that removes the user's data (and auth user) across tables." },
};

const isComment = (l) => /^\s*(\/\/|\*|\/\*|#|<!--|--)/.test(l);
const SECRET_KEY = /(SECRET|PRIVATE|SERVICE_ROLE|PASSWORD|PASSWD|TOKEN|API_KEY|_KEY)\b/;
const PUBLIC_KEY = /^(NEXT_PUBLIC_|VITE_|EXPO_PUBLIC_|REACT_APP_|PUBLIC_)|PUBLISHABLE|ANON_KEY|_URL$|PROJECT_ID/;
const f = (rule, file, line, detail) => ({ rule, severity: RULES[rule].severity, title: RULES[rule].title, file, line, detail });
const CODE = /\.(m?[jt]sx?|cjs|vue|svelte|astro|py|rb|php|go)$/;

export function runRules({ files, tables, vendors, existingVendorIds }) {
  const out = [];
  const code = files.filter((x) => CODE.test(x.path));

  // VT-REG-001: non-EU regions in config and code
  const REGION = /\b(us|ap|sa|ca|me|af|il)-(east|west|north|south|central|northeast|southeast|southwest|northwest)-\d\b|\b(us|asia|southamerica|northamerica|australia)-(central|east|west|south|north)\d\b/;
  const VERCEL_REGION = /"(iad1|sfo1|cle1|pdx1|gru1|hnd1|icn1|kix1|sin1|syd1|bom1|hkg1|cpt1)"/;
  for (const x of files) {
    if (/\.md$/.test(x.path)) continue;
    x.lines.forEach((l, i) => {
      if (isComment(l)) return;
      if (REGION.test(l) && !/eu-|europe/.test(l)) out.push(f("VT-REG-001", x.path, i + 1, `Region ${l.match(REGION)[0]}`));
      if (x.path.endsWith("vercel.json") && /regions/.test(x.text) && VERCEL_REGION.test(l)) out.push(f("VT-REG-001", x.path, i + 1, `Vercel function region ${l.match(VERCEL_REGION)[1]} (USA/Asia)`));
    });
  }

  // VT-SHEET-001
  for (const v of vendors.filter((v) => v.category === "spreadsheet")) out.push(f("VT-SHEET-001", v.evidence[0].file, v.evidence[0].line, `${v.name} (${v.evidence[0].how})`));

  // VT-RLS-001 and VT-RET-001 from migrations
  const hasCron = files.some((x) => /cron\.schedule|deleteMany\(\s*\{\s*where:\s*\{\s*\w*(created|updated|expires)\w*\s*:\s*\{\s*lt/i.test(x.text));
  const usesSupabase = vendors.some((v) => v.id === "supabase");
  for (const t of tables.filter((t) => t.personal && t.schema === "public")) {
    const cats = [...new Set(t.fields.map((x) => x.pii.category))].join(", ") || "person records";
    // RLS only matters when the browser can reach the database directly (Supabase).
    if (!t.rls && !t.orm && usesSupabase && /supabase|migrations/.test(t.file)) out.push(f("VT-RLS-001", t.file, t.line, `Table ${t.name} (${cats})`));
    if (!t.retentionJob && !hasCron) out.push(f("VT-RET-001", t.file, t.line, `Table ${t.name} (${cats})`));
  }

  // VT-LOG-001: logging calls with personal data
  const LOG = /\b(console\.(log|info|warn|error|debug)|logger\.(info|warn|error|debug|log)|log\.(info|warn|error|debug)|print|logging\.(info|warning|error|debug))\s*\(/;
  for (const x of code) {
    if (isTestFile(x.path)) continue;
    const formContext = /req(uest)?\.body|formData|\.json\(\)|email/i.test(x.text);
    x.lines.forEach((l, i) => {
      if (isComment(l)) return;
      const m = l.match(LOG);
      if (!m) return;
      const args = l.slice(l.indexOf(m[0]) + m[0].length).replace(/(["'`])(?:\\.|(?!\1).)*\1/g, "");
      const ids = args.match(/[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*/g) || [];
      for (const id of ids) {
        const parts = id.split(".");
        const last = parts[parts.length - 1];
        if (/^(id|length|count|status|message|code|name)$/.test(last) && parts.length > 1 && last !== "name") continue;
        // x.name where x is clearly not a person (a tool, file, package, error …) is not personal data.
        if (last === "name" && parts.length > 1 && /^(tool|file|pkg|package|project|repo|repository|vendor|rule|bucket|table|column|field|event|err|error|e|cmd|command|step|job|task|key|model|route|page|component|module|plugin|feature|env|branch|tag|app|service|product|plan|org|organisation|organization|team|workspace|channel|queue|metric|span|fn|func|handler|action|resource|schema|type|cls|klass)$/i.test(parts[parts.length - 2])) continue;
        if (id === "name" && !formContext) continue;
        const obj = parts.length === 1 && isPersonObject(id);
        const pii = obj ? null : classifyField(last);
        const body = /^(req|request)\.body$|^formData$|^body$/.test(id);
        if ((pii && pii.category !== "credentials") || obj || body) {
          out.push(f("VT-LOG-001", x.path, i + 1, `${m[1]}(${id}…)${pii ? ` – ${pii.category}` : obj ? " – whole person object" : " – raw request body"}`));
          break;
        }
      }
    });
  }

  // VT-CPR-001: Danish CPR numbers (DDMMYY-XXXX) and CPR fields in test data
  const CPR = /\b(0[1-9]|[12]\d|3[01])(0[1-9]|1[0-2])\d{2}-\d{4}\b/;
  for (const x of files) {
    if (/\.md$/.test(x.path)) continue;
    x.lines.forEach((l, i) => { if (CPR.test(l) && !/uuid|sha|hash|version|date|\d{4}-\d{2}-\d{2}/i.test(l)) out.push(f("VT-CPR-001", x.path, i + 1, "Pattern DDMMYY-XXXX (value hidden)")); });
  }

  // VT-SEC-001: secrets exposed to the browser or committed
  const PUBLIC_SECRET = /\b(NEXT_PUBLIC|VITE|EXPO_PUBLIC|REACT_APP|PUBLIC)_[A-Z0-9_]*(SECRET|SERVICE_ROLE|PRIVATE|PASSWORD|SK_)[A-Z0-9_]*/;
  for (const x of files) {
    const base = x.path.split("/").pop();
    x.lines.forEach((l, i) => {
      const m = l.match(PUBLIC_SECRET);
      if (m) out.push(f("VT-SEC-001", x.path, i + 1, `${m[0]} is exposed to the browser`));
      if (/sk_live_[0-9a-zA-Z]{12,}/.test(l)) out.push(f("VT-SEC-001", x.path, i + 1, "Live Stripe secret key in the code (value hidden)"));
      const jwt = l.match(/eyJ[A-Za-z0-9_-]{10,}\.([A-Za-z0-9_-]{20,})\.[A-Za-z0-9_-]{10,}/);
      if (jwt) { try { if (/service_role/.test(Buffer.from(jwt[1], "base64").toString())) out.push(f("VT-SEC-001", x.path, i + 1, "Supabase service_role key in the code (value hidden)")); } catch { /* not a JWT */ } }
    });
    if (/^\.env(\.(local|production|development))?$/.test(base)) {
      const secrets = x.lines.map((l) => l.match(/^\s*([A-Z0-9_]+)\s*=\s*\S{6,}/)).filter((m) => m && SECRET_KEY.test(m[1]) && !PUBLIC_KEY.test(m[1])).map((m) => m[1]);
      if (secrets.length) out.push(f("VT-SEC-001", x.path, 1, `${base} is committed with secret values: ${secrets.slice(0, 4).join(", ")} (values hidden)`));
    }
  }

  // VT-RLS-003 / VT-BUCKET-001
  for (const t of tables.filter((t) => t.personal && t.openRead)) out.push(f("VT-RLS-003", t.file, t.line, `Table ${t.name}: select policy using (true)`));
  for (const b of tables.publicBuckets || []) out.push(f("VT-BUCKET-001", b.file, b.line, `Bucket "${b.bucket}" is public`));

  // VT-RLS-002: Supabase tables used in code but no migrations to check
  if (vendors.some((v) => v.id === "supabase") && !tables.length) {
    const used = new Map();
    for (const x of code) x.lines.forEach((l, i) => { for (const m of l.matchAll(/\.from\(\s*["'`]([\w-]+)["'`]\s*\)/g)) if (!used.has(m[1]) && !/storage/.test(l)) used.set(m[1], `${x.path}:${i + 1}`); });
    if (used.size) { const [first] = used.values(); out.push(f("VT-RLS-002", first.split(":")[0], Number(first.split(":")[1]), `Tables used in code: ${[...used.keys()].slice(0, 8).join(", ")}`)); }
    tables.codeTables = [...used.keys()];
  }

  // VT-STORE-001: personal data in localStorage / sessionStorage
  for (const x of code) x.lines.forEach((l, i) => {
    if (isComment(l)) return;
    const m = l.match(/(local|session)Storage\.setItem\(\s*["'`]([\w.-]+)["'`]\s*,\s*(.*)$/);
    if (!m) return;
    const key = m[2].replace(/[-.]/g, "_"), val = m[3];
    const words = key.split("_").concat(key.replace(/([a-z])([A-Z])/g, "$1_$2").toLowerCase().split("_"));
    const pii = words.map((w) => classifyField(w)).find(Boolean) || classifyField(key);
    const person = words.some((w) => isPersonObject(w) || isPersonObject(w + "s")) || /JSON\.stringify\(\s*(user|patient|customer|profile|booking|member|applicant)/i.test(val);
    if ((pii && pii.category !== "credentials") || person) {
      const finding = f("VT-STORE-001", x.path, i + 1, `${m[1]}Storage key "${m[2]}"${pii ? ` – ${pii.category}` : " – person data"}`);
      if (pii && pii.special) { finding.severity = "risk"; }
      out.push(finding);
    }
  });

  // VT-URL-001: personal data interpolated into third-party URLs (one finding per host)
  const byHost = new Map();
  for (const x of code) x.lines.forEach((l, i) => {
    if (isComment(l)) return;
    for (const m of l.matchAll(/`https?:\/\/([\w.-]+)[^`]*\$\{\s*([\w.]+)\s*\}/g)) {
      const pii = classifyField(m[2].split(".").pop());
      if (!pii || !["email", "name", "phone", "national_id", "address"].includes(pii.category)) continue;
      if (!byHost.has(m[1])) byHost.set(m[1], { file: x.path, line: i + 1, fields: new Set(), n: 0 });
      const h = byHost.get(m[1]); h.fields.add(pii.category); h.n++;
    }
  });
  for (const [host, h] of byHost) out.push(f("VT-URL-001", h.file, h.line, `${[...h.fields].join(", ")} sent to ${host}${h.n > 1 ? ` (${h.n} places)` : ""}`));

  // VT-AI-001: AI providers
  for (const v of vendors.filter((v) => v.category === "ai")) out.push(f("VT-AI-001", v.evidence[0].file, v.evidence[0].line, `${v.name} – ${v.country}`));

  // VT-FONT-001: third-party requests in pages
  for (const v of vendors.filter((v) => v.category === "fonts" || v.category === "tracking")) {
    const e = v.evidence.find((x) => !x.file.endsWith("package.json")) || v.evidence[0];
    out.push(f("VT-FONT-001", e.file, e.line, v.name));
  }

  // VT-VEN-001 / VT-VEN-002
  for (const v of vendors.filter((v) => !["fonts", "tracking"].includes(v.category))) {
    if (v.transfer === "check") out.push(f("VT-VEN-001", v.evidence[0].file, v.evidence[0].line, `${v.name} – ${v.country}`));
    if (existingVendorIds && !existingVendorIds.has(v.id)) out.push(f("VT-VEN-002", v.evidence[0].file, v.evidence[0].line, v.name));
  }

  // VT-DSR-001: account deletion
  const personal = tables.some((t) => t.personal) || vendors.some((v) => v.category === "auth" || v.id === "supabase");
  const DELETE = /deleteUser|delete_user|deleteAccount|delete_account|delete-account|removeAccount|auth\.admin\.deleteUser|slet[\w-]*konto|sletKonto|deleteMe/i;
  if (personal && !code.some((x) => DELETE.test(x.text))) out.push(f("VT-DSR-001", "", 0, "No function found that deletes a user and their data"));

  // De-duplicate identical rule+file+line
  const seen = new Set();
  return out.filter((x) => { const k = `${x.rule}|${x.file}|${x.line}|${x.detail}`; if (seen.has(k)) return false; seen.add(k); return true; });
}

export { isClientFile };
