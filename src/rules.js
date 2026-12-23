import { classifyField, isPersonObject } from "./pii.js";
import { isClientFile, isDevConfig, isTestFile } from "./files.js";

// The rule set. Each finding: { rule, severity, title, file, line, detail }.

export const RULES = {
  "VT-REG-001": { severity: "warn", title: "Non-EU cloud region", why: "Personal data stored or processed in a region outside the EU/EEA is a third-country transfer that needs a legal basis and must be documented.", fix: "Choose an EU region (e.g. eu-central-1 / Frankfurt, fra1, eu-west-1) or document the transfer basis in privacy.yaml." },
  "VT-SHEET-001": { severity: "risk", title: "Personal data in a spreadsheet or no-code store", why: "Spreadsheets and no-code tables usually lack access control, retention and a data processing agreement for the purpose.", fix: "Store the data in your database with access rules and a retention period, and keep spreadsheets for aggregated numbers only." },
  "VT-RLS-001": { severity: "risk", title: "Table with personal data and no Row Level Security", why: "With Supabase and similar backends the browser talks to the database directly. Without RLS anyone with the public key can read every row.", fix: "alter table <name> enable row level security; and add policies that tie rows to the signed-in user or organisation." },
  "VT-RLS-002": { severity: "warn", title: "Row Level Security cannot be verified", why: "The app reads and writes Supabase tables from the code, but the repository has no migrations, so nobody can see whether RLS is on.", fix: "Export the schema to supabase/migrations (supabase db pull) and enable RLS with policies on every table." },
  "VT-RLS-003": { severity: "risk", title: "Policy lets everyone read personal data", why: "A policy with using (true) makes every row readable for anyone with the public key – RLS is on, but it protects nothing.", fix: "Replace using (true) with a condition such as using (auth.uid() = user_id) or membership of the organisation." },
  "VT-BUCKET-001": { severity: "warn", title: "Public storage bucket", why: "Files in a public bucket can be downloaded by anyone who has or guesses the URL.", fix: "Keep public buckets for public assets only (logos, images). Use a private bucket with signed URLs for documents and uploads." },
  "VT-STORE-001": { severity: "warn", title: "Personal data stored in the browser", why: "localStorage and sessionStorage are readable by any script on the page and stay on shared computers. Health or ID data there is a serious exposure.", fix: "Keep personal data on the server and store only an identifier or session token in the browser." },
  "VT-URL-001": { severity: "warn", title: "Personal data sent in a URL to a third party", why: "Names or emails in a URL are sent to another company and end up in their logs and in browser history.", fix: "Use a random id or a hash instead of the person's data, or generate the image/resource yourself." },
  "VT-LOG-001": { severity: "risk", title: "Personal data written to logs", why: "Logs end up at your hosting or monitoring provider, often outside the EU and readable by the whole team, for weeks.", fix: "Log identifiers instead of people, e.g. { id: user.id } instead of the user object, and keep log retention short." },
  "VT-CPR-001": { severity: "risk", title: "National ID number in code or test data", why: "National ID numbers (CPR, personnummer, BSN, PESEL, Steuer-ID, NIR, DNI/NIE, codice fiscale, NIF, NI number, PPSN, SSN) are specially protected and must not appear in code, fixtures or logs.", fix: "Remove real numbers; use clearly fake ones in tests and never log the field." },
  "VT-SEC-001": { severity: "risk", title: "Secret exposed to the browser or committed", why: "Keys in client code or committed env files give anyone full access – including to all personal data.", fix: "Keep secret keys server-side (no NEXT_PUBLIC_/VITE_ prefix), rotate the exposed key and add env files to .gitignore." },
  "VT-AI-001": { severity: "warn", title: "Data sent to an AI model provider", why: "Whatever goes into a prompt – names, messages, documents – is sent to the provider. That makes the provider a recipient of personal data: it belongs in your records with a DPA, and when it is outside the EU it needs a transfer basis such as the EU-US Data Privacy Framework.", fix: "Record the provider in privacy.yaml with its DPA and transfer basis, prefer an EU region or a zero-retention option, and leave names and other identifiers out of prompts where you can." },
  "VT-AI-002": { severity: "warn", title: "Personal data turned into embeddings", why: "Embeddings of names, messages or documents about people are personal data too: they sit in a vector store (often a separate vendor), can leak the text they came from, and must be deleted when the person is.", fix: "Store the person's id with each vector, delete their vectors when the account or record is deleted, keep a retention period, and record the vector store in privacy.yaml." },
  "VT-VEN-001": { severity: "warn", title: "Non-EU vendor without a verified transfer basis", why: "Sending personal data to a company outside the EU needs a valid transfer mechanism such as the EU-US Data Privacy Framework or standard contractual clauses.", fix: "Check the vendor on the official DPF list (dataprivacyframework.gov) or sign SCCs, and record the basis in privacy.yaml." },
  "VT-VEN-002": { severity: "warn", title: "Vendor not yet in privacy.yaml", why: "Every recipient of personal data belongs in the record of processing activities.", fix: "Run veritrail scan to update privacy.yaml, then review the vendor entry." },
  "VT-RET-001": { severity: "warn", title: "Personal data with no retention rule", why: "GDPR requires personal data to be deleted when it is no longer needed. Without a deletion job, data is kept forever.", fix: "Schedule deletion, e.g. with pg_cron: select cron.schedule('cleanup', '0 3 * * *', $$delete from <table> where created_at < now() - interval '24 months'$$);" },
  "VT-FONT-001": { severity: "warn", title: "Third-party request before consent", why: "Loading fonts, tags or pixels from another company's servers sends the visitor's IP address to them without consent (cf. Regional Court of Munich, 2022).", fix: "Self-host fonts (e.g. next/font) and load analytics or pixels only after consent." },
  "VT-SEC-002": { severity: "warn", title: "Hard-coded password or credential", why: "A password or test key written in the code ends up in every copy of the repository and is easy to reuse against the real system.", fix: "Read it from an environment variable or a secrets manager, change the password, and keep only clearly fake values in examples." },
  "VT-STORE-002": { severity: "warn", title: "Tokens or credentials saved to disk", why: "Session tokens, refresh tokens and credentials in a file give full access to the accounts behind them – for anyone who can read the disk, the backup or the NAS.", fix: "Keep the folder private and encrypted, limit who can read it, and delete tokens when they are no longer needed. Document where they are stored." },
  "VT-PII-001": { severity: "warn", title: "Real-looking personal data in test or seed data", why: "Email addresses and phone numbers in seed files and fixtures are often copied from real people – and are then shared with everyone who can read the repository.", fix: "Replace them with clearly fake data (e.g. name@example.com) or generate them with a library such as Faker." },
  "VT-CHILD-001": { severity: "warn", title: "Data about children", why: "Children's data has stronger protection under GDPR (Art. 8, recital 38). Sending it to more systems – especially AI providers outside the EU – usually needs a risk assessment (DPIA) and a clear legal basis.", fix: "Map every place the data goes in privacy.yaml, keep it to what is needed, prefer EU or local processing, and do a DPIA before sharing it with others." },
  "VT-ERR-001": { severity: "warn", title: "Error tracking sends personal data", why: "With 'send default PII' turned on, the error tracker receives IP addresses, cookies, request bodies and user details with every error – usually stored in the US for months.", fix: "Turn sendDefaultPii off, scrub data in beforeSend, and choose the vendor's EU region." },
  "VT-REPLAY-001": { severity: "warn", title: "Session recording of users", why: "Session replay records what users see and type – names, addresses, messages – and sends it to the vendor. It needs consent and masking of personal data.", fix: "Load it only after consent, keep masking of text and inputs on, and exclude pages with personal data." },
  "VT-SPECIAL-001": { severity: "warn", title: "Special category data (Art. 9)", why: "Health, religion, ethnicity, sexual orientation, political opinions, union membership, biometric and genetic data are forbidden to process unless one of the exceptions in Article 9 applies, and usually require a DPIA.", fix: "Collect only what the purpose needs, document the Article 9 exception, restrict access to the table and record it in privacy.yaml." },
  "VT-IP-001": { severity: "info", title: "IP addresses stored", why: "An IP address is personal data. Stored in full and kept forever, it can track a person across visits.", fix: "Store it only if needed, shorten it (e.g. drop the last octet) and delete it after a short period." },
  "VT-LOC-001": { severity: "warn", title: "Precise location collected", why: "A precise location shows where a person lives, works and goes. Collected without a clear purpose and deletion, it is one of the most revealing kinds of personal data.", fix: "Ask only when the feature needs it, round or drop coordinates you do not need, and record purpose and retention in privacy.yaml." },
  "VT-HTTP-001": { severity: "warn", title: "Data sent over unencrypted http://", why: "Over http:// everything – personal data, tokens, passwords – travels in clear text and can be read or changed on the way.", fix: "Use https:// for every endpoint outside your own machine." },
  "VT-PWD-001": { severity: "risk", title: "Passwords stored without hashing", why: "Passwords kept in clear text (or reversible form) are exposed in full by any leak – and people reuse them elsewhere.", fix: "Hash passwords with bcrypt, scrypt or argon2 before storing them, or use a managed sign-in service." },
  "VT-DSR-002": { severity: "info", title: "No way for users to get their data", why: "Users have the right of access (Art. 15) and to data portability (Art. 20). Without an export, every request is handled by hand.", fix: "Add a 'download my data' function that returns the user's data in a machine-readable format such as JSON." },
  "VT-MAIL-001": { severity: "info", title: "Marketing emails", why: "Newsletters and marketing emails are a different purpose from order confirmations and need their own, documented consent and an easy unsubscribe.", fix: "Collect explicit consent (not pre-ticked), keep proof of it, honour unsubscribes and record the email vendor in privacy.yaml." },
  "VT-DEV-001": { severity: "info", title: "Personal data shown or played on a shared device", why: "Data read aloud on a smart speaker or shown on a TV can be heard or seen by anyone in the room, and the device belongs to a third party.", fix: "Limit what is played, avoid names and sensitive details, and let the user choose the device and time." },
  "VT-DSR-003": { severity: "warn", title: "Account deletion does not reach every vendor", why: "When a user deletes their account, their data must also go from the services that keep a copy – the payment customer, the mailing list contact, the analytics person. Otherwise the erasure (Art. 17) is incomplete.", fix: "In the delete-account function, also delete the user at each listed vendor (for example stripe.customers.del, resend.contacts.remove), or document why the vendor must keep the data (e.g. invoices for bookkeeping)." },
  "VT-AIACT-001": { severity: "info", title: "Generative AI shown to users (AI Act)", why: "Under Art. 50 of the EU AI Act, people must be told when they interact with an AI system such as a chatbot, and AI-generated audio, images or video must be marked as such. The obligations apply from August 2026.", fix: "Show a clear notice where users talk to AI (\"You are chatting with an AI assistant\"), label AI-generated images, audio and video, and record the AI provider in privacy.yaml." },
  "VT-DSR-001": { severity: "info", title: "No account deletion path found", why: "Users have the right to erasure. Without a deletion function the request has to be handled by hand in the database.", fix: "Add a 'delete my account' action that removes the user's data (and auth user) across tables." },
};

/** Takes out what a masking function was given: mask(user.email), redact(user). unmask(…) and the like stay. */
const MASKED = /(?<![\w$])(?!un|de)[\w$]*(?:mask|redact|anonymi[sz]e|scrub|obfuscate)[\w$]*\s*\(/gi;
function withoutMasked(text) {
  let out = "", at = 0;
  for (const m of text.matchAll(MASKED)) {
    if (m.index < at) continue; // inside one already taken out
    let i = m.index + m[0].length;
    for (let depth = 1; i < text.length && depth > 0; i++) depth += text[i] === "(" ? 1 : text[i] === ")" ? -1 : 0;
    out += text.slice(at, m.index);
    at = i;
  }
  return out + text.slice(at);
}
const isComment = (l) => {
  let i = 0, c = l.charCodeAt(0);
  while (c === 32 || c === 9) c = l.charCodeAt(++i);
  // Nearly every line starts with a letter or bracket: the first character settles it. The rest is for the pattern.
  if (c > 32 && c < 127 && c !== 47 && c !== 42 && c !== 35 && c !== 60 && c !== 45) return false;
  return /^\s*(\/\/|\*|\/\*|#|<!--|--)/.test(l);
};
const SECRET_KEY = /(SECRET|PRIVATE|SERVICE_ROLE|PASSWORD|PASSWD|TOKEN|API_KEY|_KEY)\b/;
const ENV_PLACEHOLDER = /^(your|my)[_-]?|^<.*>$|^\[.*\]$|x{4,}|\.\.\.|example|placeholder|changeme|change[_-]?me|dummy|fake|sample|redacted|todo|replace|insert|^\*+$|^(secret|password|token|key|test)$/i;
const PUBLIC_KEY = /^(NEXT_PUBLIC_|VITE_|EXPO_PUBLIC_|REACT_APP_|PUBLIC_)|PUBLISHABLE|ANON_KEY|_URL$|PROJECT_ID/;
// Printing to the screen is not logging when the program is a command-line tool: the person who ran the command
// asked to see that data. Real loggers (log., slog., logger., logging.) and stderr still count everywhere.
const STDOUT = /^(print|println|fmt\.(print|printf|println)|System\.out\.|Console\.Write|puts|p|pp|var_dump|print_r|console\.(log|info))/i;
const CLI_PATH = /(^|\/)(cmd|cli|commands?|bin|scripts?|tools?)\//i;
const CLI_LIB = /spf13\/cobra|urfave\/cli|alecthomas\/kong|^\s*import\s+(click|typer|argparse)|from\s+(click|typer|argparse)\s+import|["'](commander|yargs|cac|meow|clipanion|@oclif\/core)["']|picocli|System\.CommandLine|\bthor\b|OptionParser/m;
/** The first line that says this and is not a comment, or -1. The whole file is asked first: nearly always it says no.
 *  Only for patterns without ^, $ and negative lookaround, which can read a line and a whole file differently. */
const firstLine = (x, re) => (re.test(x.text) ? x.lines.findIndex((l) => !isComment(l) && re.test(l)) : -1);
export const isCliOutput = (path, text, call) => STDOUT.test(call) && (CLI_PATH.test(path) || CLI_LIB.test(text));
const f = (rule, file, line, detail) => ({ rule, severity: RULES[rule].severity, title: RULES[rule].title, file, line, detail });
const CODE = /\.(m?[jt]sx?|cjs|vue|svelte|astro|py|rb|php|go|java|kt|scala|cs)$/;
/** "firstName" → "first_name", "EmailAddress" → "email_address", so field names read the same in every language. */
const snakeCase = (s) => s.replace(/([a-z0-9])([A-Z])/g, "$1_$2").toLowerCase();

/** The clearest evidence for a vendor: code or a package before an env example (which may only be a comment). */
const best = (v) => v.evidence.find((e) => !/(^|\/)\.env/.test(e.file)) || v.evidence[0];
/** Where the vendor is used in code (an import or a call), else where it is declared. */
const inCode = (v) => v.evidence.find((e) => CODE.test(e.file) && !/(^|\/)\.env/.test(e.file)) || best(v);
const where = (v) => (/^[A-Z]{2}$|^EU|^US/.test(v.country) ? `${v.name} (${v.country})` : v.name);
/**
 * The code without its comments and string text, so words in prompts, docs and messages do not count as data.
 * Values interpolated into template strings (`${user.email}`, f"{user.email}") are kept.
 */
export function codeOnly(src) {
  let out = "", i = 0, last = "";
  const put = (s) => { if (s) { out += s; last = s[s.length - 1]; } };
  const special = /["'`#/]/g; // everything else is copied as it is, in one piece
  const n = src.length;
  const keepInterp = (body, open) => { const re = open === "`" ? /\$\{([^}]*)\}/g : /\{([^{}]*)\}/g; return " " + [...body.matchAll(re)].map((m) => m[1]).join(" ") + " "; };
  while (i < n) {
    special.lastIndex = i; const at = special.exec(src)?.index ?? n;
    if (at > i) { put(src.slice(i, at)); i = at; continue; }
    const c = src[i], two = src.slice(i, i + 2), three = src.slice(i, i + 3);
    if (two === "//" && (i === 0 || /[\s;{}(),=]/.test(src[i - 1]))) { while (i < n && src[i] !== "\n") i++; continue; }
    if (two === "/*") { const e = src.indexOf("*/", i + 2); i = e < 0 ? n : e + 2; put(" "); continue; }
    if (c === "#" && src[i + 1] !== "{" && (i === 0 || src[i - 1] === "\n" || /\s/.test(src[i - 1])) && !/^#(include|define|if|region|!\/)/.test(src.slice(i, i + 9))) { while (i < n && src[i] !== "\n") i++; continue; }
    if (three === '"""' || three === "'''") {
      const e = src.indexOf(three, i + 3); const body = src.slice(i + 3, e < 0 ? n : e);
      put(/[fF]/.test(last) ? keepInterp(body, "{") : " "); i = e < 0 ? n : e + 3; continue;
    }
    if (c === "`" || c === '"' || c === "'") {
      let j = i + 1;
      while (j < n && src[j] !== c) { if (src[j] === "\\") j++; else if (c !== "`" && src[j] === "\n") break; j++; }
      const body = src.slice(i + 1, j);
      // Interpolated values count as code: `${x}` (JS), f"{x}" (Python), $"{x}" (C#), "#{x}" (Ruby), "$x"/"${x}" (PHP, Kotlin).
      put(c === "`" ? keepInterp(body, "`") : /[fF$]/.test(last) ? keepInterp(body, "{")
        : c === '"' ? " " + [...body.matchAll(/#\{([^}]*)\}|\$\{([^}]*)\}|\$(\w+(?:->\w+|\.\w+)*)/g)].map((m) => m[1] ?? m[2] ?? m[3]).join(" ") + " " : " ");
      i = j + 1; continue;
    }
    put(c); i++;
  }
  return out;
}
/**
 * Does this code handle data about people? Looks at identifiers only – string and comment text is dropped (a prompt that
 * says "user-friendly" is not user data), but values interpolated into templates (${user.email}) count.
 */
const STRONG_PII = new Set(["email", "phone", "national_id", "health", "address", "birth_date", "financial"]);
export const handlesPeople = (text) => Boolean(personHint(text));
export function personHint(text) {
  if (!hints) return hint(text);
  if (!hints.has(text)) hints.set(text, hint(text));
  return hints.get(text);
}
/** Several rules ask the same about the same file. Kept only while one scan runs, so no code stays in memory after it. */
let hints = null;
function hint(text) {
  const t = codeOnly(String(text));
  if (/\b(req|request)\.(body|json\(\)|formData\(\))|\bformData\b|\bawait\s+(req|request)\.json\(/.test(t)) return "request data";
  for (const m of t.matchAll(/[A-Za-z_$][\w$]*/g)) {
    const id = m[0], sn = snakeCase(id);
    // Used as code, not a word in leftover prose: user.email, user?.id, users[0], (user), user = …, { user }.
    const asCode = /^\s*(\??\.[A-Za-z_$]|\[|\)|,|:(?!:)|=(?!=)|;|\}|$)/m.test(t.slice(m.index + id.length, m.index + id.length + 3));
    // "client" is far more often an API client, "candidates" and "leads" more often values than people.
    if (asCode && isPersonObject(sn) && !/^(clients?|candidates?|leads?)$/.test(sn)) return id;
    const pii = classifyField(sn);
    // Address words only as whole parts ("zip_code", not "zipf_frequency").
    if (pii?.category === "address" && !sn.split("_").some((w) => /^(address|adresse|street|postcode|zip|zipcode|postal|anschrift)$/.test(w))) continue;
    if (pii && (STRONG_PII.has(pii.category) || (pii.category === "name" && sn !== "name"))) return id;
  }
  return null;
}
const CHILD_WORDS = /\b(child(ren)?|kids?|pupils?|students?|minors?|b[øo]rn|barn|elev(er)?|kinder|schüler|enfants?|élèves?)\b/i;

/**
 * Personal fields written into a prompt: values interpolated or concatenated into prompt text (messages, content,
 * prompt, input, contents) in the files that call an AI provider. Returns readable categories (email, name …).
 */
const PROMPT_LINE = /\b(content|prompt|messages|contents|input|system|instructions|user_?message|query)\b\s*[:=]|\bf["']|\$\{|\+\s*[A-Za-z_]|\{[a-z_]+\}|\.format\s*\(|PromptTemplate|\.invoke\s*\(\s*\{/;
function promptFields(aiFiles) {
  const found = new Set();
  for (const x of aiFiles) {
    if (isTestFile(x.path)) continue;
    x.lines.forEach((l, i) => {
      if (isComment(l) || !PROMPT_LINE.test(l)) return;
      const near = x.lines.slice(Math.max(0, i - 6), i + 7).join(" ");
      if (!/prompt|messages|content|completion|generate|chat|invoke|llm|model/i.test(near)) return;
      const ids = [...l.matchAll(/\$\{\s*([A-Za-z_][\w.]*)\s*\}|\{\s*([A-Za-z_][\w.]*)\s*\}|#\{\s*([A-Za-z_][\w.]*)\s*\}|\+\s*([A-Za-z_][\w.]*)/g)].map((m) => m[1] ?? m[2] ?? m[3] ?? m[4]);
      // .format(first_name=…), .invoke({"first_name": …}): the template's variables
      if (/\.format\s*\(|\.invoke\s*\(|PromptTemplate|input_variables/.test(l)) for (const m of l.matchAll(/\b([a-z_]\w*)\s*=(?!=)|["']([a-z_]\w*)["']\s*:/g)) ids.push(m[1] ?? m[2]);
      for (const id of ids) {
        const last = snakeCase(id.split(".").pop());
        if (/_(id|ids|count|length|key)$/.test(last)) continue;
        const pii = classifyField(last);
        if (pii && !["credentials", "location", "patient_ref"].includes(pii.category)) found.add(pii.category.replace(/_/g, " "));
      }
    });
  }
  return [...found];
}

export function runRules(input) {
  hints = new Map();
  try { return rules(input); } finally { hints = null; }
}
function rules({ files, tables, vendors, existingVendorIds }) {
  const out = [];
  let embedPeople = false; // set by VT-AI-002: people's text goes into embeddings
  const code = files.filter((x) => CODE.test(x.path));

  // VT-REG-001: non-EU regions in config and code
  const REGION = /\b(us|ap|sa|ca|me|af|il)-(east|west|north|south|central|northeast|southeast|southwest|northwest)-\d\b|\b(us|asia|southamerica|northamerica|australia)-(central|east|west|south|north)\d\b/;
  const VERCEL_REGION = /"(iad1|sfo1|cle1|pdx1|gru1|hnd1|icn1|kix1|sin1|syd1|bom1|hkg1|cpt1)"/;
  for (const x of files) {
    // Development and test config (a US test server in .env.development) is not what runs for the client.
    if (/\.md$/.test(x.path) || isDevConfig(x.path)) continue;
    // Templates and framework defaults: .env.example, and env('AWS_DEFAULT_REGION', 'us-east-1') in a fresh
    // Laravel config are what the framework ships, not a region the app chose.
    if (/\.(example|sample|dist|template)$|\.env\.(example|sample)/i.test(x.path)) continue;
    // One finding per file: the same region repeated in a variable and a URL is one decision.
    let hit = null;
    x.lines.forEach((l, i) => {
      if (hit || isComment(l)) return;
      if (/\benv\s*\(\s*["'][A-Z_]*REGION["']\s*,\s*["'][\w-]+["']\s*\)/.test(l) && !/eu-/.test(l)) return;
      if (REGION.test(l) && !/eu-|europe/.test(l)) hit = f("VT-REG-001", x.path, i + 1, `Region ${l.match(REGION)[0]}`);
      else if (x.path.endsWith("vercel.json") && /regions/.test(x.text) && VERCEL_REGION.test(l)) hit = f("VT-REG-001", x.path, i + 1, `Vercel function region ${l.match(VERCEL_REGION)[1]} (USA/Asia)`);
    });
    // In code that never touches people (a video renderer, a build script) the region is not a transfer of personal data.
    if (hit && CODE.test(x.path) && !handlesPeople(x.text)) continue;
    if (hit) out.push(hit);
  }

  // VT-SHEET-001
  for (const v of vendors.filter((v) => v.category === "spreadsheet")) {
    // Only when the code that writes to the sheet handles people; a demo that appends "Some value" is not a finding.
    const inFiles = v.evidence.filter((e) => CODE.test(e.file) && !/(^|\/)\.env/.test(e.file));
    const withPeople = inFiles.find((e) => handlesPeople(files.find((x) => x.path === e.file)?.text ?? ""));
    if (inFiles.length && !withPeople) continue;
    const e = withPeople ?? v.evidence[0];
    const finding = f("VT-SHEET-001", e.file, e.line, `${v.name} (${e.how})${withPeople ? "" : " – check what is stored there"}`);
    if (!withPeople) finding.severity = "warn";
    out.push(finding);
  }

  // VT-LOC-001: precise location read in code (browser, React Native/Expo, mobile)
  const GEO = /\b(navigator\.geolocation\.(getCurrentPosition|watchPosition)|Location\.getCurrentPositionAsync|expo-location|react-native-geolocation|Geolocation\.getCurrentPosition|CLLocationManager|FusedLocationProviderClient|requestLocationUpdates)/;
  // One finding per project, pointing at the first place and listing the others.
  const geo = [];
  for (const x of code) {
    if (isTestFile(x.path)) continue;
    const i = firstLine(x, GEO);
    if (i >= 0) geo.push({ file: x.path, line: i + 1, text: x.lines[i].trim().slice(0, 80) });
  }
  if (geo.length) out.push({ ...f("VT-LOC-001", geo[0].file, geo[0].line, geo.length === 1 ? geo[0].text : `${geo[0].text} – and ${geo.length - 1} more file${geo.length > 2 ? "s" : ""}`), places: geo.map((g) => `${g.file}:${g.line}`) });

  // VT-HTTP-001: calls to http:// endpoints outside the developer's own machine
  const LOCAL = /^http:\/\/(localhost|127\.|0\.0\.0\.0|\[::1\]|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|host\.docker\.internal|[\w-]+\.(local|localhost|test|internal|example)\b|[\w-]+:\d|[\w-]+\/|[\w-]+$)/i;
  const NOT_ENDPOINT = /^http:\/\/(www\.w3\.org|schemas\.|xmlns|purl\.org|ns\.adobe|json-schema\.org|www\.apache\.org|example\.(com|org|net))/i;
  const CALL = /\b(fetch|axios(\.\w+)?|requests\.\w+|httpx\.\w+|http\.(Post|Get|NewRequest|PostForm)|HttpClient|got|ky|\$http|urlopen|RestTemplate|WebClient|HttpRequest|Net::HTTP|Faraday|curl_init|Http::\w+)\s*[(.]|\.(postForObject|postForEntity|getForObject|getForEntity|exchange|PostAsync|GetAsync|PutAsync|DeleteAsync|SendAsync|PostAsJsonAsync|PutAsJsonAsync|GetStringAsync|GetFromJsonAsync)\s*\(|\bURI\.create\s*\(|\bnew\s+(URL|Uri)\s*\(/;
  const SECRET_NEAR = /authorization|bearer|token|password|passwd|api[_-]?key|secret|cpr|ssn/i;
  for (const x of code) {
    if (isTestFile(x.path) || !x.text.includes("http://")) continue;
    for (let i = 0; i < x.lines.length; i++) {
      const l = x.lines[i];
      if (isComment(l)) continue;
      const m = l.match(/["'`](http:\/\/[^"'`\s]+)/);
      if (!m || LOCAL.test(m[1]) || NOT_ENDPOINT.test(m[1]) || !CALL.test(l)) continue;
      const near = x.lines.slice(Math.max(0, i - 3), i + 4).join("\n");
      const finding = f("VT-HTTP-001", x.path, i + 1, `${m[1].slice(0, 80)}${SECRET_NEAR.test(near) ? " – with credentials" : ""}`);
      if (SECRET_NEAR.test(near)) finding.severity = "risk";
      out.push(finding);
      break;
    }
  }

  // VT-MAIL-001: marketing email vendors (newsletters need their own consent)
  for (const v of vendors.filter((v) => v.marketing)) {
    if (v.id === "mailchimp" && v.evidence.every((e) => /transactional|mandrill/i.test(e.how))) continue;
    out.push({ ...f("VT-MAIL-001", inCode(v).file, inCode(v).line, `${v.name}: newsletters and marketing need separate consent`), vendor: v.id });
  }

  // VT-ERR-001: error trackers told to send personal data (Sentry and similar SDKs, all languages)
  const SEND_PII = /\b(sendDefaultPii\s*:\s*true|send_default_pii\s*=\s*True|SendDefaultPII\s*:\s*true|SendDefaultPii\s*=\s*true|setSendDefaultPii\(\s*true|send_default_pii:\s*true|"sendDefaultPii"\s*:\s*true)/;
  for (const x of files) {
    if (isTestFile(x.path)) continue;
    const i = firstLine(x, SEND_PII);
    if (i >= 0) out.push(f("VT-ERR-001", x.path, i + 1, "sendDefaultPii is on"));
  }

  // VT-REPLAY-001: session replay – vendors that record sessions, or a replay integration turned on in code
  const REPLAY = /\b(replayIntegration\s*\(|new\s+Sentry\.Replay\s*\(|Sentry\.replayIntegration|LogRocket\.init\s*\(|FullStory\.init|FS\.init\s*\(|@fullstory\/browser|cdn\.mouseflow\.com|smartlook|session_recording\s*:\s*\{|disable_session_recording\s*:\s*false|static\.hotjar\.com|clarity\.ms\/tag)/;
  const NO_MASK = /\b(maskAllText|maskAllInputs|mask_all_text|mask_all_inputs|maskAllInputs)\s*:\s*false|recordInputs?\s*:\s*true/;
  for (const x of files) {
    if (isTestFile(x.path) || !CODE.test(x.path) && !/\.html?$/.test(x.path)) continue;
    const i = firstLine(x, REPLAY);
    if (i < 0) continue;
    const unmasked = NO_MASK.test(x.text);
    const finding = f("VT-REPLAY-001", x.path, i + 1, `${x.lines[i].trim().slice(0, 80)}${unmasked ? " – masking turned off" : ""}`);
    if (unmasked) finding.severity = "risk";
    out.push(finding);
  }

  // VT-RLS-001 and VT-RET-001 from migrations
  const hasCron = files.some((x) => /cron\.schedule|deleteMany\(\s*\{\s*where:\s*\{\s*\w*(created|updated|expires)\w*\s*:\s*\{\s*lt/i.test(x.text));
  const usesSupabase = vendors.some((v) => v.id === "supabase");

  // VT-RET-001: chat history kept by LangChain message histories or in Redis without an expiry
  for (const x of code) {
    if (isTestFile(x.path)) continue;
    let i = x.lines.findIndex((l) => !isComment(l) && /\b(SQL|Redis|Postgres|MongoDB|File|DynamoDB|UpstashRedis|Firestore)ChatMessageHistory\s*\(/.test(l) && !/ttl\s*=/.test(l));
    let detail = "Chat history is stored with no expiry";
    if (i < 0 && !/\b(expire|setex|ttl|ex\s*=|EX\b)/i.test(x.text)) {
      i = firstLine(x, /\.(set|rpush|lpush|hset|xadd)\s*\(\s*[^,)]*(chat|history|conversation|messages)/i);
      detail = "Chat history is stored in Redis with no expiry";
    }
    if (i >= 0) out.push(f("VT-RET-001", x.path, i + 1, `${detail} – what people wrote is kept forever`));
  }

  // VT-SPECIAL-001 / VT-IP-001 / VT-LOC-001 / VT-PWD-001: what the tables hold
  const HASHING = /GeneratePasswordHash|HashPassword|hash_password|hashPassword|PasswordHasher|passwordEncoder|PasswordEncoder|encodePassword|\b(bcrypt|argon2|scrypt|pbkdf2|password_hash\s*\(|hashpw|PasswordHasher|BCrypt|make_password|has_secure_password|Hash::make|passlib|werkzeug\.security|generate_password_hash|hashPassword|crypto\.subtle\.deriveBits)/i;
  const managedAuth = vendors.some((v) => v.category === "auth") || files.some((x) => /\.auth\.(signUp|signInWithPassword|signInWithOtp|signInWithOAuth)|next-auth|@auth\/core|firebase\/auth|getAuth\(/.test(x.text));
  const hashes = files.some((x) => !isTestFile(x.path) && HASHING.test(x.text));
  for (const t of tables.filter((t) => t.personal)) {
    const noRls = !t.rls && !t.orm && usesSupabase && /supabase|migrations/.test(t.file);
    const noRetention = !t.retentionJob && !hasCron;
    // A patient tied to an appointment, a case, a record, a prescription or a message is health data (the visit
    // itself says something about the person's health); a patient tied to a review or a token is not.
    const MEDICAL = /appointment|consult|visit|treatment|case|record|journal|prescri|document|message|note|exam|lab|test_?result|admission|referral|therap/i;
    const medical = t.fields.some((x) => x.pii.category === "patient_ref") && (MEDICAL.test(t.name) || t.columns.some((c) => MEDICAL.test(String(c)) && !/_id$/.test(String(c))) || /appointment|consult|treatment|prescri/i.test(t.file));
    const special = [...t.fields.filter((x) => x.pii.special && x.pii.category !== "national_id"), ...(medical ? t.fields.filter((x) => x.pii.category === "patient_ref").map((x) => ({ ...x, pii: { category: "health (medical record of a patient)", special: true } })) : [])];
    if (special.length) {
      const finding = f("VT-SPECIAL-001", t.file, t.line, `Table ${t.name}: ${[...new Set(special.map((x) => `${x.pii.category.replace(/_/g, " ")} (${x.column})`))].join(", ")}${noRls ? " – and no Row Level Security" : ""}`);
      if (noRls) finding.severity = "risk";
      out.push(finding);
    }
    const ip = t.fields.filter((x) => x.pii.category === "ip_address" && /ip|addr/i.test(x.column));
    if (ip.length) {
      const finding = f("VT-IP-001", t.file, t.line, `Table ${t.name}: ${ip.map((x) => x.column).join(", ")}${noRetention ? " – no deletion rule" : ""}`);
      if (noRetention) finding.severity = "warn";
      out.push(finding);
    }
    const loc = t.fields.filter((x) => x.pii.category === "location");
    if (loc.length) out.push(f("VT-LOC-001", t.file, t.line, `Table ${t.name}: ${loc.map((x) => x.column).join(", ")}`));
  }
  // Passwords: a password column that is not a hash, no hashing anywhere, and no managed sign-in service.
  if (!managedAuth && !hashes) {
    for (const t of tables) {
      const pw = (t.columns ?? []).find((c) => /^(password|passwd|pwd|adgangskode|passwort|mot_?de_?passe)$/i.test(String(c).replace(/["`']/g, "")));
      if (pw) out.push(f("VT-PWD-001", t.file, t.line, `Table ${t.name}: column ${pw} and no password hashing found in the code`));
    }
  }
  for (const t of tables.filter((t) => t.personal && t.schema === "public")) {
    const cats = [...new Set(t.fields.map((x) => x.pii.category))].join(", ") || "person records";
    // RLS only matters when the browser can reach the database directly (Supabase).
    if (!t.rls && !t.orm && usesSupabase && /supabase|migrations/.test(t.file)) out.push(f("VT-RLS-001", t.file, t.line, `Table ${t.name} (${cats})`));
    if (!t.retentionJob && !hasCron) {
      // Rows tied to the account with on delete cascade go when the account goes: that is a deletion rule, if not a time limit.
      const finding = f("VT-RET-001", t.file, t.line, `Table ${t.name} (${cats})${t.cascadeUser ? " – deleted with the account (on delete cascade); consider a limit for inactive accounts" : ""}`);
      if (t.cascadeUser) finding.severity = "info";
      out.push(finding);
    }
  }

  const AI_CALL = /chat\.completions|messages\.create|generateText|streamText|generateContent|\.invoke\s*\(|ChatOpenAI|ChatAnthropic|litellm|\bcompletion\s*\(|ollama\.chat/;
  // VT-LOG-001: LLM debug output (LangChain set_debug / verbose) writes whole prompts and answers to the log
  for (const x of code) {
    if (isTestFile(x.path)) continue;
    const i = firstLine(x, /set_debug\(\s*True\s*\)|langchain\.debug\s*=\s*True|set_verbose\(\s*True\s*\)|\bverbose\s*=\s*True\b|verbose:\s*true\b/);
    if (i >= 0 && (AI_CALL.test(x.text) || /AgentExecutor|initialize_agent|create_\w*agent|LLMChain|ConversationChain/.test(x.text))) out.push(f("VT-LOG-001", x.path, i + 1, "LLM debug output is on – whole prompts and answers, with what users wrote, go to the log"));
  }

  // VT-LOG-001: logging calls with personal data
  // Logging calls in JavaScript, Python, Go, Java/Kotlin, C#, Ruby and PHP.
  const LOG = /\b(console\.(log|info|warn|error|debug)|[A-Za-z_]*logger\.(info|warn|warning|error|debug|trace|log|fatal|exception|critical)|log\.(info|warn|error|debug|trace|print|printf|println|fatal|fatalf)|print|println|logging\.(info|warning|error|debug)|fmt\.(print|printf|println|fprintf|fprintln)|slog\.(info|warn|error|debug)|System\.(out|err)\.(println|print|printf)|Console\.(WriteLine|Write)|_?logger\.Log(Information|Warning|Error|Debug|Trace|Critical)|Log\.(Information|Warning|Error|Debug|Verbose|Fatal)|Rails\.logger\.(info|warn|error|debug)|error_log|var_dump|print_r|Log::(info|warning|error|debug))\s*\(|^\s*(puts|p|pp)\s+(?=[\w"'])/i;
  for (const x of code) {
    if (isTestFile(x.path)) continue;
    const formContext = /req(uest)?\.body|formData|\.json\(\)|email/i.test(x.text);
    // In code that talks to a language model, the user's messages and prompts are what people wrote: personal data.
    const aiFile = AI_CALL.test(x.text);
    const cliOutput = CLI_PATH.test(x.path) || CLI_LIB.test(x.text);
    const bodyFromRequest = /\b(const|let|var)\s+body\s*=\s*(await\s+)?(req|request|c\.req|ctx\.request|event)\b(?!\w)|\{[^}]*\bbody\b[^}]*\}\s*=\s*(req|request|ctx\.request|event)\b|\bbody\s*=\s*(await\s+)?readBody\(/.test(x.text);
    const hits = [];
    x.lines.forEach((l, i) => {
      if (isComment(l)) return;
      const m = l.match(LOG);
      if (!m) return;
      const call = (m[1] ?? m[0]).trim();
      // Go/PHP writers: only stderr is a log; Fprintf into a buffer, a file or an HTTP response is not.
      if (/^fmt\.fprint/i.test(call) && !/os\.Stderr/.test(l)) return;
      if (cliOutput && STDOUT.test(call)) return;
      // The whole call, also when its arguments continue on the next lines (until the brackets close, at most 8 lines).
      let raw = l.slice(l.indexOf(m[0]) + m[0].length);
      const callText = l.slice(l.indexOf(m[0])).replace(/(["'`])(?:\\.|(?!\1)[^\\\n])*\1/g, "");
      for (let j = i + 1, depth = (callText.match(/\(/g) || []).length - (callText.match(/\)/g) || []).length; depth > 0 && j < Math.min(x.lines.length, i + 8); j++) {
        raw += " " + x.lines[j];
        depth += (x.lines[j].match(/\(/g) || []).length - (x.lines[j].match(/\)/g) || []).length;
      }
      // GetUserId(User), userId(…): an opaque id, not the person. serverAddress, hostAddress: a machine, not a person.
      // user?.email and user!.email read as user.email, err?.name as err.name. Only a whole person at the end
      // (session?.user) keeps its own word, so it still counts as the person object.
      raw = raw.replace(/[?!]\.([A-Za-z_$][\w$]*)(?![\w$]|\s*[?!]?\.)/g, (_, w) => (isPersonObject(snakeCase(w)) ? ` ${w}` : `.${w}`)).replace(/[?!]\.(?=[A-Za-z_$])/g, ".");
      raw = withoutMasked(raw);
      raw = raw.replace(/\b\w*Id\s*\([^()]*\)/g, "").replace(/\b\w*(server|host|service|remote|bind|listen|proxy|base|api|socket|mac|ip|grpc|channel)_?(address|addr)\w*\b/gi, "");
      // Values interpolated into the message: \`${user.email}\`, f"{user.email}", $"{user.Email}", "#{user.email}".
      const inside = [...raw.matchAll(/[$#]?\{\s*([A-Za-z_][\w.]*)\s*\}/g)].map((x) => x[1]);
      // Strings out, and counts: len(users), count($rows), users.length say how many, not who.
      const args = raw.replace(/(["'`])(?:\\.|(?!\1)[^\\\n])*\1/g, "").replace(/([{,]\s*)[A-Za-z_$][\w$]*\s*:(?!:)/g, "$1").replace(/\b(len|count|cap|size|sizeof)\s*\([^()]*\)/gi, "").replace(/[\w.]+\.(length|size|count)\b(\(\))?/g, "");
      // Java/Kotlin getters read as fields: patient.getDiagnosis() → patient.diagnosis
      const getters = [...raw.matchAll(/\b([a-z_]\w*)\.(?:get|is)([A-Z]\w*)\(\)/g)].map((x) => `${x[1]}.${x[2][0].toLowerCase()}${x[2].slice(1)}`);
      // Keys read from request data or hashes: params[:email], $request['email'], data["phone"], request.POST['email'].
      const keys = [...raw.matchAll(/\b(?:params|request|req|data|body|input|form|payload|user|POST|GET)\b[\w.>-]*\[\s*[:"']?([A-Za-z_]\w*)["']?\s*\]/g)].map((x) => `field.${x[1]}`);
      const ids = [...(args.match(/[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*/g) || []), ...inside, ...getters, ...keys];
      for (const id of ids) {
        const parts = id.split(".");
        // Constants (PATIENT_CASE_CREATE, Messages.USER_CREATED) are fixed text, not data about a person.
        if (/^[A-Z][A-Z0-9_]+$/.test(parts[parts.length - 1])) continue;
        const last = snakeCase(parts[parts.length - 1]);
        if (/_(id|ids|uuid|key|count|length)$/.test(last)) continue; // phone_number_id, email_count: an id or a count, not the data
        if (/^(id|length|count|status|message|code|name)$/.test(last) && parts.length > 1 && last !== "name") continue;
        // x.name where x is clearly not a person (a tool, file, package, error …) is not personal data.
        if (last === "name" && parts.length > 1 && /^(tool|file|pkg|package|project|repo|repository|vendor|rule|bucket|table|column|field|event|err|error|e|cmd|command|step|job|task|key|model|route|page|component|module|plugin|feature|env|branch|tag|app|service|product|plan|org|organisation|organization|team|workspace|channel|queue|metric|span|fn|func|handler|action|resource|schema|type|cls|klass)$/i.test(parts[parts.length - 2])) continue;
        if (id === "name" && !formContext) continue;
        if (aiFile && /^(messages|user_message|prompt|user_prompt|user_input|conversation|chat_history|history|transcript|question|query)$/.test(last)) { hits.push({ line: i + 1, call, id, what: "conversation text sent to an AI model" }); break; }
        const obj = parts.length === 1 && isPersonObject(snakeCase(id));
        const pii = obj ? null : classifyField(last);
        // A variable called body is only the request's body when it was read from the request (not a response or an email body).
        const body = /^(req|request)\.body$|^formData$/.test(id) || (id === "body" && bodyFromRequest);
        if ((pii && pii.category !== "credentials") || obj || body) {
          hits.push({ line: i + 1, call, id, what: pii ? pii.category : obj ? "whole person object" : "raw request body" });
          break;
        }
      }
    });
    // One finding per file: the first place, how many places, and what kind of data.
    if (hits.length) {
      const h = hits[0];
      const kinds = [...new Set(hits.map((x) => x.what))].join(", ");
      const detail = hits.length === 1 ? `${h.call}(${h.id}…) – ${h.what}` : `${hits.length} places (lines ${hits.slice(0, 6).map((x) => x.line).join(", ")}${hits.length > 6 ? " …" : ""}) – ${kinds}`;
      const finding = { ...f("VT-LOG-001", x.path, h.line, detail), lines: hits.map((x) => x.line) };
      // console.log in a browser component writes to the user's own console, not to a server log: worth fixing, less severe.
      if (/^console\./.test(h.call) && (/^\s*["']use client["']/m.test(x.text) || /(^|\/)(components|pages|app)\/.*\.(jsx|tsx|vue|svelte)$/.test(x.path) && !/(^|\/)(api|server)\//.test(x.path))) { finding.severity = "warn"; finding.detail += " – in the browser console"; }
      out.push(finding);
    }
  }

  // VT-CPR-001: national ID numbers for the countries behind our document languages
  // (DK, SE, NL, PL, DE, FR, ES, IT, PT, UK/IE, plus US SSN). Checksums are verified where the
  // format has one; bare digit formats also need their own keyword on the line ("bsn", "pesel", "ssn" …). Values are never shown.
  const ID_KEY = /(cpr|personnummer|person_?nr|bsn|burgerservice|pesel|steuer[-_ ]?id|steueridentifikation|tax[-_ ]?id|\bidnr|\bnif\b|contribuinte|\bnie\b|\bdni\b|\bnir\b|num[eé]ro[-_ ]?(de[-_ ]?)?s[eé]cu|insee|codice[-_ ]?fiscale|\bnino\b|national[-_ ]?insurance|\bppsn?\b|\bssn\b|social[-_ ]?security|national[-_ ]?id|personal[-_ ]?id)/i;
  // Obvious test values: 1234567…, a digit repeated five times, 00000.
  const PLACEHOLDER_ID = /1234567|(\d)\1{4}|0{5}/;
  const FAKE_LINE = /fake|dummy|example|sample|placeholder|mock|lorem|xxx/i;
  const digits = (v) => v.replace(/\D/g, "").split("").map(Number);
  const luhn = (ds) => ds.reduceRight((sum, d, i) => { const k = (ds.length - 1 - i) % 2 ? d * 2 : d; return sum + (k > 9 ? k - 9 : k); }, 0) % 10 === 0;
  const okDate = (mm, dd) => mm >= 1 && mm <= 12 && dd >= 1 && dd <= 31;
  const ID_CHECKS = [
    ["Danish CPR number", null, /(?<![\w-])(0[1-9]|[12]\d|3[01])(0[1-9]|1[0-2])\d{2}-\d{4}(?![\w-])/g, () => true],
    ["Swedish personnummer", null, /(?<![\w-])(?:19|20)?\d{2}(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])[-+]\d{4}(?![\w-])/g, (v) => luhn(digits(v).slice(-10))],
    ["Dutch BSN", /\b(bsn|burgerservice)/i, /\b\d{9}\b/g, (v) => { const d = digits(v); return d.slice(0, 8).reduce((s, x, i) => s + x * (9 - i), 0) - d[8] > 0 && (d.slice(0, 8).reduce((s, x, i) => s + x * (9 - i), 0) - d[8]) % 11 === 0; }],
    ["Polish PESEL", /pesel/i, /\b\d{11}\b/g, (v) => { const d = digits(v), w = [1, 3, 7, 9, 1, 3, 7, 9, 1, 3]; return (10 - (d.slice(0, 10).reduce((s, x, i) => s + x * w[i], 0) % 10)) % 10 === d[10] && okDate((d[2] * 10 + d[3]) % 20, d[4] * 10 + d[5]); }],
    ["German tax ID (Steuer-ID)", /(steuer[-_ ]?id|steueridentifikation|\bidnr|tax[-_ ]?id)/i, /\b[1-9]\d{10}\b/g, (v) => { const d = digits(v); let p = 10; for (let i = 0; i < 10; i++) { let s = (d[i] + p) % 10; if (s === 0) s = 10; p = (s * 2) % 11; } const c = 11 - p; return (c === 10 ? 0 : c) === d[10]; }],
    ["French NIR (sécurité sociale)", null, /\b[12] ?\d{2} ?(0[1-9]|1[0-2]|[2-9]\d) ?(\d{2}|2[AB]) ?\d{3} ?\d{3} ?\d{2}\b/g, (v, line) => { const c = v.replace(/ /g, ""); const n = BigInt(c.slice(0, 13).replace("2A", "19").replace("2B", "18")); return 97n - (n % 97n) === BigInt(c.slice(13)) && (/ /.test(v) || ID_KEY.test(line)); }],
    ["Spanish DNI/NIE", null, /\b([XYZ]\d{7}|\d{8})-?[A-Z]\b/g, (v) => { const c = v.replace("-", ""); const n = Number(c.slice(0, 8).replace(/^X/, "0").replace(/^Y/, "1").replace(/^Z/, "2")); return "TRWAGMYFPDXBNJZSQVHLCKE"[n % 23] === c[8]; }],
    ["Italian codice fiscale", null, /\b[A-Z]{6}\d{2}[A-EHLMPRST]\d{2}[A-Z]\d{3}[A-Z]\b/g, (v) => {
      const odd = [1, 0, 5, 7, 9, 13, 15, 17, 19, 21, 2, 4, 18, 20, 11, 3, 6, 8, 12, 14, 16, 10, 22, 25, 24, 23];
      const val = (ch) => (/\d/.test(ch) ? Number(ch) : ch.charCodeAt(0) - 65);
      const sum = v.slice(0, 15).split("").reduce((s, ch, i) => s + (i % 2 === 0 ? odd[val(ch)] : val(ch)), 0);
      return String.fromCharCode(65 + (sum % 26)) === v[15]; }],
    ["Portuguese NIF", /(\bnif\b|contribuinte)/i, /\b[1235689]\d{8}\b/g, (v) => { const d = digits(v); const r = 11 - (d.slice(0, 8).reduce((s, x, i) => s + x * (9 - i), 0) % 11); return (r >= 10 ? 0 : r) === d[8]; }],
    ["UK National Insurance number", /(\bnino\b|national[-_ ]?insurance|\bni[-_ ]?(number|no)\b)/i, /\b(?!BG|GB|NK|KN|TN|NT|ZZ|QQ)[A-CEGHJ-PR-TW-Z][A-CEGHJ-NPR-TW-Z] ?\d{2} ?\d{2} ?\d{2} ?[A-D]\b/g, () => true],
    ["Irish PPS number", /\bppsn?\b/i, /\b\d{7}[A-W][ABWTXZ]?\b/g, (v) => { const d = digits(v).slice(0, 7); const extra = v.length > 8 ? (v.charCodeAt(8) - 64) % 23 : 0; const r = (d.reduce((s, x, i) => s + x * (8 - i), 0) + extra * 9) % 23; return "WABCDEFGHIJKLMNOPQRSTUV"[r] === v[7]; }],
    ["US Social Security number", /(\bssn\b|social[-_ ]?security)/i, /\b(?!000|666|9\d\d)\d{3}-(?!00)\d{2}-(?!0000)\d{4}\b/g, (v) => !/^(123-45-6789|078-05-1120|219-09-9999)$/.test(v)],
  ];
  for (const x of files) {
    if (/\.(md|mdx|txt|svg)$/i.test(x.path) || /(^|\/)(examples?|docs?|samples?|locales?|i18n|translations?)\//i.test(x.path)) continue;
    // A test of masking or redaction feeds the textbook example numbers on purpose.
    if (isTestFile(x.path) && /redact|mask|anonymi|scrub|sanitiz|pii/i.test(x.path)) continue;
    const checks = ID_CHECKS.filter(([, key, re]) => { re.lastIndex = 0; return (!key || key.test(x.text)) && re.test(x.text); });
    if (checks.length) x.lines.forEach((l, i) => {
      if (l.length > 2000 || FAKE_LINE.test(l) || /uuid|sha\d*|hash|checksum|integrity|version|\d{4}-\d{2}-\d{2}/i.test(l)) return;
      for (const [label, key, re, check] of checks) {
        if (key && !key.test(l)) continue;
        re.lastIndex = 0;
        let m, hit = false;
        while ((m = re.exec(l))) { if (!PLACEHOLDER_ID.test(m[0].replace(/\D/g, "")) && check(m[0], l)) { hit = true; break; } }
        if (hit) { out.push(f("VT-CPR-001", x.path, i + 1, `${label} (value hidden)`)); break; }
      }
    });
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
      // Template values ("yourprivatekey", "<key>", "xxxx", "changeme") are not secrets.
      const secrets = x.lines.map((l) => l.match(/^\s*([A-Z0-9_]+)\s*=\s*["']?(\S{6,}?)["']?\s*$/)).filter((m) => m && SECRET_KEY.test(m[1]) && !PUBLIC_KEY.test(m[1]) && !ENV_PLACEHOLDER.test(m[2])).map((m) => m[1]);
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
  const APP_CONFIG = /(^|\/)(settings(\/\w+)?\.py|appsettings(\.\w+)?\.json|(application|bootstrap)[\w-]*\.(properties|ya?ml)|config\/secrets\.yml|wp-config\.php)$/;
  const DEV_CONFIG = /(\.|-|_|\/)(dev|development|local|test|testing)(\.|\/|$)|\.Development\.json$/i;
  for (const x of files) {
    if (/\.(md|mdx|txt|csv)$/i.test(x.path)) continue;
    // Generated migrations and model snapshots repeat the seed data; fixture and seed generators use made-up users.
    const test = testish(x.path) || /(^|\/)Migrations\/.*\.(Designer\.cs|cs)$|ModelSnapshot\.cs$|(^|\/)(generate_)?(fixtures?|seeds?|seeders?|factories)(\/|\.py$|_\w*\.py$)|(^|\/)commands?\/(db|seed)\w*\.py$/i.test(x.path), example = EXAMPLE_FILE.test(x.path);
    const base = x.path.split("/").pop();
    // Rails: the master key decrypts every credential of the app.
    if (/(^|\/)config\/(master|credentials\/\w+)\.key$/.test(x.path) && /^[0-9a-f]{32}\s*$/.test(x.text)) out.push(f("VT-SEC-001", x.path, 1, "Rails master key is committed (value hidden)"));
    let sec2 = 0;
    const weak = (rule, line, detail) => { if (rule === "VT-SEC-002") { if (sec2++) return; } out.push(f(rule, x.path, line, detail)); };
    const keys = KEYS.filter(([re]) => re.test(x.text)); // nearly always none
    x.lines.forEach((l, i) => {
      for (const [re, label] of keys) {
        const m = l.match(re);
        // A key in a test file is usually made up; still worth a look, but not critical.
        if (m && !PLACEHOLDER.test(m[0])) { (test ? weak : (r, ln, d) => out.push(f(r, x.path, ln, d)))(test ? "VT-SEC-002" : "VT-SEC-001", i + 1, `${label} in the code (value hidden)`); break; }
      }
      if (test || example || isComment(l)) return; // tests, examples and comments use made-up passwords and local databases on purpose
      if (/\bsk_test_[0-9a-zA-Z]{12,}/.test(l)) weak("VT-SEC-002", i + 1, "Stripe test key in the code (value hidden)");
      const db = l.match(DB_URL);
      if (db && !PLACEHOLDER.test(db[0]) && !WEAK.test(db[1]) && !/^\$\{?|^\{|^%\(/.test(db[1])) {
        // A host without a dot is a container or service name (docker compose, CI): a local database.
        const local = !db[2].includes(".") || /^(localhost|127\.0\.0\.1|0\.0\.0\.0|host\.docker\.internal)$/i.test(db[2]) || /(^|\/)(\.gitlab-ci\.yml|\.github\/workflows\/|docker-compose)/.test(x.path);
        weak(local ? "VT-SEC-002" : "VT-SEC-001", i + 1, `Database address with a password${local ? " (local)" : ""} (value hidden)`);
      }
      // .NET connection strings: "Server=db.example.com;User Id=app;Password=…;"
      const cs = l.match(/\b(?:Server|Host|Data Source|Address)\s*=\s*([^;"']+);[^"']*?\b(?:Password|Pwd)\s*=\s*([^;"'\s]{4,})/i);
      if (cs && !PLACEHOLDER.test(cs[2]) && !WEAK.test(cs[2]) && !/^\$|^\{/.test(cs[2])) {
        const local = /^(\(?localdb\)?|localhost|127\.0\.0\.1|\.|0\.0\.0\.0|host\.docker\.internal)([\\,:].*)?$/i.test(cs[1].trim()) || !cs[1].includes(".");
        weak(local ? "VT-SEC-002" : "VT-SEC-001", i + 1, `Connection string with a password${local ? " (local)" : ""} (value hidden)`);
      }
      // Framework config committed with real keys: Django settings, .NET appsettings, Spring application.*, Rails secrets.
      // A development or local config is a weaker case (VT-SEC-002); a key read from the environment is fine.
      if (APP_CONFIG.test(x.path)) {
        // JSON can hold several pairs on one line ("Jwt": { "Key": "…" }); other formats have one per line.
        const k = x.path.endsWith(".json")
          ? [...l.matchAll(/"([\w.-]*(?:secret|key|token|jwt)[\w.-]*)"\s*:\s*"([^"\s]{16,})"/gi)].find((p) => !/^(public|publishable|anon)/i.test(p[1]))
          : l.match(/^\s*["']?([\w.-]*?(?:secret|private[_-]?key|api[_-]?key|access[_-]?key|token|jwt[\w.-]*|signing[_-]?key|encryption[_-]?key|SECRET_KEY|^\s*["']?key))["']?\s*[:=]\s*["']?([^"'\s,{}]{16,})["']?\s*,?\s*$/i);
        if (k && !/password|passwd|pwd/i.test(k[1]) && !/^https?:\/\//i.test(k[2]) && !PLACEHOLDER.test(k[2]) && !/^(\$\{|%\(|ENV\[|os\.environ|<%=|env\(|process\.env)/i.test(k[2]) && /[A-Za-z]/.test(k[2]) && /\d/.test(k[2])) {
          const dev = DEV_CONFIG.test(x.path) || /^django-insecure-/.test(k[2]);
          (dev ? weak : (r, ln, d) => out.push(f(r, x.path, ln, d)))(dev ? "VT-SEC-002" : "VT-SEC-001", i + 1, `${k[1].trim()} in ${base}${dev ? " (development config)" : ""} (value hidden)`);
        }
      }
      // Spring, Rails and similar config: spring.datasource.password=… / password: … (no quotes needed)
      if (/(^|\/)(application|bootstrap)[\w-]*\.(properties|ya?ml)$|(^|\/)config\/database\.yml$/.test(x.path)) {
        const sp = l.match(/^\s*[\w.-]*password\s*[:=]\s*([^\s'"$#{]{6,})\s*$/i);
        if (sp && !PLACEHOLDER.test(sp[1]) && !WEAK.test(sp[1])) weak("VT-SEC-002", i + 1, "Password in the application config (value hidden)");
      }
      if (!isComment(l)) {
        const p = l.match(PASSWORD);
        // A stored hash (bcrypt, argon2, ASP.NET Identity) is not a password.
        const hash = (v) => /^\$(2[aby]|argon2|pbkdf2|scrypt)\$|^AQAAAA|^[A-Za-z0-9+/]{60,}={0,2}$/.test(v);
        if (p && !PLACEHOLDER.test(p[1]) && !WEAK.test(p[1]) && !hash(p[1]) && !/^(process\.env|import\.meta|env\.|os\.environ|\$\{?|true|false|null|none|undefined|string|current-password|new-password)/i.test(p[1]) && /[0-9!#$%&*+?@^~]/.test(p[1]))
          weak("VT-SEC-002", i + 1, "Password written in the code (value hidden)");
      }
    });
  }

  // VT-STORE-002: tokens or credentials written to files
  const CRED_FILE = /["'`]([\w.-]*(?:credential|token|session|cookie|secret)s?[\w.-]*\.(?:json|txt|db|sqlite|dat|yaml|yml))["'`]/i;
  for (const x of code) {
    // File writes in JavaScript, Python, Go, Java/Kotlin, C# and Ruby.
    if (!/\b(writeFile|writeFileSync|createWriteStream|fs\.promises\.writeFile|open\([^)]*["'`]w|os\.(WriteFile|Create)|ioutil\.WriteFile|Files\.(write|writeString|newBufferedWriter)|FileWriter|FileOutputStream|File\.(WriteAll(Text|Bytes|Lines)|AppendAllText|Create|write)|StreamWriter|File\.open\([^)]*["']w)/.test(x.text)) continue;
    const i = firstLine(x, CRED_FILE);
    if (i > -1) {
      // Context: a token file that is committed to the repository is critical; one kept out by .gitignore is not.
      const name = x.lines[i].match(CRED_FILE)[1];
      const committed = files.some((y) => y.path === name || y.path.endsWith("/" + name));
      const ignored = files.filter((y) => /(^|\/)\.gitignore$/.test(y.path)).some((y) => y.lines.some((l) => { const p = l.trim().replace(/^\//, ""); return p && !p.startsWith("#") && (p === name || p === "*" + name.slice(name.lastIndexOf(".")) || name.endsWith(p)); }));
      const finding = f("VT-STORE-002", x.path, i + 1, `${name} is written to disk${committed ? " – and a copy is committed to the repository" : ignored ? " (listed in .gitignore)" : " – not listed in .gitignore"}`);
      if (committed) finding.severity = "risk";
      out.push(finding);
    }
  }

  // VT-PII-001: real-looking emails and phone numbers in test, seed and data files
  const FAKE_DOMAIN = /@([\w-]+\.)*(example(\.\w+)?|test|invalid|localhost|local|internal|email\.com|domain\.com|company\.com|acme\.\w+|foo\.\w+|bar\.\w+|mailinator\.com|(test|testing|demo|fake|dummy|sample|seed)\.[a-z]{2,3}|users\.noreply\.github\.com|privaterelay\.appleid\.com|[a-z]\.[a-z]{2,3})$/i;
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
    // Point at the code that handles the children's data – preferably where it meets an AI provider (a prompt or the
    // AI client) – rather than at a Dockerfile or a package list.
    const kidNames = new RegExp(kids.flatMap((v) => [v.id, v.name.split(" ")[0]]).map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|"), "i");
    const aiNames = ai.length ? new RegExp(ai.flatMap((v) => [v.id, v.name.split(" ")[0]]).join("|"), "i") : null;
    let at = null;
    for (const x of code) {
      const i = x.lines.findIndex((l) => !isComment(l) && (CHILD_WORDS.test(l) || kidNames.test(l)));
      if (i < 0) continue;
      // A prompt file is where the data is put in front of the model; next best is code that calls the AI provider.
      const score = (/prompt/i.test(x.path) ? 3 : 0) + (aiNames?.test(x.text) ? 2 : 0) + (CHILD_WORDS.test(x.lines[i]) ? 1 : 0) - (/(^|\/)(test|tests|__tests__|spec)\//i.test(x.path) ? 5 : 0);
      if (!at || score > at.score) at = { file: x.path, line: i + 1, score };
    }
    const src = at ?? inCode(kids[0]);
    const finding = f("VT-CHILD-001", src.file, src.line,
      `Data about children from ${kids.map((v) => v.name).join(", ")}${others.length ? ` is sent to ${others.map(where).join(", ")}` : ""}`);
    if (ai.some((v) => v.transfer !== "eu")) finding.severity = "risk";
    out.push(finding);
  }

  // VT-DEV-001: devices on the local network
  for (const v of vendors.filter((v) => v.category === "device")) out.push(f("VT-DEV-001", v.evidence[0].file, v.evidence[0].line, v.name));

  // VT-RLS-003 / VT-BUCKET-001
  // Public profiles (username, display name, bio, avatar) are often a feature: a warning to confirm, not a risk.
  // Contact details, special categories, money or location readable by anyone stay a risk.
  const SENSITIVE_OPEN = new Set(["email", "phone", "address", "national_id", "health", "birth_date", "financial", "location", "ip_address", "religion", "ethnicity", "sexual_orientation", "political_opinion", "trade_union", "biometric", "genetic", "financial_records"]);
  for (const t of tables.filter((t) => t.personal && t.openRead)) {
    const sensitive = t.fields.filter((x) => SENSITIVE_OPEN.has(x.pii.category));
    const finding = f("VT-RLS-003", t.file, t.line, `Table ${t.name}: select policy using (true)${sensitive.length ? ` – anyone can read ${[...new Set(sensitive.map((x) => x.column))].join(", ")}` : " – public profiles? If intended, record it in privacy.yaml"}`);
    if (!sensitive.length) finding.severity = "warn";
    out.push(finding);
  }
  for (const b of tables.publicBuckets || []) {
    // Documents, IDs, invoices or medical files in a public bucket are critical. Profile pictures and photos are often
    // public on purpose: a warning to confirm. A bucket for the site's own media (site, assets, products) is not a finding.
    // Whole words of the bucket name: "profile-pictures" holds pictures, not files.
    const words = b.bucket.toLowerCase().split(/[-_.\s]+/);
    const sensitive = words.some((w) => /^(uploads?|documents?|docs?|files?|attachments?|cvs?|resumes?|passports?|ids?|id_?cards?|identity|identities|invoices?|receipts?|medical|journals?|private|kyc|contracts?|payslips?|licen[cs]es?|certificates?)$/.test(w));
    const userPhotos = /(avatar|profile|photo|picture|selfie|user|member|customer)/i.test(b.bucket);
    const siteMedia = /^(site|public|assets?|static|media|images?|img|marketing|brand(ing)?|logos?|banners?|products?|blog|cms|website|content|uploads?-public)([-_](media|assets?|images?|files|content))?$/i.test(b.bucket);
    if (siteMedia && !sensitive && !userPhotos) continue;
    const finding = f("VT-BUCKET-001", b.file, b.line, `Bucket "${b.bucket}" is public${sensitive ? " – its name suggests users' documents" : userPhotos ? " – users' pictures? If intended, record it in privacy.yaml" : ""}`);
    if (sensitive) finding.severity = "risk";
    out.push(finding);
  }

  // VT-RLS-002: Supabase tables used in code but no migrations to check
  if (vendors.some((v) => v.id === "supabase") && !tables.length) {
    const used = new Map();
    for (const x of code) x.lines.forEach((l, i) => { for (const m of l.matchAll(/\.from\(\s*["'`]([\w-]+)["'`]\s*\)/g)) if (!used.has(m[1]) && !/storage/.test(l)) used.set(m[1], `${x.path}:${i + 1}`); });
    if (used.size) { const [first] = used.values(); out.push(f("VT-RLS-002", first.split(":")[0], Number(first.split(":")[1]), `Tables used in code: ${[...used.keys()].slice(0, 8).join(", ")}`)); }
    tables.codeTables = [...used.keys()];
  }

  // VT-STORE-001: personal data in localStorage / sessionStorage (one finding per file and key)
  const storeSeen = new Set();
  for (const x of code) if (x.text.includes("Storage.setItem(")) x.lines.forEach((l, i) => {
    if (isComment(l)) return;
    const m = l.match(/(local|session)Storage\.setItem\(\s*["'`]([\w.-]+)["'`]\s*,\s*(.*)$/);
    if (!m) return;
    const key = m[2].replace(/[-.]/g, "_"), val = m[3];
    if (/secret|token|intent|session_?id|csrf|nonce/i.test(key)) return;
    const words = key.split("_").concat(key.replace(/([a-z])([A-Z])/g, "$1_$2").toLowerCase().split("_"));
    const pii = words.map((w) => classifyField(w)).find(Boolean) || classifyField(key);
    const person = /chat|conversation|messages|transcript/i.test(key) || words.some((w) => isPersonObject(w) || isPersonObject(w + "s")) || /JSON\.stringify\(\s*(user|patient|customer|profile|booking|member|applicant)/i.test(val);
    if (((pii && pii.category !== "credentials") || person) && !storeSeen.has(`${x.path}|${m[1]}|${m[2]}`)) {
      storeSeen.add(`${x.path}|${m[1]}|${m[2]}`);
      const finding = f("VT-STORE-001", x.path, i + 1, `${m[1]}Storage key "${m[2]}"${pii ? ` – ${pii.category}` : " – person data"}`);
      if (pii && pii.special) { finding.severity = "risk"; }
      out.push(finding);
    }
  });

  // VT-URL-001: personal data interpolated into third-party URLs (one finding per host)
  const byHost = new Map();
  for (const x of code) if (x.text.includes("`http")) x.lines.forEach((l, i) => {
    if (isComment(l)) return;
    for (const m of l.matchAll(/`https?:\/\/([\w.-]+)[^`]*\$\{\s*([\w.]+)\s*\}/g)) {
      const pii = classifyField(m[2].split(".").pop());
      if (!pii || !["email", "name", "phone", "national_id", "address"].includes(pii.category)) continue;
      if (!byHost.has(m[1])) byHost.set(m[1], { file: x.path, line: i + 1, fields: new Set(), n: 0 });
      const h = byHost.get(m[1]); h.fields.add(pii.category); h.n++;
    }
  });
  for (const [host, h] of byHost) out.push(f("VT-URL-001", h.file, h.line, `${[...h.fields].join(", ")} sent to ${host}${h.n > 1 ? ` (${h.n} places)` : ""}`));

  const GEN = /chat\.completions|responses\.create|messages\.create|generateText|streamText|generateObject|streamObject|generateContent|textToSpeech|text_to_speech|images\.generate|createCompletion|\.generate\(\s*\{|ChatCompletion|\.invoke\s*\(|\.stream\s*\(|\bcompletion\s*\(|\.chat\s*\(/;
  // VT-AI-001: AI providers
  // One finding per AI provider. A missing transfer basis is said here, not repeated as VT-VEN-001.
  for (const v of vendors.filter((v) => v.category === "ai")) {
    // An API key in an env file or a dependency alone shows no prompt being sent: only code that uses the provider counts.
    let used = v.evidence.filter((e) => CODE.test(e.file) && !/(^|\/)\.env/.test(e.file) && !/^package /.test(e.how ?? ""));
    // Ruby and PHP load gems and packages without imports: a gem in the Gemfile plus the client class in the code counts.
    if (!used.length && v.evidence.some((e) => /(^|\/)(Gemfile|composer\.json)$/.test(e.file))) {
      const word = v.name.split(/[\s(]/)[0].replace(/[^\w]/g, "");
      const re = new RegExp(`\\b${word}(::|\\\\|->|\\.client|\\s*\\()`, "i");
      for (const x of code) { const i = x.lines.findIndex((l) => re.test(l) && !isComment(l)); if (i >= 0) { used = [{ file: x.path, line: i + 1, how: `uses ${word}` }]; break; } }
    }
    if (!used.length) continue;
    used = used.filter((u) => !isTestFile(u.file)).length ? used.filter((u) => !isTestFile(u.file)) : used;
    const textOf = (u) => files.find((x) => x.path === u.file)?.text ?? "";
    const people = used.find((u) => handlesPeople(textOf(u)) && GEN.test(textOf(u))) ?? used.find((u) => handlesPeople(textOf(u)));
    const e = people ?? used.find((u) => GEN.test(textOf(u))) ?? used[0] ?? inCode(v);
    // A model on your own machine or server (Ollama, vLLM) receives the prompt, but nothing leaves your infrastructure.
    if (v.transfer === "self-hosted") { out.push({ ...f("VT-AI-001", e.file, e.line, `Prompts go to ${v.name} – runs on your own infrastructure, no transfer to an AI provider`), vendor: v.id, severity: "info" }); continue; }
    const inPrompt = promptFields(used.map((u) => files.find((x) => x.path === u.file)).filter(Boolean));
    const parts = [`Prompts go to ${where(v)}`];
    if (inPrompt.length) parts.push(`personal fields in the prompt: ${inPrompt.join(", ")}`);
    if (kids.length) parts.push("may include data about children");
    if (v.transfer === "check") parts.push("transfer basis not verified");
    if (!people && !kids.length && !inPrompt.length) parts.push("no personal data seen in the code that calls it");
    const finding = { ...f("VT-AI-001", e.file, e.line, parts.join(" · ")), vendor: v.id };
    if (!people && !kids.length && !inPrompt.length) finding.severity = "info";
    // National ID numbers or health data in a prompt to a provider: fix before real users arrive.
    if (inPrompt.some((c) => c === "national id" || c === "health")) finding.severity = "risk";
    out.push(finding);
  }

  // VT-AI-002: text about people turned into embeddings (RAG, semantic search, memory)
  const EMBED = /embeddings\.create|\.embed(Query|Documents|Content|dings|Many)?\s*\(|createEmbeddings?\b|OpenAIEmbeddings|CohereEmbeddings|BedrockEmbeddings|VertexAIEmbeddings|HuggingFaceEmbeddings|GoogleGenerativeAIEmbeddings|OllamaEmbeddings|\b\w+Embeddings\s*\(|SentenceTransformer\(|\.(from_documents|fromDocuments|add_documents|addDocuments|add_texts|addTexts)\s*\(/;
  const vectorStores = vendors.filter((v) => v.category === "vector").map((v) => v.name);
  const CHATTY = /chat_?history|conversation|\bmessages?\b|memory|transcript|user_?input|user_?message|uploaded|upload/i;
  // Stored, not only computed: embedding a user's question to search a knowledge base keeps nothing (that call is VT-AI-001).
  const STORE_VEC = /\.(upsert|add|add_documents|addDocuments|add_texts|addTexts|from_documents|fromDocuments|from_texts|fromTexts|insert|insertMany|upsertMany|index_documents)\s*\(|\.points\.upsert|data\.insert/;
  const embedAt = code.filter((x) => !isTestFile(x.path) && (handlesPeople(x.text) || (CHATTY.test(x.text) && !/knowledge|faq|product|catalog|(^|\/)docs?\//i.test(x.path))) && STORE_VEC.test(x.text)).map((x) => ({ x, i: firstLine(x, EMBED) })).find((y) => y.i > -1);
  embedPeople = Boolean(embedAt);
  if (embedAt) out.push(f("VT-AI-002", embedAt.x.path, embedAt.i + 1, `Text about people is embedded${vectorStores.length ? ` and stored in ${vectorStores.join(", ")}` : ""}`));

  // VT-FONT-001: third-party requests in pages
  for (const v of vendors.filter((v) => v.category === "fonts" || v.category === "tracking")) {
    const e = v.evidence.find((x) => !x.how.startsWith("package ")) || v.evidence[0];
    out.push(f("VT-FONT-001", e.file, e.line, v.name));
  }

  // VT-VEN-001 / VT-VEN-002
  for (const v of vendors.filter((v) => !["fonts", "tracking"].includes(v.category))) {
    // `vendor` lets the app match a finding to the DPA decision recorded for that vendor.
    // A vector store that only holds documentation or a knowledge base receives no personal data.
    if (v.category === "vector" && !embedPeople && !v.evidence.some((e) => handlesPeople(files.find((x) => x.path === e.file)?.text ?? ""))) continue;
    if (v.transfer === "check" && v.category !== "ai") out.push({ ...f("VT-VEN-001", inCode(v).file, inCode(v).line, `${v.name} – ${v.country}`), vendor: v.id });
    if (existingVendorIds && !existingVendorIds.has(v.id)) out.push({ ...f("VT-VEN-002", v.evidence[0].file, v.evidence[0].line, v.name), vendor: v.id });
  }

  // VT-DSR-001: account deletion
  const personal = tables.some((t) => t.personal) || vendors.some((v) => v.category === "auth" || v.id === "supabase");
  const DELETE = /deleteUser|delete_user|deleteAccount|delete_account|delete-account|removeAccount|auth\.admin\.deleteUser|slet[\w-]*konto|sletKonto|deleteMe/i;
  // A delete path in the framework's own words (a delete view, a DELETE route, a destroy action, Devise
  // :registerable) counts when it is about a person or their account – not a product or a post.
  const DELETE_ROUTE = /\b\w*DeleteView\b|@DeleteMapping\s*\(|\[HttpDelete|\bMapDelete\s*\(|Route::delete\s*\(|\b(router|r|app|api|group|g|e|mux|v1|users?)\.(DELETE|Delete|delete)\s*\(\s*["'`]|\bdef\s+(delete|destroy)_?\w*\s*\(?|:registerable\b|\b(DeleteAction|DeleteBulkAction)::make\b/;
  const ACCOUNTISH = /(user|account|patient|customer|client|member|profile|employee|student|person|subscriber)|(^|[^a-z])me([^a-z]|$)/i;
  const NOT_PERSON = /appointment|booking|reservation|review|comment|post|session|permission|logout|location|schedule|organi[sz]ation|speciality|specialty|order|item|product|image|document|message|override|category|tag|status|department/i;
  // What a delete route is about: its path and the name of the method or view below it – plus the controller's file name
  // for a route like "/{id}" (only the names, not the method body: patientService.delete… says nothing about the route).
  const deletesPeople = (x) => DELETE_ROUTE.test(x.text) && x.lines.some((l, i) => {
    if (!DELETE_ROUTE.test(l) || isComment(l)) return false;
    if (/:registerable\b/.test(l)) return true;
    const names = [...l.matchAll(/["'`]([^"'`]*)["'`]/g)].map((m) => m[1]).join(" ") + " " + (x.lines.slice(i, i + 3).join(" ").match(/\b(?:def|function|func|public|private|async)?\s*([A-Za-z_]\w*)\s*\((?![^)]*=>)/g) || []).join(" ");
    const file = x.path.split("/").pop().replace(/\.\w+$/, "");
    return (ACCOUNTISH.test(names) || ACCOUNTISH.test(file)) && !NOT_PERSON.test(names) && !NOT_PERSON.test(file);
  });
  // Without user accounts (no sign-in provider, no users or accounts table, no password column) there is no account to delete.
  const hasAccounts = vendors.some((v) => v.category === "auth") || tables.some((t) => /^(.*_)?(users?|accounts?|profiles?|members?|customers?|patients?|auth_user)$/.test(t.name) || (t.columns ?? []).some((c) => /password/i.test(String(c))))
    || code.some((x) => /\.auth\.(signUp|signInWith\w+|getUser|admin)|devise\b|AbstractUser|UserManager<|IdentityUser|django\.contrib\.auth|passport\.|next-auth|@auth\/core|has_secure_password|Auth::(attempt|user)|login_user\(|flask_login|SecurityFilterChain|UserDetails/.test(x.text));
  if (personal && hasAccounts && !code.some((x) => DELETE.test(x.text) || deletesPeople(x))) out.push(f("VT-DSR-001", "", 0, "No function found that deletes a user and their data"));
  // VT-DSR-003: the deletion exists – does it reach the vendors that keep a copy of the person?
  const erasure = erasureMap(files, vendors);
  const missed = erasure.filter((e) => !e.reached);
  if (erasure.length && erasure.deletePath && missed.length)
    out.push(f("VT-DSR-003", erasure.deletePath.file, erasure.deletePath.line, `Not deleted at: ${missed.map((e) => `${e.name} (${e.keeps})`).join(", ")}`));

  // VT-AIACT-001: generative AI in the product (AI Act art. 50 transparency)
  const ai = vendors.filter((v) => v.category === "ai");
  const genAt = code.filter((x) => !isTestFile(x.path)).map((x) => ({ x, i: firstLine(x, GEN) })).find((y) => y.i > -1);
  if (ai.length && genAt) out.push(f("VT-AIACT-001", genAt.x.path, genAt.i + 1, `${ai.map((v) => v.name).join(", ")} generates content for users`));
  const EXPORT = /export_?(user|account|my|personal)?_?data|exportMyData|downloadMyData|download_my_data|data_?export|getMyData|get_my_data|takeout|gdpr_?export|portability|exportAccount/i;
  // Access also counts: a "/me" endpoint returning the user's own data, or a CSV/JSON export of people's records.
  const ACCESS = /["'`]\/?(api\/)?(v\d+\/)?(users?\/|accounts?\/|profiles?\/|auth\/)?me["'`?]|\bto_csv\b|csv\.writer|ExportCsv|exportToCsv|export_csv|\.csv["'`]/i;
  const givesAccess = (x) => ACCESS.test(x.text) && x.lines.some((l, i) => { if (!ACCESS.test(l) || isComment(l)) return false; const w = x.lines.slice(Math.max(0, i - 3), i + 4).join(" ") + " " + x.path; return ACCOUNTISH.test(w) && !NOT_PERSON.test(x.path.split("/").pop()); });
  if (personal && hasAccounts && !code.some((x) => EXPORT.test(x.text) || givesAccess(x))) out.push(f("VT-DSR-002", "", 0, "No function found that gives users their data (access or export)"));

  // De-duplicate identical rule+file+line
  const seen = new Set();
  return out.filter((x) => { const k = `${x.rule}|${x.file}|${x.line}|${x.detail}`; if (seen.has(k)) return false; seen.add(k); return true; });
}

export { isClientFile };

/**
 * Vendors that keep their own copy of a person (customer, contact, profile, files), and the calls that delete it.
 * Only vendors found in the code count. `deletePath` is where the account deletion is, if there is one.
 */
const ERASE = {
  stripe: ["customer", /customers\.(del|delete)\b|Customer\.delete|Customer::delete|\/v1\/customers\/[^"'`]*["'`][\s\S]{0,60}DELETE/i],
  paypal: ["vault and payer data", /vault[\s\S]{0,40}delete|payment-tokens\/[^"'`]*["'`][\s\S]{0,60}DELETE/i],
  resend: ["contact", /contacts\.(remove|delete)\b/, /contacts\.create|audienceId|audiences\./],
  mailchimp: ["list member", /deleteListMember|members\/[^"'`]*["'`][\s\S]{0,80}DELETE|delete-permanent/i],
  brevo: ["contact", /deleteContact|contacts\/[^"'`]*["'`][\s\S]{0,80}DELETE/i, /createContact|\/v3\/contacts["'`]|listIds/i],
  klaviyo: ["profile", /deleteProfile|requestProfileDeletion|data-privacy-deletion-jobs/i],
  mailerlite: ["subscriber", /subscribers\.(delete|forget)|subscribers\/[^"'`]*\/forget/i],
  activecampaign: ["contact", /deleteContact|contacts\/[^"'`]*["'`][\s\S]{0,80}DELETE/i],
  posthog: ["person and events", /persons\/[^"'`]*["'`][\s\S]{0,80}DELETE|deletePerson|delete_person/i],
  mixpanel: ["profile and events", /gdpr\/(deletion|data-deletions)|data-deletions|people_delete|delete_user|\$delete/i],
  segment: ["profile", /regulations|suppress_with_delete|SUPPRESS_WITH_DELETE/i],
  hubspot: ["contact", /contacts\.(basicApi\.)?(archive|gdprDelete)|gdpr-delete/i],
  pipedrive: ["person", /deletePerson|persons\/[^"'`]*["'`][\s\S]{0,80}DELETE/i],
  clerk: ["user", /users\.deleteUser|clerkClient[\s\S]{0,40}deleteUser/i],
  auth0: ["user", /users\.delete\b|management[\s\S]{0,60}deleteUser/i],
  cloudinary: ["uploaded files", /uploader\.destroy|delete_resources|deleteResources/i],
  uploadthing: ["uploaded files", /deleteFiles/i],
  customerio: ["profile", /\bcio\.(destroy|suppress)\b|customers\/[^"'`]*["'`][\s\S]{0,80}DELETE|\/suppress\b/i],
  intercom: ["contact", /contacts\.(delete|archive|deleteContact)\b|deleteContact|user_delete_requests|contacts\/[^"'`]*["'`][\s\S]{0,80}DELETE/i, /contacts\.(create|update|createContact)|createContact|api\.intercom\.io\/contacts/i],
  workos: ["user", /userManagement\.deleteUser|user_management\.delete_user/i],
  stytch: ["user", /users\.delete\b/i],
  pinecone: ["embeddings", /\.(deleteOne|deleteMany|deleteAll)\s*\(|index[\s\S]{0,40}\.delete\s*\(/i],
  qdrant: ["embeddings", /\.delete\s*\(\s*["'`]?\w*["'`]?\s*,?\s*\{[\s\S]{0,40}(points|filter)|delete_points|\.points\.delete/i],
  weaviate: ["embeddings", /deleteById|deleteMany|\.data\.deleter|data\.delete/i],
  langfuse: ["traces with prompts and answers", /traces?\.delete|deleteTraces?|\/api\/public\/traces[\s\S]{0,60}DELETE/i],
};
export function erasureMap(files, vendors) {
  // Example code in files marked "veritrail-ignore-file VT-…: reason" proves nothing about the real deletion.
  const code = files.filter((x) => CODE.test(x.path) && !isTestFile(x.path) && !/veritrail-ignore-file\s+VT-/.test(x.text.slice(0, 500)));
  const DEL = /deleteUser|delete_user|deleteAccount|delete_account|delete-account|removeAccount|auth\.admin\.deleteUser|slet[\w-]*konto|sletKonto|deleteMe/i;
  const at = code.map((x) => ({ x, i: firstLine(x, DEL) })).find((y) => y.i > -1);
  // Some vendors only keep a person when the code puts one there (Resend sends mail; contacts are optional).
  const list = vendors.filter((v) => ERASE[v.id] && v.evidence.length && (!ERASE[v.id][2] || code.some((x) => ERASE[v.id][2].test(x.text)))).map((v) => {
    const [keeps, re] = ERASE[v.id];
    const hit = code.map((x) => ({ x, i: x.lines.findIndex((l) => re.test(l)) })).find((y) => y.i > -1) || (code.some((x) => re.test(x.text)) ? { x: code.find((x) => re.test(x.text)), i: 0 } : null);
    return { vendor: v.id, name: v.name, keeps, reached: Boolean(hit), evidence: hit ? `${hit.x.path}:${hit.i + 1}` : null };
  });
  list.deletePath = at ? { file: at.x.path, line: at.i + 1 } : null;
  return list;
}
