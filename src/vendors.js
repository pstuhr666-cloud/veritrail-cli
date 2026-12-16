// Vendor catalogue: who receives data, where the company is, and the transfer basis.
// transfer: "eu" = EU/EEA company, "dpf" = certified under the EU-US Data Privacy Framework (verified list),
//           "check" = non-EU company – check the DPF list or sign SCCs before relying on it,
//           "local" = a device on the user's own network (no transfer, but someone else may see or hear the data).
// subjects: "children" when the source is known to hold data about children (stricter rules, Art. 8 and recital 38).

export const VENDORS = [
  // Databases, backends and hosting
  { id: "supabase", name: "Supabase", country: "US (EU region selectable)", transfer: "check", category: "database", packages: ["@supabase/supabase-js", "@supabase/ssr", "@supabase/auth-helpers-nextjs", "supabase"], env: ["SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_URL", "VITE_SUPABASE_URL"] },
  { id: "firebase", name: "Google Firebase", country: "US", transfer: "dpf", category: "database", packages: ["firebase", "firebase-admin"] },
  { id: "vercel", name: "Vercel", country: "US", transfer: "check", category: "hosting", files: ["vercel.json"], packages: ["@vercel/analytics", "@vercel/speed-insights", "@vercel/blob", "@vercel/kv", "@vercel/postgres"] },
  { id: "netlify", name: "Netlify", country: "US", transfer: "check", category: "hosting", files: ["netlify.toml"] },
  { id: "aws", name: "Amazon Web Services", country: "US (EU regions available)", transfer: "dpf", category: "hosting", prefixes: ["@aws-sdk/"], packages: ["aws-sdk"] },
  { id: "neon", name: "Neon", country: "US", transfer: "check", category: "database", packages: ["@neondatabase/serverless"] },
  { id: "planetscale", name: "PlanetScale", country: "US", transfer: "check", category: "database", packages: ["@planetscale/database"] },
  { id: "mongodb", name: "MongoDB Atlas", country: "US (EU regions available)", transfer: "check", category: "database", packages: ["mongodb", "mongoose"] },
  { id: "hetzner", name: "Hetzner", country: "DE", transfer: "eu", category: "hosting" },
  // Payments
  { id: "stripe", name: "Stripe", country: "IE/US", transfer: "dpf", urls: ["api.stripe.com"], category: "payments", packages: ["stripe", "@stripe/stripe-js", "@stripe/react-stripe-js"], env: ["STRIPE_SECRET_KEY"] },
  { id: "mollie", name: "Mollie", country: "NL", transfer: "eu", category: "payments", packages: ["@mollie/api-client"] },
  { id: "paypal", name: "PayPal", country: "LU/US", transfer: "check", category: "payments", prefixes: ["@paypal/"] },
  // Email
  { id: "resend", name: "Resend", country: "US", transfer: "check", urls: ["api.resend.com"], category: "email", packages: ["resend"], env: ["RESEND_API_KEY"] },
  { id: "sendgrid", name: "Twilio SendGrid", country: "US", transfer: "dpf", category: "email", packages: ["@sendgrid/mail"] },
  { id: "postmark", name: "Postmark", country: "US", transfer: "check", category: "email", packages: ["postmark"] },
  { id: "mailgun", name: "Mailgun", country: "US (EU region available)", transfer: "check", category: "email", packages: ["mailgun.js", "mailgun-js"] },
  { id: "brevo", name: "Brevo", country: "FR", transfer: "eu", category: "email", packages: ["@getbrevo/brevo", "sib-api-v3-sdk"] },
  { id: "mailchimp", name: "Mailchimp (Intuit)", country: "US", transfer: "dpf", category: "email", prefixes: ["@mailchimp/"] },
  { id: "twilio", name: "Twilio", country: "US", transfer: "dpf", urls: ["api.twilio.com"], category: "sms", packages: ["twilio"] },
  // AI
  { id: "openai", name: "OpenAI", country: "US", transfer: "check", category: "ai", packages: ["openai", "@ai-sdk/openai"], prefixes: ["@openai/"], urls: ["api.openai.com"], env: ["OPENAI_API_KEY"] },
  { id: "anthropic", name: "Anthropic", country: "US", transfer: "check", category: "ai", packages: ["@anthropic-ai/sdk", "@ai-sdk/anthropic"], urls: ["api.anthropic.com"], env: ["ANTHROPIC_API_KEY"] },
  { id: "google-ai", name: "Google Gemini", country: "US", transfer: "dpf", category: "ai", packages: ["@google/generative-ai", "@google/genai", "@ai-sdk/google"], env: ["GEMINI_API_KEY", "GOOGLE_API_KEY"] },
  { id: "mistral", name: "Mistral AI", country: "FR", transfer: "eu", category: "ai", packages: ["@mistralai/mistralai", "@ai-sdk/mistral"], env: ["MISTRAL_API_KEY"] },
  // Google Workspace APIs (one entry per API when the code shows which; otherwise the general one)
  { id: "google-calendar", name: "Google Calendar", country: "US", transfer: "dpf", category: "productivity", packages: ["@googleapis/calendar"], code: [/google\.calendar\(/, /googleapis\.com\/calendar\//] },
  { id: "google-drive", name: "Google Drive", country: "US", transfer: "dpf", category: "productivity", packages: ["@googleapis/drive"], code: [/google\.drive\(/, /googleapis\.com\/(upload\/)?drive\//] },
  { id: "gmail", name: "Gmail", country: "US", transfer: "dpf", category: "email", packages: ["@googleapis/gmail"], code: [/google\.gmail\(/, /gmail\.googleapis\.com/] },
  { id: "google-apis", name: "Google APIs (Calendar, Drive, Gmail …)", country: "US", transfer: "dpf", category: "productivity", packages: ["googleapis", "google-auth-library"], prefixes: ["@googleapis/"] },
  // Devices on the local network
  { id: "google-cast", name: "Google Cast / Google Home speaker", country: "Local network (Google device)", transfer: "local", category: "device", packages: ["castv2-client", "castv2", "chromecast-api", "nodecast-js", "@homebridge/castv2"] },
  // Danish public platforms as data sources
  { id: "aula", name: "Aula (Danish school platform)", country: "DK", transfer: "eu", category: "source", subjects: "children", urls: ["aula.dk"], code: [/\baula-(cli|mcp)\b/, /\bgo-aula\b/] },
  // Spreadsheets and no-code stores
  { id: "google-sheets", name: "Google Sheets", country: "US", transfer: "dpf", category: "spreadsheet", packages: ["google-spreadsheet"], code: [/sheets\.spreadsheets\.values\.(append|update|batchUpdate)/, /google\.sheets\(/] },
  { id: "airtable", name: "Airtable", country: "US", transfer: "check", category: "spreadsheet", packages: ["airtable"], urls: ["api.airtable.com"] },
  { id: "notion", name: "Notion", country: "US", transfer: "check", category: "spreadsheet", packages: ["@notionhq/client"] },
  // Auth
  { id: "clerk", name: "Clerk", country: "US", transfer: "check", category: "auth", prefixes: ["@clerk/"] },
  { id: "auth0", name: "Auth0 (Okta)", country: "US", transfer: "check", category: "auth", packages: ["@auth0/nextjs-auth0", "auth0", "@auth0/auth0-react"] },
  // Analytics, monitoring, tracking
  { id: "sentry", name: "Sentry", country: "US (EU region available)", transfer: "check", category: "monitoring", prefixes: ["@sentry/"] },
  { id: "posthog", name: "PostHog", country: "US (EU region available)", transfer: "check", category: "analytics", packages: ["posthog-js", "posthog-node"] },
  { id: "mixpanel", name: "Mixpanel", country: "US", transfer: "check", category: "analytics", packages: ["mixpanel-browser", "mixpanel"] },
  { id: "segment", name: "Segment (Twilio)", country: "US", transfer: "dpf", category: "analytics", prefixes: ["@segment/"], urls: ["cdn.segment.com"] },
  { id: "google-analytics", name: "Google Analytics", country: "US", transfer: "dpf", category: "tracking", packages: ["react-ga4"], urls: ["googletagmanager.com", "google-analytics.com"] },
  { id: "meta-pixel", name: "Meta Pixel", country: "US", transfer: "dpf", category: "tracking", urls: ["connect.facebook.net"] },
  { id: "hotjar", name: "Hotjar", country: "MT", transfer: "eu", category: "tracking", urls: ["static.hotjar.com"] },
  { id: "clarity", name: "Microsoft Clarity", country: "US", transfer: "dpf", category: "tracking", urls: ["clarity.ms"] },
  { id: "google-fonts", name: "Google Fonts (from Google's servers)", country: "US", transfer: "dpf", category: "fonts", urls: ["fonts.googleapis.com", "fonts.gstatic.com"] },
  // CRM and business systems
  { id: "hubspot", name: "HubSpot", country: "US (EU data centre available)", transfer: "dpf", category: "crm", prefixes: ["@hubspot/"] },
  { id: "pipedrive", name: "Pipedrive", country: "EE", transfer: "eu", category: "crm", packages: ["pipedrive"] },
  { id: "economic", name: "e-conomic (Visma)", country: "DK", transfer: "eu", category: "accounting", urls: ["restapi.e-conomic.com", "apis.e-conomic.com"] },
  { id: "dinero", name: "Dinero (Visma)", country: "DK", transfer: "eu", category: "accounting", urls: ["api.dinero.dk"] },
  { id: "cloudinary", name: "Cloudinary", country: "US", transfer: "check", category: "storage", packages: ["cloudinary", "next-cloudinary"] },
  { id: "uploadthing", name: "UploadThing", country: "US", transfer: "check", category: "storage", packages: ["uploadthing", "@uploadthing/react"] },
  { id: "lovable-ai", name: "Lovable AI Gateway", country: "SE (forwards to US model providers)", transfer: "check", category: "ai", urls: ["ai.gateway.lovable.dev"], env: ["LOVABLE_API_KEY"] },
  { id: "elevenlabs", name: "ElevenLabs", country: "US", transfer: "check", category: "ai", packages: ["elevenlabs", "@elevenlabs/elevenlabs-js"], urls: ["api.elevenlabs.io"] },
  { id: "zapier", name: "Zapier", country: "US", transfer: "check", category: "automation", urls: ["hooks.zapier.com"] },
  { id: "make", name: "Make", country: "CZ", transfer: "eu", category: "automation", urls: ["hook.eu1.make.com", "hook.eu2.make.com"] },
  { id: "make-us", name: "Make (US region)", country: "US", transfer: "check", category: "automation", urls: ["hook.us1.make.com", "hook.us2.make.com"] },
  { id: "formspree", name: "Formspree", country: "US", transfer: "check", category: "forms", urls: ["formspree.io"], packages: ["@formspree/react"] },
  { id: "emailjs", name: "EmailJS", country: "check", transfer: "check", category: "email", packages: ["@emailjs/browser", "emailjs-com"], urls: ["api.emailjs.com"] },
  { id: "gravatar", name: "Gravatar (Automattic)", country: "US", transfer: "check", category: "avatars", urls: ["gravatar.com/avatar"] },
  { id: "dicebear", name: "DiceBear API", country: "DE", transfer: "eu", category: "avatars", urls: ["api.dicebear.com"] },
];

/** Detects vendors from package manifests, imports, URLs, env names and config files. */
export function detectVendors(files) {
  const found = new Map();
  const hit = (v, file, line, how) => {
    if (!found.has(v.id)) found.set(v.id, { ...v, evidence: [] });
    const e = found.get(v.id).evidence;
    if (e.length < 5 && !e.some((x) => x.file === file)) e.push({ file, line, how });
  };
  for (const f of files) {
    const base = f.path.split("/").pop();
    if (base === "package.json") {
      let deps = {};
      try { const j = JSON.parse(f.text); deps = { ...j.dependencies, ...j.devDependencies }; } catch { /* ignore */ }
      for (const dep of Object.keys(deps)) for (const v of VENDORS)
        if ((v.packages || []).includes(dep) || (v.prefixes || []).some((p) => dep.startsWith(p))) hit(v, f.path, lineOf(f, `"${dep}"`), `package ${dep}`);
      continue;
    }
    if (/\.(md|mdx|txt)$/i.test(f.path)) continue; // documentation is not code
    // Imports in code, incl. Deno/edge functions: from "x", require("x"), "npm:x", "esm.sh/x"
    if (/\.(m?[jt]sx?|cjs|vue|svelte|astro)$/.test(f.path)) {
      f.lines.forEach((l, i) => {
        for (const m of l.matchAll(/(?:from\s+|require\(\s*|import\(\s*)["'`](?:npm:|https:\/\/esm\.sh\/|https:\/\/cdn\.skypack\.dev\/)?(@?[\w.-]+(?:\/[\w.-]+)?)(?:@[\w.^~-]+)?[^"'`]*["'`]/g)) {
          const dep = m[1];
          for (const v of VENDORS) if ((v.packages || []).includes(dep) || (v.prefixes || []).some((p) => dep.startsWith(p))) hit(v, f.path, i + 1, `import ${dep}`);
        }
      });
    }
    for (const v of VENDORS) {
      if ((v.files || []).includes(base)) hit(v, f.path, 1, `config file ${base}`);
      for (const u of v.urls || []) { const ln = lineOf(f, u); if (ln) hit(v, f.path, ln, `URL ${u}`); }
      for (const re of v.code || []) { const i = f.lines.findIndex((l) => re.test(l)); if (i > -1) hit(v, f.path, i + 1, "API call"); }
      if (/^\.env/.test(base)) for (const name of v.env || []) { const ln = lineOf(f, name + "="); if (ln) hit(v, f.path, ln, `env ${name}`); }
    }
  }
  // The general Google APIs entry only when no specific Google API was recognised.
  if (found.has("google-apis") && ["google-calendar", "google-drive", "gmail", "google-sheets"].some((id) => found.has(id))) found.delete("google-apis");
  return [...found.values()];
}

function lineOf(f, needle) {
  const i = f.lines.findIndex((l) => l.includes(needle));
  return i > -1 ? i + 1 : 0;
}
