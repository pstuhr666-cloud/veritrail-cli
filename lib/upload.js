import { execFileSync } from "node:child_process";

// "scan --upload": sends the result of a scan (never the code) to a Veritrail CLI project, so monitoring, notifications
// and proofs work for code that is not on GitHub or GitLab – Bitbucket, Azure DevOps, Jenkins, or no repository.
// What is sent: findings (rule, title, file path and line), the data map (vendors, tables with personal data,
// uploads, and the way personal data takes: file, line and name per step) and privacy.yaml. The token is read from VERITRAIL_TOKEN only, never from a flag.

export const DEFAULT_API = "https://app.veritrail.eu";

/** The CI the scan runs in, from the variables each CI sets. */
export function detectCi(env = process.env) {
  if (env.GITHUB_ACTIONS) return "github-actions";
  if (env.GITLAB_CI) return "gitlab";
  if (env.BITBUCKET_BUILD_NUMBER) return "bitbucket";
  if (env.TF_BUILD) return "azure-devops";
  if (env.JENKINS_URL) return "jenkins";
  if (env.CIRCLECI) return "circleci";
  if (env.CI) return "ci";
  return "local";
}

function git(root, args) {
  try { return execFileSync("git", args, { cwd: root, stdio: ["ignore", "pipe", "ignore"], timeout: 5000 }).toString().trim() || null; } catch { return null; }
}

/** Commit and branch: from the CI's variables first, then from git in the scanned folder. Null when neither knows. */
export function detectGit(root, env = process.env) {
  const sha = [env.GITHUB_SHA, env.CI_COMMIT_SHA, env.BITBUCKET_COMMIT, env.BUILD_SOURCEVERSION, env.GIT_COMMIT].find((x) => x && /^[0-9a-f]{40}$/i.test(x)) ?? git(root, ["rev-parse", "HEAD"]);
  const branch = env.GITHUB_HEAD_REF || env.GITHUB_REF_NAME || env.CI_COMMIT_REF_NAME || env.BITBUCKET_BRANCH || env.BUILD_SOURCEBRANCHNAME || env.BRANCH_NAME || env.GIT_BRANCH
    || git(root, ["rev-parse", "--abbrev-ref", "HEAD"]);
  return { commit: sha && /^[0-9a-f]{40}$/i.test(sha) ? sha.toLowerCase() : null, branch: branch && branch !== "HEAD" ? branch.slice(0, 200) : null };
}

/**
 * A CLI project name Veritrail accepts (letters, digits, . _ - /, at most 100), from whatever the CI calls the repository:
 * "My Repo" → "My-Repo". A project id (uuid) passes unchanged.
 */
export function projectName(raw) {
  return String(raw).trim().replace(/^cli:/, "").replace(/[^A-Za-z0-9._/-]+/g, "-").replace(/^[^A-Za-z0-9]+/, "").slice(0, 100).replace(/-+$/, "");
}

/** The request body: only the parts of the result Veritrail stores. */
export function uploadBody(r, { project, commit, branch, ci }) {
  const { version, system, builtWith, files, findings, yaml, activities, vendors, processing, uploads, accounts, suppressed, ignoreProblems, erasure, flows } = r;
  return { project, commit, branch, ci, result: { version, system, builtWith, files, findings, yaml, activities, vendors, processing, uploads, accounts, suppressed, ignoreProblems, erasure, flows } };
}

/** The API's base URL. https only, except for a Veritrail running on this machine (development). */
export function apiBase(env = process.env) {
  const raw = (env.VERITRAIL_API_URL || DEFAULT_API).replace(/\/+$/, "");
  let u;
  try { u = new URL(raw); } catch { throw new Error(`VERITRAIL_API_URL is not a URL: ${raw}`); }
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(u.hostname);
  if (u.protocol !== "https:" && !(local && u.protocol === "http:")) throw new Error("VERITRAIL_API_URL must use https://");
  return raw;
}

/** Sends the scan. Resolves to the API's answer; throws an Error with a message meant for the person running the CLI. */
export async function upload(body, { token, base, fetchImpl = fetch }) {
  if (!token) throw new Error("No token. Set VERITRAIL_TOKEN to an API token from the Veritrail app (Settings → API and AI connection). Store it as a secret in your CI, never in the repository.");
  if (!/^vt_pat_[A-Za-z0-9_-]{20,}$/.test(token)) throw new Error("VERITRAIL_TOKEN does not look like a Veritrail API token (vt_pat_…).");
  let res;
  try {
    res = await fetchImpl(`${base}/api/v1/scans`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}`, "user-agent": `veritrail-cli/${body.result.version}` },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(30_000),
    });
  } catch (e) {
    throw new Error(`Could not reach ${base} (${e?.cause?.code ?? e?.name ?? "network error"}).`);
  }
  let data = null;
  try { data = await res.json(); } catch { /* not JSON */ }
  if (!res.ok) {
    const msg = data?.error?.message ?? `HTTP ${res.status}`;
    throw new Error(`Veritrail refused the upload (${res.status}${data?.error?.code ? ` ${data.error.code}` : ""}): ${msg}`);
  }
  return data;
}
