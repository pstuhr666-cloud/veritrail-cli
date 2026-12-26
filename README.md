# veritrail-cli

Scan a code base for personal data flows and write `privacy.yaml` – the GDPR data map as code.
Made for apps built with AI tools (Lovable, Bolt, Cursor, Claude Code, Copilot) and by hand.

- **Runs locally.** Your code never leaves your machine. No account, no network calls – unless you add `--upload` (then only the findings and the data map are sent, see below).
- **No dependencies.** Node 20 or newer. The parser that reads JavaScript and TypeScript is part of the package (cut out of TypeScript, Apache-2.0).
- **Built for CI.** Exit code 1 when there are findings at or above `--fail-on`. JSON and SARIF output.
- **Deterministic.** Rule-based, no AI: the same commit gives the same findings. A few hundred files take well under a second.

```bash
npx veritrail-cli scan                 # scan this folder, print findings, write privacy.yaml
npx veritrail-cli scan ./my-app        # scan another folder
npx veritrail-cli scan --json          # findings as JSON
npx veritrail-cli scan --sarif out.sarif  # SARIF 2.1.0 for GitHub code scanning (--sarif - prints it)
npx veritrail-cli scan --no-write      # do not write privacy.yaml
npx veritrail-cli scan --fail-on warn  # fail the build on warnings too (default: risk; or never)
npx veritrail-cli scan --show-ignored  # list findings ignored with veritrail-ignore or in privacy.yaml
npx veritrail-cli scan --upload --project my-app  # send the result to a Veritrail CLI project (token in VERITRAIL_TOKEN)
npx veritrail-cli scan --upload --project my-app --dry-run  # print what --upload would send, send nothing
npx veritrail-cli check                # only what you changed since the last commit; writes nothing
npx veritrail-cli check --base main    # only what this branch adds
npx veritrail-cli explain VT-RLS-001   # why a rule matters and how to fix it
npx veritrail-cli rules                # all rules
```

```text
◆ Veritrail · scanning . (214 files)

✗ risk  VT-RLS-001   Table with personal data and no Row Level Security
        supabase/migrations/001_init.sql:3  Table profiles (email, name)
! warn  VT-VEN-001   Non-EU vendor without a verified transfer basis
        src/lib/db.ts:1  Supabase – US (EU region selectable)

Data map  4 processing activities · 5 vendors (Supabase, Stripe, Resend, OpenAI, Vercel)
Findings  1 risk · 3 warn · 2 info
✓ wrote privacy.yaml
```

Questions a senior developer asks first – permissions, noise, determinism, self-hosting, leaving – are answered in [For engineers: 10 straight answers](https://veritrail.eu/docs/engineers/).

## Check what your AI assistant writes

`check` compares the files on disk with the last commit and lists only the findings your changes add. Old findings, moved lines and renamed files are left out. It needs git, writes nothing in your project and makes no network calls. Exit code 1 when there is a new risk or warning (`--fail-on risk` for risks only), so it also works as a git pre-commit hook.

**Claude Code** – install the plugin:

```bash
claude plugin marketplace add pstuhr666-cloud/veritrail-cli
claude plugin install veritrail@veritrail
```

When Claude is about to finish, the plugin checks the code changed in the session, including what Claude has committed. New findings go back to Claude, which can fix them or tell you what needs a person. Each finding is mentioned once. If nothing is new, you see nothing.

**Cursor** (beta) – add `.cursor/hooks.json`:

```json
{
  "version": 1,
  "hooks": {
    "sessionStart": [{ "command": "npx --yes veritrail-cli@0.12 check --hook cursor", "timeout": 60 }],
    "stop": [{ "command": "npx --yes veritrail-cli@0.12 check --hook cursor", "timeout": 60 }]
  }
}
```

This follows Cursor's documented hook format. Cursor has had a bug on Windows where the message from a stop hook does not reach the assistant.

The check runs on your machine and sends nothing. Your AI tool itself still sends code to its own provider, as it does without Veritrail. To remember what has been said, it keeps one small file, `veritrail-check.json`, inside the `.git` folder.

## What it finds

- **Languages** – JavaScript/TypeScript, Python, Go, Ruby, PHP, Java/Kotlin and C#/.NET.
- **Database** – SQL migrations: tables with personal data, whether Row Level Security is on, policies that let everyone read (`using (true)`), and deletion jobs. Data models are also read from Prisma, Drizzle, Django, SQLAlchemy/SQLModel, Rails, JPA (`@Entity`), Entity Framework (`DbSet`) and GORM.
- **Personal data** – fields recognised by name in English, Danish, German and French: email, phone, name, address, national ID numbers, health, IP, location, financial data.
- **Vendors** – about 60 services (Supabase, Stripe, Vercel, OpenAI, Anthropic, Resend, Google Sheets, Google Calendar, Airtable, Sentry and more) found in manifests (`package.json`, `requirements.txt`/`pyproject.toml`, `go.mod`, `Gemfile`, `composer.json`, `pom.xml`/`build.gradle`, `.csproj`), imports, URLs, environment variable names and config files, with country and transfer basis.
- **Risky patterns** – personal data in logs, in `localStorage`, or in URLs to third parties; secrets exposed to the browser or committed (API keys, private keys, database passwords – values are never shown); hard-coded passwords; passwords stored without hashing; tokens saved to files; calls over unencrypted `http://`; real-looking emails and phone numbers in seed data; national ID numbers in test data; non-EU cloud regions; public storage buckets; missing account deletion, data export and retention rules.
- **Erasure** – what deleting an account reaches: per vendor that keeps a copy of the person (Stripe, mailing lists, PostHog, Clerk, uploads …), whether the code deletes it there (`erasure:` in privacy.yaml).
- **EU AI Act** – an info flag when generative AI produces content for users (transparency under Art. 50).
- **Dev vs. production** – `.env.development`, `.env.test` and `docker-compose.dev.yml` do not add vendors or region findings.
- **Sensitive data** – special category data (health, religion, ethnicity, sexual orientation, political opinions, union membership, biometric and genetic data), data about children, IP addresses and precise location.
- **Third parties** – data sent to AI providers, error trackers set to send personal data, session recording, marketing email tools, and non-EU vendors without a checked transfer basis.
- **34 rules** – run `npx veritrail-cli rules` for the list and `npx veritrail-cli explain <rule>` for any of them.
- **AI tool fingerprints** – Lovable, Bolt, Cursor, Claude Code and Copilot, written to `built_with`.

Files ignored by git (`.env.local`, build output) are never read. `node_modules`, lock files and large files are skipped.

## Ignoring a finding (with a reason)

When you have decided about a finding, record it next to the code. Every decision needs a reason, so it documents the choice instead of hiding a problem:

```
// veritrail-ignore VT-STORE-002: tokens live on an encrypted, private volume
# veritrail-ignore VT-LOG-001, VT-URL-001: debug build only
// veritrail-ignore-file VT-PII-001: generated fixtures with fake data
```

or in `privacy.yaml`:

```yaml
ignore:   # human
  - rule: VT-DSR-001
    path: "*"
    reason: accounts are deleted by support within 30 days
```

Ignored findings are not counted and do not fail `--fail-on`. They are listed with `--show-ignored`, and in SARIF they are included as suppressed results with your reason as the justification. A comment without a reason ignores nothing.

## privacy.yaml

The data map as a file in your repository: processing activities, data categories, recipients and transfers.
Lines marked `# detected` are rewritten on every scan. Lines marked `# human` – purpose, legal basis, data subjects, retention, DPA – are yours and are kept. A rescan of unchanged code leaves the file untouched, so it gives no diff in git.

**Correct a vendor** (self-hosted, EU region): add `# human` to `country`, `transfer` or `hosting`, and the rules use your value. A self-hosted Supabase (its own URL instead of `supabase.co`) and the EU regions of PostHog and Sentry are recognised from URLs in code and `.env` files.

**Define your own vendor** – an internal API, a private SDK, a vendor the catalogue doesn't know. With `packages` or `urls` it is found in the code; without them it is kept in the list as it is, for a vendor outside the code such as payroll. The scan lists services it does not know under *Services we do not know*:

```yaml
vendors:
  - id: acme-crm
    custom: true                 # human
    name: Acme CRM               # human
    country: DE                  # human
    transfer: eu                 # human
    dpa: yes                     # human
    packages: ["@acme/crm-sdk"]  # human
    urls: [api.acme-crm.de]      # human
```

## In CI

**GitHub Actions** – findings in the Security tab (code scanning):

```yaml
# .github/workflows/veritrail.yml
name: veritrail
on: [push, pull_request]
permissions: { contents: read, security-events: write }
jobs:
  scan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: pstuhr666-cloud/veritrail-cli@v0.13.2
        with:
          fail-on: risk            # risk, warn or never
          # project: my-app        # optional: upload to Veritrail (see below)
          # token: ${{ secrets.VERITRAIL_TOKEN }}
```

Ready-made pipelines for other CIs are in [`ci/`](ci/): [GitLab](ci/gitlab-ci.yml), [Bitbucket Pipelines](ci/bitbucket-pipelines.yml), [Azure Pipelines](ci/azure-pipelines.yml), [Jenkins](ci/Jenkinsfile) and the [GitHub workflow](ci/github-actions.yml). Each scans every pipeline and uploads only from the default branch. In any other CI:

```bash
npx --yes veritrail-cli@0.12 scan --no-write --fail-on risk --sarif veritrail.sarif
```

Exit codes: `0` nothing at or above `--fail-on`, `1` findings, `2` unknown command or rule, `3` the upload failed.

## Upload to Veritrail (any CI, any Git host)

Repositories on GitHub and GitLab can be connected to [Veritrail](https://veritrail.eu) directly. For code anywhere else – Bitbucket, Azure DevOps, Jenkins, a self-hosted Git, or no repository – the CLI scans where the code is and uploads the result to a **CLI project**. Monitoring, notifications, webhooks and handover proofs then work as for a connected repository.

```bash
export VERITRAIL_TOKEN=vt_pat_…          # Settings → API and AI connection; a CI secret, never in the repository
npx veritrail-cli scan --no-write --upload --project my-app
```

- `--project` (or `VERITRAIL_PROJECT`) is the CLI project's name – a new name creates the project – or a project id. Letters, digits and `. _ - /`; other characters become `-`.
- **What is sent:** the findings (rule, title, file path and line), the data map (vendors with the files they were found in, tables and columns with personal data, uploads, and the path personal data takes: file, line and the name used at each step, and services Veritrail does not know: address or package name, file and line) and `privacy.yaml`, plus the commit, branch and CI name. **Not sent:** your code. `--dry-run` prints the exact body instead of sending it.
- The token is read from `VERITRAIL_TOKEN` only, never from a flag, so it stays out of logs and shell history.
- Upload from your default branch only, so monitoring follows what is released; scan pull requests without `--upload`.
- The scan runs on your side, so the proof says so: its scanner line reads "Veritrail <version> (CLI)".

## Limits

- In JavaScript, TypeScript, Python, PHP, C# and Ruby, personal data is followed through variables, functions and files to where it leaves (logs, browser storage, AI models, other companies), and the path is shown. It is not complete: a path that is not found does not mean that no data is sent. In Go, Java and Kotlin, recognition is based on names and patterns.
- Browser storage and forms are checked in JavaScript/TypeScript only. Personal data in logs, tokens written to files and hard-coded passwords are checked in every supported language.
- The cloud region of some services (e.g. a Supabase cloud project) is chosen in their dashboard and cannot be seen in the code – record it with `# human` in privacy.yaml.
- Settings made only in a dashboard (e.g. Row Level Security switched on without a migration) are not visible.
- Vendors are marked `dpf` when we found them on the EU-U.S. Data Privacy Framework list (last checked 26 December 2026) and the certification covers the service. Other vendors outside the EU say `check`. Certifications run out, so check the [official list](https://www.dataprivacyframework.gov/list) before you rely on one.
- Veritrail documents what your code does. It is not legal advice.

## Veritrail

The CLI is the free, local part of [Veritrail](https://veritrail.eu). The platform adds the handover proof for your client (record of processing, sub-processors, data flows with your logo), monitoring on every push, the scan history as an evidence trail, and fixes with your own AI.

## License

[Functional Source License 1.1, Apache 2.0 Future License](LICENSE.md) (FSL-1.1-ALv2).
You may use, copy, modify and redistribute it for any purpose except offering a product or service that competes with Veritrail. Each version becomes Apache 2.0 two years after its release.
