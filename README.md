# veritrail-cli

Scan a code base for personal data flows and write `privacy.yaml` – the GDPR data map as code.
Made for apps built with AI tools (Lovable, Bolt, Cursor, Claude Code, Copilot) and by hand.

- **Runs locally.** Your code never leaves your machine. No account, no network calls.
- **No dependencies.** Node 20 or newer.
- **Built for CI.** Exit code 1 when there are findings at or above `--fail-on`.

```bash
npx veritrail-cli scan                 # scan this folder, print findings, write privacy.yaml
npx veritrail-cli scan ./my-app        # scan another folder
npx veritrail-cli scan --json          # findings as JSON
npx veritrail-cli scan --no-write      # do not write privacy.yaml
npx veritrail-cli scan --fail-on warn  # fail the build on warnings too (default: risk; or never)
npx veritrail-cli scan --show-ignored  # list findings ignored with veritrail-ignore or in privacy.yaml
npx veritrail-cli explain VT-RLS-001   # why a rule matters and how to fix it
npx veritrail-cli rules                # all rules
```

## What it finds

- **Languages** – JavaScript/TypeScript, Python, Go, Ruby, PHP, Java/Kotlin and C#/.NET.
- **Database** – SQL migrations: tables with personal data, whether Row Level Security is on, policies that let everyone read (`using (true)`), and deletion jobs. Data models are also read from Prisma, Drizzle, Django, SQLAlchemy/SQLModel, Rails, JPA (`@Entity`), Entity Framework (`DbSet`) and GORM.
- **Personal data** – fields recognised by name in English, Danish, German and French: email, phone, name, address, national ID numbers, health, IP, location, financial data.
- **Vendors** – about 60 services (Supabase, Stripe, Vercel, OpenAI, Anthropic, Resend, Google Sheets, Google Calendar, Airtable, Sentry and more) found in manifests (`package.json`, `requirements.txt`/`pyproject.toml`, `go.mod`, `Gemfile`, `composer.json`, `pom.xml`/`build.gradle`, `.csproj`), imports, URLs, environment variable names and config files, with country and transfer basis.
- **Risky patterns** – personal data in logs, in `localStorage`, or in URLs to third parties; secrets exposed to the browser or committed (API keys, private keys, database passwords – values are never shown); hard-coded passwords; passwords stored without hashing; tokens saved to files; calls over unencrypted `http://`; real-looking emails and phone numbers in seed data; national ID numbers in test data; non-EU cloud regions; public storage buckets; missing account deletion, data export and retention rules.
- **Sensitive data** – special category data (health, religion, ethnicity, sexual orientation, political opinions, union membership, biometric and genetic data), data about children, IP addresses and precise location.
- **Third parties** – data sent to AI providers, error trackers set to send personal data, session recording, marketing email tools, and non-EU vendors without a checked transfer basis.
- **31 rules** – run `npx veritrail-cli rules` for the list and `npx veritrail-cli explain <rule>` for any of them.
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

Ignored findings are not counted and do not fail `--fail-on`. They are listed with `--show-ignored`. A comment without a reason ignores nothing.

## privacy.yaml

The data map as a file in your repository: processing activities, data categories, recipients and transfers.
Lines marked `# detected` are rewritten on every scan. Lines marked `# human` – purpose, legal basis, data subjects, retention, DPA – are yours and are kept.

## In CI

```yaml
# GitHub Actions
- run: npx veritrail-cli scan --no-write --fail-on risk
```

## Limits

- Recognition is based on names and patterns, not full data flow analysis: a field called `x` that holds an email is not found.
- Browser storage and forms are checked in JavaScript/TypeScript only. Personal data in logs, tokens written to files and hard-coded passwords are checked in every supported language.
- The cloud region of some services (e.g. Supabase) is chosen in their dashboard and cannot be seen in the code.
- Transfer bases in the vendor catalogue are marked `dpf` only where they are well known; everything else says `check`.
- Veritrail documents what your code does. It is not legal advice.

## Veritrail

The CLI is the free, local part of [Veritrail](https://veritrail.eu). The platform adds the handover proof for your client (record of processing, sub-processors, data flows with your logo), monitoring on every push, the scan history as an evidence trail, and fixes with your own AI.

## License

[Functional Source License 1.1, Apache 2.0 Future License](LICENSE.md) (FSL-1.1-ALv2).
You may use, copy, modify and redistribute it for any purpose except offering a product or service that competes with Veritrail. Each version becomes Apache 2.0 two years after its release.
