// False alarms and noise found in the December 2026 precision review (groups A–L), each next to the real finding
// it must not lose. Run: node --test test/*.test.js
import { test } from "node:test";
import assert from "node:assert/strict";
import { scanFiles } from "../src/scan.js";
import { toFile } from "../src/files.js";

const scan = (files) => scanFiles(Object.entries(files).map(([p, t]) => toFile(p, t)), { human: new Map(), vendorIds: null, ignores: [], customVendors: [] }).findings;
const of = (findings, rule) => findings.filter((x) => x.rule === rule);
const pkg = (deps) => JSON.stringify({ name: "t", dependencies: deps });

test("A/J: AI provider – no finding from an env example alone, info without personal data, warn with it", () => {
  assert.equal(of(scan({ ".env.example": "GEMINI_API_KEY=\n" }), "VT-AI-001").length, 0);
  const puzzle = scan({ "package.json": pkg({ "@google/genai": "1" }), "src/puzzle.ts": 'import { GoogleGenAI } from "@google/genai";\nconst ai = new GoogleGenAI({});\n// make a crossword for the user\nexport const words = await ai.models.generateContent({ contents: `List 10 words, user-friendly` });\n' });
  assert.equal(of(puzzle, "VT-AI-001")[0].severity, "info");
  const chat = scan({ "package.json": pkg({ "@google/genai": "1" }), "src/chat.ts": 'import { GoogleGenAI } from "@google/genai";\nexport async function POST(req) { const { message } = await req.json();\n  return new GoogleGenAI({}).models.generateContent({ contents: message }); }\n' });
  assert.equal(of(chat, "VT-AI-001")[0].severity, "warn");
});

test("B: the same region twice in one file is one finding", () => {
  const r = of(scan({ "src/render.ts": "const REGION = process.env.R || 'us-east-1';\nconst URL = 'https://bucket.s3.us-east-1.amazonaws.com/x';\nexport const save = (user) => db.insert(user.email);\n" }), "VT-REG-001");
  assert.equal(r.length, 1);
  assert.equal(r[0].severity, "warn");
});

test("C: a committed .env with template values is not a leak; real values still are", () => {
  assert.equal(of(scan({ ".env.local": "CLIENT_EMAIL=yourclientemail\nPRIVATE_KEY=yourprivatekey\nAPI_SECRET=<your-secret>\n" }), "VT-SEC-001").length, 0);
  assert.equal(of(scan({ ".env.local": "API_SECRET=q8Zr2LpX9vNs4TmW\n" }), "VT-SEC-001").length, 1);
});

test("D: a sheet only counts when the code writing to it handles people", () => {
  const demo = 'const { google } = require("googleapis");\nsheets.spreadsheets.values.append({ requestBody: { values: [["Some value"]] } });\n';
  assert.equal(of(scan({ "sheet.js": demo }), "VT-SHEET-001").length, 0);
  const form = 'export default function h(req, res) { const { name, email } = req.body;\n sheets.spreadsheets.values.append({ requestBody: { values: [[name, email]] } }); }\n';
  assert.equal(of(scan({ "pages/api/sheet.js": form }), "VT-SHEET-001")[0].severity, "risk");
});

test("E: response bodies and error.name are not personal data in logs; request bodies and names are", () => {
  const ssr = "const body = await response.clone().text();\nconsole.error(new Error(`swallowed SSR error: ${body}`));\n// email\n";
  assert.equal(of(scan({ "src/server.ts": ssr }), "VT-LOG-001").length, 0);
  const err = "// email\nconsole.warn(JSON.stringify({ event: 'x', ...(e instanceof Error ? { name: e.name, message: e.message } : {}) }));\n";
  assert.equal(of(scan({ "src/http.ts": err }), "VT-LOG-001").length, 0);
  const real = "export function h(req) { const body = req.body;\n console.log(body); }\n";
  assert.equal(of(scan({ "src/api.ts": real }), "VT-LOG-001").length, 1);
  const form = "const { name, message } = req.body;\nconsole.log(name, message);\n";
  assert.equal(of(scan({ "pages/api/f.js": form }), "VT-LOG-001").length, 1);
});

test("F/L: public buckets – site media is fine, pictures are a warning, documents a risk", () => {
  const b = (name) => of(scan({ "supabase/migrations/1.sql": `insert into storage.buckets (id, name, public) values ('${name}', '${name}', true);\n` }), "VT-BUCKET-001");
  assert.equal(b("site-media").length, 0);
  assert.equal(b("profile-pictures")[0].severity, "warn");
  assert.equal(b("avatars")[0].severity, "warn");
  assert.equal(b("user-documents")[0].severity, "risk");
});

test("G: seed data on test domains is not real-looking personal data", () => {
  const seed = (dom) => `insert into users (email) values ${["alva", "ella", "liam", "saga"].map((n) => `('${n}@${dom}')`).join(", ")};\n`;
  assert.equal(of(scan({ "supabase/seed.sql": seed("test.se") }), "VT-PII-001").length, 0);
  assert.equal(of(scan({ "supabase/seed.sql": seed("gmail.com") }), "VT-PII-001").length, 1);
});

test("H: one finding per storage key and one location finding per project", () => {
  const store = 'localStorage.setItem("app_user", JSON.stringify(user));\nlocalStorage.setItem("app_user", JSON.stringify(newUser));\n';
  assert.equal(of(scan({ "src/auth.tsx": store }), "VT-STORE-001").length, 1);
  const loc = of(scan({ "a.tsx": "import * as Location from 'expo-location';\n", "b.tsx": "import * as Location from 'expo-location';\n", "c.tsx": "import * as Location from 'expo-location';\n" }), "VT-LOC-001");
  assert.equal(loc.length, 1);
  assert.equal(loc[0].places.length, 3);
});

test("I: a type import is weaker evidence than code that uses the vendor", () => {
  const r = of(scan({ "package.json": pkg({ "@supabase/supabase-js": "2" }), "app/login.tsx": 'import type { Provider } from "@supabase/supabase-js";\n', "lib/db.ts": 'import { createClient } from "@supabase/supabase-js";\n' }), "VT-VEN-001");
  assert.equal(r[0].file, "lib/db.ts");
});

test("K: rows deleted with the account have a deletion rule (info, not a warning)", () => {
  const r = of(scan({ "supabase/migrations/1.sql": "create table profiles (id uuid references auth.users(id) on delete cascade, email text);\nalter table profiles enable row level security;\n" }), "VT-RET-001");
  assert.equal(r[0].severity, "info");
  const loose = of(scan({ "supabase/migrations/1.sql": "create table leads (id uuid primary key, email text);\nalter table leads enable row level security;\n" }), "VT-RET-001");
  assert.equal(loose[0].severity, "warn");
});

test("L: public profiles are a warning; contact details readable by anyone stay a risk", () => {
  const t = (cols) => of(scan({ "supabase/migrations/1.sql": `create table profiles (id uuid primary key, ${cols});\nalter table profiles enable row level security;\ncreate policy "read" on profiles for select using (true);\n` }), "VT-RLS-003");
  assert.equal(t("username text, display_name text, bio text")[0].severity, "warn");
  assert.equal(t("username text, email text")[0].severity, "risk");
});

test("logging: optional chaining reads like a plain dot, and masked values are not personal data in the log", () => {
  const log = (call) => of(scan({ "src/a.ts": `// email\nexport function a(user, err, session, row) {\n  ${call}\n}\n` }), "VT-LOG-001");
  for (const quiet of ["console.error(err?.name)", "console.error(err!.name)", "console.error('x', { name: err?.name, code: err?.code })", "console.log(user?.id)", "console.log(session?.user?.id)", "console.log(mask(user))", "console.log(redact(user.email))", "console.log(maskEmail(String(user.email)))", "logger.info(utils.anonymize(user))", "console.log(`new ${maskEmail(user.email)}`)"]) assert.equal(log(quiet).length, 0, quiet);
  for (const real of ["console.log(user?.email)", "console.log(user!.email)", "console.log(session?.user)", "console.log(session?.user?.email)", "console.log(`new ${user?.email}`)", "console.log(mask(user.phone), user.email)", "console.log(unmask(user.email))", "console.log(demask(user.email))", "console.log(user)", "console.log(user?.name)"]) assert.equal(log(real).length, 1, real);
});
