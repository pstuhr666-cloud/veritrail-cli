// scan --upload: what is sent, where, and how failures read. No network: fetch is replaced.
import { test } from "node:test";
import assert from "node:assert/strict";
import { apiBase, detectCi, detectGit, projectName, upload, uploadBody } from "../lib/upload.js";
import { scanFiles } from "../src/scan.js";
import { toFile } from "../src/files.js";

const TOKEN = "vt_pat_" + "a".repeat(43);
const result = scanFiles([toFile("supabase/migrations/001.sql", "create table profiles (id uuid primary key, email text, phone text);")].filter(Boolean), { name: "demo" });

test("upload body: only the result fields Veritrail stores, never file contents", () => {
  const b = uploadBody({ ...result, extra: "x" }, { project: "acme", commit: null, branch: "main", ci: "jenkins" });
  assert.deepEqual(Object.keys(b), ["project", "commit", "branch", "ci", "result"]);
  assert.deepEqual(Object.keys(b.result).sort(), ["accounts", "activities", "builtWith", "erasure", "files", "findings", "flows", "ignoreProblems", "processing", "suppressed", "system", "uploads", "vendors", "version", "yaml"]);
  assert.ok(!JSON.stringify(b).includes("primary key"), "no source code in the body");
});

test("CI and git are read from each CI's variables", () => {
  assert.equal(detectCi({ BITBUCKET_BUILD_NUMBER: "7" }), "bitbucket");
  assert.equal(detectCi({ TF_BUILD: "True" }), "azure-devops");
  assert.equal(detectCi({ JENKINS_URL: "http://ci" }), "jenkins");
  assert.equal(detectCi({ GITHUB_ACTIONS: "true" }), "github-actions");
  assert.equal(detectCi({}), "local");
  const sha = "ABCDEF0123456789abcdef0123456789abcdef01";
  assert.deepEqual(detectGit("/nonexistent", { BITBUCKET_COMMIT: sha, BITBUCKET_BRANCH: "main" }), { commit: sha.toLowerCase(), branch: "main" });
  assert.deepEqual(detectGit("/nonexistent", { BUILD_SOURCEVERSION: "not-a-sha" }).commit, null);
});

test("API address: https, or http only on this machine", () => {
  assert.equal(apiBase({}), "https://app.veritrail.eu");
  assert.equal(apiBase({ VERITRAIL_API_URL: "http://localhost:3107/" }), "http://localhost:3107");
  assert.throws(() => apiBase({ VERITRAIL_API_URL: "http://evil.example" }), /https/);
});

test("upload: sends the body with the token as a bearer header", async () => {
  let seen;
  const fetchImpl = async (url, init) => { seen = { url, init }; return new Response(JSON.stringify({ created: true, project: { url: "https://app/x" } }), { status: 201 }); };
  const body = uploadBody(result, { project: "acme", commit: null, branch: null, ci: "local" });
  const res = await upload(body, { token: TOKEN, base: "https://app.veritrail.eu", fetchImpl });
  assert.equal(res.created, true);
  assert.equal(seen.url, "https://app.veritrail.eu/api/v1/scans");
  assert.equal(seen.init.headers.authorization, `Bearer ${TOKEN}`);
  assert.deepEqual(JSON.parse(seen.init.body), JSON.parse(JSON.stringify(body)));
});

test("upload: missing or malformed token and refusals give a clear message", async () => {
  const body = uploadBody(result, { project: "acme", commit: null, branch: null, ci: "local" });
  await assert.rejects(upload(body, { token: undefined, base: "https://x" }), /VERITRAIL_TOKEN/);
  await assert.rejects(upload(body, { token: "ghp_123", base: "https://x" }), /does not look like/);
  const refuse = async () => new Response(JSON.stringify({ error: { code: "invalid", message: "result.files must be a whole number" } }), { status: 422 });
  await assert.rejects(upload(body, { token: TOKEN, base: "https://x", fetchImpl: refuse }), /422 invalid\): result\.files/);
  const down = async () => { throw Object.assign(new TypeError("fetch failed"), { cause: { code: "ECONNREFUSED" } }); };
  await assert.rejects(upload(body, { token: TOKEN, base: "https://x", fetchImpl: down }), /Could not reach https:\/\/x \(ECONNREFUSED\)/);
});

test("project names from CI variables become names Veritrail accepts", () => {
  assert.equal(projectName("My Repo"), "My-Repo");
  assert.equal(projectName("cli:team/api"), "team/api");
  assert.equal(projectName("  ../x  "), "x");
  assert.equal(projectName("0b6c7a52-6f1e-4a3e-9d55-2f1c8e9b1a00"), "0b6c7a52-6f1e-4a3e-9d55-2f1c8e9b1a00");
  assert.equal(projectName(""), "");
});
