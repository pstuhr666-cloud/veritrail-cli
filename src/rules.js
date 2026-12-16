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
  "VT-SEC-002": { severity: "warn", title: "Hard-coded password or credential", why: "A password or test key written in the code ends up in every copy of the repository and is easy to reuse against the real system.", fix: "Read it from an environment variable or a secrets manager, change the password, and keep only clearly fake values in examples." },
  "VT-STORE-002": { severity: "warn", title: "Tokens or credentials saved to disk", why: "Session tokens, refresh tokens and credentials in a file give full access to the accounts behind them – for anyone who can read the disk, the backup or the NAS.", fix: "Keep the folder private and encrypted, limit who can read it, and delete tokens when they are no longer needed. Document where they are stored." },
  "VT-PII-001": { severity: "warn", title: "Real-looking personal data in test or seed data", why: "Email addresses and phone numbers in seed files and fixtures are often copied from real people – and are then shared with everyone who can read the repository.", fix: "Replace them with clearly fake data (e.g. name@example.com) or generate them with a library such as Faker." },
  "VT-CHILD-001": { severity: "warn", title: "Data about children", why: "Children's data has stronger protection under GDPR (Art. 8, recital 38). Sending it to more systems – especially AI providers outside the EU – usually needs a risk assessment (DPIA) and a clear legal basis.", fix: "Map every place the data goes in privacy.yaml, keep it to what is needed, prefer EU or local processing, and do a DPIA before sharing it with others." },
  "VT-DEV-001": { severity: "info", title: "Personal data shown or played on a shared device", why: "Data read aloud on a smart speaker or shown on a TV can be heard or seen by anyone in the room, and the device belongs to a third party.", fix: "Limit what is played, avoid names and sensitive details, and let the user choose the device and time." },
  "VT-DSR-001": { severity: "info", title: "No account deletion path found", why: "Users have the right to erasure. Without a deletion function the request has to be handled by hand in the database.", fix: "Add a 'delete my account' action that removes the user's data (and auth user) across tables." },
};

const isComment = (l) => /^\s*(\/\/|\*|\/\*|#|<!--|--)/.test(l);
const SECRET_KEY = /(SECRET|PRIVATE|SERVICE_ROLE|PASSWORD|PASSWD|TOKEN|API_KEY|_KEY)\b/;
const PUBLIC_KEY = /^(NEXT_PUBLIC_|VITE_|EXPO_PUBLIC_|REACT_APP_|PUBLIC_)|PUBLISHABLE|ANON_KEY|_URL$|PROJECT_ID/;
const f = (rule, file, line, detail) => ({ rule, severity: RULES[rule].severity, title: RULES[rule].title, file, line, detail });
const CODE = /\.(m?[jt]sx?|cjs|vue|svelte|astro|py|rb|php|go)$/;

/** The clearest evidence for a vendor: code or a package before an env example (which may only be a comment). */
const best = (v) => v.evidence.find((e) => !/(^|\/)\.env/.test(e.file)) || v.evidence[0];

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
  // Tests, fixtures and mocks name secrets on purpose (e.g. to test a scanner); there they are not an exposure.
  const testish = (p) => isTestFile(p) || /(^|\/)(__fixtures__|__mocks__|testdata|e2e|mocks?)\//i.test(p);
  for (const x of files) {
    const base = x.path.split("/").pop();
    const inTest = testish(x.path);
    x.lines.forEach((l, i) => {
      const m = !inTest && l.match(PUBLIC_SECRET);
      if (m) out.push(f("VT-SEC-001", x.path, i + 1, `${m[0]} is exposed to the browser`));
      if (/sk_live_[0-9a-zA-Z]{12,}/.test(l)) out.push(f(inTest ? "VT-SEC-002" : "VT-SEC-001", x.path, i + 1, "Live Stripe secret key in the code (value hidden)"));
      const jwt = l.match(/eyJ[A-Za-z0-9_-]{10,}\.([A-Za-z0-9_-]{20,})\.[A-Za-z0-9_-]{10,}/);
      if (jwt) { try { const payload = Buffer.from(jwt[1], "base64").toString(); if (/service_role/.test(payload) && !/supabase-demo/.test(payload)) out.push(f(inTest ? "VT-SEC-002" : "VT-SEC-001", x.path, i + 1, "Supabase service_role key in the code (value hidden)")); } catch { /* not a JWT */ } }
    });
    if (/^\.env(\.(local|production|development))?$/.test(base)) {
      const secrets = x.lines.map((l) => l.match(/^\s*([A-Z0-9_]+)\s*=\s*\S{6,}/)).filter((m) => m && SECRET_KEY.test(m[1]) && !PUBLIC_KEY.test(m[1])).map((m) => m[1]);
      if (secrets.length) out.push(f("VT-SEC-001", x.path, 1, `${base} is committed with secret values: ${secrets.slice(0, 4).join(", ")} (values hidden)`));
    }
  }

  // VT-SEC-001 (more key types) and VT-SEC-002 (hard-coded passwords, test keys, local database passwords)
  const PLACEHOLDER = /\[[A-Z_-]+\]|x{4,}|\.\.\.|<[^>]*>|your[_-]?|example|placeholder|changeme|dummy|fake|sample|redacted|\*{3,}|0{8,}|1234567/i;
  const KEYS = [
    [/\bsk-ant-[A-Za-z0-9_-]{20,}/, "Anthropic API key"],
    [/\bsk-(?:proj-|svcacct-|admin-)?[A-Za-z0-9_-]{32,}/, "OpenAI API key"],
    [/\bAKIA[0-9A-Z]{16}\b/, "AWS access key"],
    [/\b(?:ghp|gho|ghs|ghu)_[A-Za-z0-9]{36}\b|\bgithub_pat_[A-Za-z0-9_]{60,}/, "GitHub token"],
    [/\bxox[abposr]-[A-Za-z0-9-]{10,}/, "Slack token"],
    [/\bSG\.[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]{43}\b/, "SendGrid API key"],
    [/\bre_[A-Za-z0-9]{8,}_[A-Za-z0-9]{16,}/, "Resend API key"],
    [/\bsb_secret_[A-Za-z0-9_-]{16,}/, "Supabase secret key"],
    [/\brk_live_[0-9a-zA-Z]{12,}/, "Live Stripe restricted key"],
    [/-{5}BEGIN (?:RSA |EC |OPENSSH |DSA |ENCRYPTED )?PRIVATE KEY-{5}/, "Private key"],
  ];
  const DB_URL = /\b(?:postgres(?:ql)?|mysql|mariadb|mongodb(?:\+srv)?|redis|rediss|amqp|mssql):\/\/[^\s:@/'"`]+:([^\s@/'"`$]{4,})@([^\s/:'"`]+)/;
  const WEAK = /^(pass(word)?|passwd|secret|postgres|root|admin|changeme|test|user|mysql|redis|p@ss)\d*$/i;
  const EXAMPLE_FILE = /(^|\/)(examples?|docs?|samples?)\/|\.example\b|\.sample\b|(^|\/)(locales?|lang(uages?)?|i18n|translations?|messages)\/|translations?\.\w+$|i18n\.\w+$/i;
  const PASSWORD = /["']?\b(?:pass(?:word)?|passwd|pwd|db_?pass(?:word)?|admin_?pass(?:word)?)["']?\s*[:=]\s*["'`]([^"'`\s]{6,})["'`]/i;
  for (const x of files) {
    if (/\.(md|mdx|txt|csv)$/i.test(x.path)) continue;
    const test = testish(x.path), example = EXAMPLE_FILE.test(x.path);
    let sec2 = 0;
    const weak = (rule, line, detail) => { if (rule === "VT-SEC-002") { if (sec2++) return; } out.push(f(rule, x.path, line, detail)); };
    x.lines.forEach((l, i) => {
      for (const [re, label] of KEYS) {
        const m = l.match(re);
        // A key in a test file is usually made up; still worth a look, but not critical.
        if (m && !PLACEHOLDER.test(m[0])) { (test ? weak : (r, ln, d) => out.push(f(r, x.path, ln, d)))(test ? "VT-SEC-002" : "VT-SEC-001", i + 1, `${label} in the code (value hidden)`); break; }
      }
      if (test || example || isComment(l)) return; // tests, examples and comments use made-up passwords and local databases on purpose
      if (/\bsk_test_[0-9a-zA-Z]{12,}/.test(l)) weak("VT-SEC-002", i + 1, "Stripe test key in the code (value hidden)");
      const db = l.match(DB_URL);
      if (db && !PLACEHOLDER.test(db[0]) && !WEAK.test(db[1]) && !/^\$\{?/.test(db[1])) {
        // A host without a dot is a container or service name (docker compose, CI): a local database.
        const local = !db[2].includes(".") || /^(localhost|127\.0\.0\.1|0\.0\.0\.0|host\.docker\.internal)$/i.test(db[2]) || /(^|\/)(\.gitlab-ci\.yml|\.github\/workflows\/|docker-compose)/.test(x.path);
        weak(local ? "VT-SEC-002" : "VT-SEC-001", i + 1, `Database address with a password${local ? " (local)" : ""} (value hidden)`);
      }
      if (!isComment(l)) {
        const p = l.match(PASSWORD);
        if (p && !PLACEHOLDER.test(p[1]) && !WEAK.test(p[1]) && !/^(process\.env|import\.meta|env\.|os\.environ|\$\{?|true|false|null|none|undefined|string|current-password|new-password)/i.test(p[1]) && /[0-9!#$%&*+?@^~]/.test(p[1]))
          weak("VT-SEC-002", i + 1, "Password written in the code (value hidden)");
      }
    });
  }

  // VT-STORE-002: tokens or credentials written to files
  const CRED_FILE = /["'`]([\w.-]*(?:credential|token|session|cookie|secret)s?[\w.-]*\.(?:json|txt|db|sqlite|dat|yaml|yml))["'`]/i;
  for (const x of code) {
    if (!/\b(writeFile|writeFileSync|createWriteStream|fs\.promises\.writeFile|open\([^)]*["'`]w)/.test(x.text)) continue;
    const i = x.lines.findIndex((l) => CRED_FILE.test(l) && !isComment(l));
    if (i > -1) out.push(f("VT-STORE-002", x.path, i + 1, `${x.lines[i].match(CRED_FILE)[1]} is written to disk`));
  }

  // VT-PII-001: real-looking emails and phone numbers in test, seed and data files
  const FAKE_DOMAIN = /@([\w-]+\.)*(example(\.\w+)?|test|invalid|localhost|local|internal|email\.com|domain\.com|company\.com|acme\.\w+|foo\.\w+|bar\.\w+|mailinator\.com|users\.noreply\.github\.com|privaterelay\.appleid\.com|[a-z]\.[a-z]{2,3})$/i;
  // Seed data, fixtures and data files – not unit tests, which use made-up addresses on purpose.
  const DATA_FILE = /(^|\/)(seeds?|fixtures?|mocks?|data|sample[-_]?data)\/|seed|fixture|mock[-_]?data|\.(sql|csv)$/i;
  for (const x of files) {
    if (!DATA_FILE.test(x.path) || /\.(test|spec)\./.test(x.path) || /(^|\/)__tests__\//.test(x.path)) continue;
    if (/(^|\/)(migrations?)\//.test(x.path) && !/insert\s+into/i.test(x.text)) continue;
    const emails = new Set(), phones = new Set();
    let first = 0;
    x.lines.forEach((l, i) => {
      if (isComment(l)) return;
      for (const m of l.matchAll(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g)) {
        if (/[:/]$/.test(l.slice(Math.max(0, m.index - 1), m.index)) || /:\/\/[^\s]*$/.test(l.slice(Math.max(0, m.index - 200), m.index))) continue; // part of a URL (user:password@host)
        if (!FAKE_DOMAIN.test(m[0]) && !/^(no-?reply|test|user|admin|demo|info|support|hello)\d*@/i.test(m[0])) { emails.add(m[0].toLowerCase()); first ||= i + 1; }
      }
      for (const m of l.matchAll(/\+45\s?\d{2}\s?\d{2}\s?\d{2}\s?\d{2}\b/g)) if (!/(\d)\1{5,}|12\s?34\s?56\s?78/.test(m[0])) { phones.add(m[0].replace(/\s/g, "")); first ||= i + 1; }
    });
    if (emails.size >= 3 || phones.size >= 2) out.push(f("VT-PII-001", x.path, first, [emails.size && `${emails.size} email addresses`, phones.size && `${phones.size} phone numbers`].filter(Boolean).join(" and ") + " (values hidden)"));
  }

  // VT-CHILD-001: sources known to hold data about children, and where that data goes
  const kids = vendors.filter((v) => v.subjects === "children");
  if (kids.length) {
    const ai = vendors.filter((v) => v.category === "ai");
    const others = vendors.filter((v) => v.subjects !== "children" && !["fonts", "tracking"].includes(v.category));
    const finding = f("VT-CHILD-001", kids[0].evidence[0].file, kids[0].evidence[0].line,
      `${kids.map((v) => v.name).join(", ")}${others.length ? ` → ${others.map((v) => v.name).join(", ")}` : ""}`);
    if (ai.some((v) => v.transfer !== "eu")) finding.severity = "risk";
    out.push(finding);
  }

  // VT-DEV-001: devices on the local network
  for (const v of vendors.filter((v) => v.category === "device")) out.push(f("VT-DEV-001", v.evidence[0].file, v.evidence[0].line, v.name));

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
  for (const v of vendors.filter((v) => v.category === "ai")) out.push(f("VT-AI-001", best(v).file, best(v).line, `${v.name} – ${v.country}`));

  // VT-FONT-001: third-party requests in pages
  for (const v of vendors.filter((v) => v.category === "fonts" || v.category === "tracking")) {
    const e = v.evidence.find((x) => !x.file.endsWith("package.json")) || v.evidence[0];
    out.push(f("VT-FONT-001", e.file, e.line, v.name));
  }

  // VT-VEN-001 / VT-VEN-002
  for (const v of vendors.filter((v) => !["fonts", "tracking"].includes(v.category))) {
    if (v.transfer === "check") out.push(f("VT-VEN-001", best(v).file, best(v).line, `${v.name} – ${v.country}`));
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
