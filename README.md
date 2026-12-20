# veritrail-cli

Scan a code base for personal data flows and write `privacy.yaml` – the GDPR data map as code.
Made for apps built with AI tools (Lovable, Bolt, Cursor, Claude Code, Copilot) and by hand.

- **Runs locally.** Your code never leaves your machine. No account, no network calls.
- **No dependencies.** Node 20 or newer.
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
npx veritrail-cli explain VT-RLS-001   # why a rule matters and how to fix it
npx veritrail-cli rules                # all rules
```

```text
◆ Veritrail · scanning . (214 files)

✗ risk  VT-RLS-001   Table with personal data and no Row Level Security
        supabase/migrations/001_init.sql:3  Table profiles (email, name)
! warn  VT-VEN-001   Non-EU vendor without a verified transfer basis
        src/lib/mail.ts:1  Resend – US

Data map  4 processing activities · 5 vendors (Supabase, Stripe, Resend, OpenAI, Vercel)
Findings  1 risk · 3 warn · 2 info
✓ wrote privacy.yaml
```

Questions a senior developer asks first – permissions, noise, determinism, self-hosting, leaving – are answered in [For engineers: 10 straight answers](https://veritrail.eu/docs/engineers/).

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
- **33 rules** – run `npx veritrail-cli rules` for the list and `npx veritrail-cli explain <rule>` for any of them.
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

**Define your own vendor** – an internal API, a private SDK, a vendor the catalogue doesn't know. With `packages` or `urls` it is found in the code:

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

```yaml
# .github/workflows/veritrail.yml – findings in the Security tab
name: veritrail
on: [pull_request, push]
permissions: { contents: read, security-events: write }
jobs:
  scan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 22 }
      - run: npx veritrail-cli@latest scan --no-write --sarif veritrail.sarif --fail-on risk
      - uses: github/codeql-action/upload-sarif@v3
        if: always()
        with: { sarif_file: veritrail.sarif, category: veritrail }
```

```yaml
# .gitlab-ci.yml
veritrail:
  image: node:22
  script:
    - npx veritrail-cli@latest scan --no-write --json --fail-on risk > veritrail.json
  artifacts: { when: always, paths: [veritrail.json] }
```

Exit codes: `0` nothing at or above `--fail-on`, `1` findings, `2` unknown command or rule.

## Limits

- Recognition is based on names and patterns, not full data flow analysis: a field called `x` that holds an email is not found.
- Browser storage and forms are checked in JavaScript/TypeScript only. Personal data in logs, tokens written to files and hard-coded passwords are checked in every supported language.
- The cloud region of some services (e.g. a Supabase cloud project) is chosen in their dashboard and cannot be seen in the code – record it with `# human` in privacy.yaml.
- Settings made only in a dashboard (e.g. Row Level Security switched on without a migration) are not visible.
- Transfer bases in the vendor catalogue are marked `dpf` only where they are well known; everything else says `check`.
- Veritrail documents what your code does. It is not legal advice.

## Veritrail

The CLI is the free, local part of [Veritrail](https://veritrail.eu). The platform adds the handover proof for your client (record of processing, sub-processors, data flows with your logo), monitoring on every push, the scan history as an evidence trail, and fixes with your own AI.

## License

[Functional Source License 1.1, Apache 2.0 Future License](LICENSE.md) (FSL-1.1-ALv2).
You may use, copy, modify and redistribute it for any purpose except offering a product or service that competes with Veritrail. Each version becomes Apache 2.0 two years after its release.
