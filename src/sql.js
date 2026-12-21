import { classifyField, isPersonObject } from "./pii.js";
import { parseModels } from "./models.js";

// Reads SQL migrations: tables, columns, Row Level Security and retention jobs.

const ident = (s) => s.replace(/["`]/g, "").split(".").pop().toLowerCase();

export function parseSql(files) {
  const tables = new Map();
  const rls = new Map(); // table → "file:line" of the statement that turns RLS on
  const deletes = [];
  const openRead = new Set();
  const publicBuckets = [];
  for (const f of files.filter((x) => x.path.endsWith(".sql"))) {
    const t = f.text;
    const re = /create\s+table\s+(?:if\s+not\s+exists\s+)?([\w."]+)\s*\(/gi;
    let m;
    while ((m = re.exec(t))) {
      const name = ident(m[1]);
      let depth = 1, i = re.lastIndex;
      while (i < t.length && depth > 0) { if (t[i] === "(") depth++; else if (t[i] === ")") depth--; i++; }
      const body = t.slice(re.lastIndex, i - 1).replace(/--[^\n]*/g, "").replace(/\/\*[\s\S]*?\*\//g, "");
      const columns = splitTop(body).map((c) => c.trim()).filter((c) => c && !/^(primary|unique|constraint|foreign|check|exclude)\b/i.test(c))
        .map((c) => ident(c.split(/\s+/)[0]));
      const line = t.slice(0, m.index).split("\n").length;
      const schema = (m[1].includes(".") ? m[1].split(".")[0] : "public").replace(/"/g, "").toLowerCase();
      // Rows that belong to an account and go with it (references auth.users / users … on delete cascade).
      const cascadeUser = /references\s+(?:"?auth"?\.)?"?(users|accounts|profiles)"?\s*(\([^)]*\))?\s*(?:match\s+\w+\s+)?(?:on\s+update\s+\w+(\s+\w+)?\s+)?on\s+delete\s+cascade/i.test(body);
      tables.set(name, { name, schema, columns, file: f.path, line, cascadeUser });
    }
    for (const r of t.matchAll(/alter\s+table\s+(?:only\s+)?(?:if\s+exists\s+)?([\w."]+)\s+enable\s+row\s+level\s+security/gi)) if (!rls.has(ident(r[1]))) rls.set(ident(r[1]), `${f.path}:${t.slice(0, r.index).split("\n").length}`);
    for (const d of t.matchAll(/delete\s+from\s+([\w."]+)/gi)) deletes.push(ident(d[1]));
    for (const p of t.matchAll(/create\s+policy\s+[^;]*?\s+on\s+([\w."]+)\s+(?:as\s+\w+\s+)?(?:for\s+(select|all)\s+)?(?:to\s+[\w,\s]+?\s+)?using\s*\(\s*true\s*\)/gi)) openRead.add(ident(p[1]));
    for (const b of t.matchAll(/insert\s+into\s+storage\.buckets\s*\([^)]*\)\s*values\s*\(\s*'([\w-]+)'\s*,\s*'[\w-]+'\s*,\s*true/gi)) publicBuckets.push({ bucket: b[1], file: f.path, line: t.slice(0, b.index).split("\n").length });
    for (const c of t.matchAll(/cron\.schedule\s*\(([\s\S]*?)\)\s*;/gi)) for (const d of c[1].matchAll(/delete\s+from\s+([\w."]+)/gi)) deletes.push(ident(d[1]) + "#cron");
  }
  // Prisma models: model User { email String ... }
  for (const f of files.filter((x) => x.path.endsWith(".prisma"))) {
    for (const m of f.text.matchAll(/^\s*model\s+(\w+)\s*\{([\s\S]*?)^\s*\}/gm)) {
      const columns = m[2].split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("//") && !l.startsWith("@@")).map((l) => l.split(/\s+/)[0]);
      const map = m[2].match(/@@map\(\s*"([\w]+)"/);
      const name = (map ? map[1] : m[1]).toLowerCase();
      tables.set(name, { name, schema: "public", columns, file: f.path, line: f.text.slice(0, m.index).split("\n").length + 1, orm: "prisma" });
    }
  }
  // Drizzle tables: pgTable("users", { email: text("email") })
  for (const f of files.filter((x) => /\.(t|j)s$/.test(x.path) && /(pg|mysql|sqlite)Table\(/.test(x.text))) {
    for (const m of f.text.matchAll(/(?:pg|mysql|sqlite)Table\(\s*["'`](\w+)["'`]\s*,\s*\{([\s\S]*?)\}\s*[,)]/g)) {
      const columns = [...m[2].matchAll(/^\s*(\w+)\s*:/gm)].map((c) => c[1]);
      const name = m[1].toLowerCase();
      if (!tables.has(name)) tables.set(name, { name, schema: "public", columns, file: f.path, line: f.text.slice(0, m.index).split("\n").length, orm: "drizzle" });
    }
  }
  // Django, SQLAlchemy, Rails, JPA, Entity Framework and GORM models (see models.js).
  for (const t of parseModels(files)) if (!tables.has(t.name)) tables.set(t.name, t);
  const out = [];
  for (const tb of tables.values()) {
    let fields = tb.columns.map((c) => ({ column: c, pii: classifyField(c) })).filter((x) => x.pii);
    // A pivot or framework table (role_user, password_resets, sessions, jobs) is not its own record of people.
    const FRAMEWORK = /^(password_resets?|password_reset_tokens|sessions|failed_jobs|jobs|job_batches|cache|cache_locks|migrations|personal_access_tokens|oauth_\w+|telescope_\w+)$/;
    const onlyIds = tb.columns.every((c) => /^(id|uuid|\w+_id|created_at|updated_at|deleted_at)$/i.test(String(c).replace(/["`']/g, "")));
    const personTable = !FRAMEWORK.test(tb.name) && !onlyIds && (isPersonObject(tb.name) || /^(.*_)?(user|customer|patient|member|profile|applicant|employee|lead|contact|booking|candidate)s?$/.test(tb.name));
    // A business, place or money record (a hotel, a company account, a transaction): its name, phone, address and
    // coordinates belong to the business, not to a person.
    const BUSINESS = /^(.*_)?(hotels?|companies|company|organi[sz]ations?|accounts?|branches?|stores?|shops?|clinics?|salons?|venues?|rooms?|properties|property|products?|items?|categories|category|transactions?|incomes?|expenses?|invoices?|suppliers?|vendors?|departments?|specialit(y|ies)|services?)$/;
    if (FRAMEWORK.test(tb.name) || onlyIds) fields.length = 0;
    // Chats with an AI or between people: the text people write is personal data, whatever the column is called.
    const CONVERSATION = /^(.*_)?(messages?|chats?|chat_messages|chat_history|conversations?|threads?|prompts?|completions?|transcripts?|memories|memory)$/i;
    if (CONVERSATION.test(tb.name) && !onlyIds) {
      const text = tb.columns.find((c) => /^(content|message|text|body|prompt|response|answer|question|transcript|input|output|messages)$/i.test(String(c).replace(/["`']/g, "")));
      if (text && !fields.some((x) => x.column === text)) fields.push({ column: text, pii: { category: "conversation_text", special: false } });
    }
    else if (BUSINESS.test(tb.name) && !personTable) fields = fields.filter((x) => !["name", "address", "phone", "location"].includes(x.pii.category));
    // A bare "name" column only counts when the table is about people or holds other personal fields.
    if (!personTable && fields.every((x) => x.pii.category === "name")) fields = [];
    const financial = /^(.*_)?(transactions?|payments?|posteringer|bank_?lines?|statements?)$/.test(tb.name);
    if (financial && !fields.length) fields = [{ column: "(transaction lines)", pii: { category: "financial_records", special: false } }];
    out.push({ ...tb, openRead: false, rls: rls.has(tb.name), rlsSource: rls.get(tb.name) ?? null, personal: fields.length > 0 || personTable, fields,
      retentionJob: deletes.includes(tb.name + "#cron"), deletedSomewhere: deletes.includes(tb.name) });
  }
  for (const t of out) t.openRead = openRead.has(t.name);
  out.openRead = openRead;
  out.publicBuckets = publicBuckets;
  return out;
}

function splitTop(body) {
  const parts = []; let depth = 0, cur = "";
  for (const ch of body) {
    if (ch === "(") depth++;
    if (ch === ")") depth--;
    if (ch === "," && depth === 0) { parts.push(cur); cur = ""; } else cur += ch;
  }
  if (cur.trim()) parts.push(cur);
  return parts.map((p) => p.replace(/--.*$/gm, ""));
}
