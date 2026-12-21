import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import path from "node:path";

const SKIP_DIRS = new Set(["node_modules", ".git", ".next", ".next.nosync", "dist", "build", "out", "coverage", ".vercel", ".turbo", ".cache", "vendor", "__pycache__", ".venv", "venv", ".data", "target", "obj", ".gradle"]);
const TEXT_EXT = new Set([".js", ".jsx", ".mjs", ".cjs", ".ts", ".tsx", ".vue", ".svelte", ".astro", ".html", ".py", ".sql", ".json", ".toml", ".yaml", ".yml", ".env", ".example", ".md", ".prisma", ".rb", ".php", ".go", ".sh", ".csv",
  ".java", ".kt", ".kts", ".scala", ".cs", ".gradle", ".properties"]);
/** Dependency manifests of other languages that have no telling extension. */
const MANIFESTS = /^(requirements([-_.][\w.-]*)?\.(txt|in)|Pipfile|go\.mod|Gemfile|pom\.xml|packages\.config|Directory\.Packages\.props|[\w.-]+\.(cs|fs|vb)proj)$/;
const MAX_BYTES = 600_000;
/** A file that starts with this comment is skipped, e.g. a vendored copy of the rules themselves. */
// A bare "veritrail-ignore-file" skips the file. With rule IDs and a reason it is a decision: the file is read and
// its findings are listed under Ignored (see suppress.js).
const IGNORE_MARK = /veritrail-ignore-file(?!\s+VT-)/;

/** Lists the files to scan. Uses git when available, so ignored files (.env.local, build output) are never read. */
export function listFiles(root) {
  let files = null;
  if (existsSync(path.join(root, ".git"))) {
    try {
      files = execFileSync("git", ["ls-files", "-co", "--exclude-standard", "-z"], { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 })
        .split("\0").filter(Boolean);
    } catch { files = null; }
  }
  if (!files) {
    const ignored = gitignore(root);
    files = walk(root, "").filter((f) => !ignored(f));
  }
  return filterPaths(files);
}

/** Keeps the paths worth scanning: source, config and SQL; never dependencies, build output or lockfiles. */
export function filterPaths(files) {
  return files.filter((f) => {
    const parts = f.split("/");
    if (parts.some((p) => SKIP_DIRS.has(p))) return false;
    const base = parts[parts.length - 1];
    if (/^(package-lock\.json|yarn\.lock|pnpm-lock\.yaml|bun\.lockb)$/.test(base)) return false;
    const ext = path.extname(base).toLowerCase();
    return TEXT_EXT.has(ext) || /^\.env/.test(base) || base === "Dockerfile" || base === ".gitignore" || MANIFESTS.test(base);
  });
}

/** Without git, honours the root .gitignore (simple globs), so local secrets like .env.local are not read. */
function gitignore(root) {
  let rules = [];
  try {
    rules = readFileSync(path.join(root, ".gitignore"), "utf8").split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith("#") && !l.startsWith("!"))
      .map((l) => {
        const anchored = l.startsWith("/"), dir = l.endsWith("/");
        const g = l.replace(/^\//, "").replace(/\/$/, "").replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*\*/g, "\u0000").replace(/\*/g, "[^/]*").replace(/\?/g, "[^/]").replace(/\u0000/g, ".*");
        return new RegExp(`${anchored || g.includes("/") ? "^" : "(^|/)"}${g}${dir ? "/" : "($|/)"}`);
      });
  } catch { /* no .gitignore */ }
  return (f) => rules.some((re) => re.test(f));
}

function walk(root, rel) {
  const out = [];
  // Sorted, so the same code gives the same privacy.yaml on every machine (file systems list folders in different orders).
  for (const name of readdirSync(path.join(root, rel)).sort()) {
    if (SKIP_DIRS.has(name)) continue;
    const r = rel ? `${rel}/${name}` : name;
    const st = statSync(path.join(root, r));
    if (st.isDirectory()) out.push(...walk(root, r));
    else out.push(r);
  }
  return out;
}

/** Minified or bundled JavaScript/CSS (e.g. a vendored editor): not written by people, and very long lines are slow to scan. */
const isMinified = (p, text) => /\.min\.(m?js|css)$/.test(p) || (/\.(m?js|cjs|css)$/.test(p) && /[^\n]{5000}/.test(text));

/** Generated data (a bundled JSON, an inlined SVG, a data URL): no person writes a line this long. */
const MAX_LINE_SKIP = 20_000;
/** Longer lines are cut to this length, so every rule's regexes run on bounded input and a scan always finishes. */
const MAX_LINE = 4_000;

/** Turns in-memory text into the scanner's file shape. Large, binary, minified and generated files are skipped. */
export function toFile(p, text) {
  if (text.length > MAX_BYTES || text.includes("\u0000") || IGNORE_MARK.test(text.slice(0, 300)) || isMinified(p, text)) return null;
  let lines = text.split(/\r?\n/);
  if (!lines.some((l) => l.length > MAX_LINE)) return { path: p, text, lines };
  if (lines.some((l) => l.length > MAX_LINE_SKIP)) return null;
  lines = lines.map((l) => (l.length > MAX_LINE ? l.slice(0, MAX_LINE) : l));
  return { path: p, text: lines.join("\n"), lines };
}

/** Reads all files once. Returns [{ path, text, lines }]. Large and binary files are skipped. */
export function readFiles(root, files) {
  const out = [];
  for (const f of files) {
    try {
      const st = statSync(path.join(root, f));
      if (st.size > MAX_BYTES) continue;
      const file = toFile(f, readFileSync(path.join(root, f), "utf8"));
      if (file) out.push(file);
    } catch { /* unreadable: skip */ }
  }
  return out;
}

/** Development and test configuration: not what runs in production for the client. */
export const isDevConfig = (p) => /(^|\/)\.env\.(development|dev|test|testing|ci|e2e)(\.local)?$/i.test(p)
  || /(^|\/)docker-compose\.(dev|development|test|ci|local)\.ya?ml$/i.test(p) || /(^|\/)config\/(development|test)\.[a-z]+$/i.test(p);
export const isClientFile = (p) => /(^|\/)(app|pages|components|src\/app|src\/components|src\/pages|public)\//.test(p) && !/(^|\/)(api|server|actions?)(\/|\.)/.test(p) && !/route\.(t|j)s$/.test(p);
// Test files in every supported language: tests/, spec/, x.test.ts, x_test.go, test_x.py, XTest.java, XTests.cs, x_spec.rb.
export const isTestFile = (p) => /(^|\/)(__tests__|__mocks__|mocks?|tests?|fixtures?|seed|eksempler|examples?|\.storybook|stories)\//i.test(p) || /\.(test|spec|stories|story)\./.test(p) || /\.d\.(m|c)?ts$/.test(p) || /seed/i.test(p)
  || /(_test\.(go|py)|(^|\/)test_\w+\.py|_spec\.rb|Tests?\.(java|kt|cs))$/.test(p) || /(^|\/)spec\/.+\.rb$/.test(p);
