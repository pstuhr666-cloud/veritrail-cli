// Vendor catalogue: who receives data, where the company is, and the transfer basis.
// transfer: "eu" = EU/EEA company, "dpf" = certified under the EU-US Data Privacy Framework (verified list, last checked 26 December 2026;
//           certifications run out and are renewed every year, so check again),
//           "check" = non-EU company – check the DPF list or sign SCCs before relying on it,
//           "local" = a device on the user's own network (no transfer, but someone else may see or hear the data).
// subjects: "children" when the source is known to hold data about children (stricter rules, Art. 8 and recital 38).

import { codeEco, codeImports, ecoMatches, manifestDeps, manifestEco } from "./deps.js";

export const VENDORS = [
  // Databases, backends and hosting
  { id: "supabase", name: "Supabase", country: "US (EU region selectable)", transfer: "check", category: "database", packages: ["@supabase/supabase-js", "@supabase/ssr", "@supabase/auth-helpers-nextjs", "supabase"], env: ["SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_URL", "VITE_SUPABASE_URL"] },
  { id: "firebase", name: "Google Firebase", country: "US", transfer: "dpf", category: "database", packages: ["firebase", "firebase-admin"], urls: [".firebaseio.com", "fcm.googleapis.com", "firestore.googleapis.com"] },
  { id: "vercel", name: "Vercel", country: "US", transfer: "dpf", category: "hosting", files: ["vercel.json"], packages: ["@vercel/analytics", "@vercel/speed-insights", "@vercel/blob", "@vercel/kv", "@vercel/postgres"] },
  { id: "netlify", name: "Netlify", country: "US", transfer: "dpf", category: "hosting", files: ["netlify.toml"] },
  { id: "aws", name: "Amazon Web Services", country: "US (EU regions available)", transfer: "dpf", category: "hosting", prefixes: ["@aws-sdk/"], packages: ["aws-sdk"] },
  { id: "neon", name: "Neon", country: "US", transfer: "dpf", category: "database", packages: ["@neondatabase/serverless"], urls: [".aws.neon.tech", ".azure.neon.tech"] },
  { id: "planetscale", name: "PlanetScale", country: "US", transfer: "dpf", category: "database", packages: ["@planetscale/database"], urls: [".psdb.cloud"] },
  { id: "mongodb", name: "MongoDB Atlas", country: "US (EU regions available)", transfer: "check", category: "database", packages: ["mongodb", "mongoose"], urls: [".mongodb.net"] },
  { id: "hetzner", name: "Hetzner", country: "DE", transfer: "eu", category: "hosting" },
  // Payments
  { id: "stripe", name: "Stripe", country: "IE/US", transfer: "dpf", urls: ["api.stripe.com"], category: "payments", packages: ["stripe", "@stripe/stripe-js", "@stripe/react-stripe-js"], env: ["STRIPE_SECRET_KEY"] },
  { id: "mollie", name: "Mollie", country: "NL", transfer: "eu", category: "payments", packages: ["@mollie/api-client"], urls: ["api.mollie.com"] },
  { id: "paypal", name: "PayPal", country: "LU/US", transfer: "check", category: "payments", prefixes: ["@paypal/"], urls: ["api-m.paypal.com", "api-m.sandbox.paypal.com", "paypal.com/sdk/js"] },
  // Email
  { id: "resend", name: "Resend", country: "US", transfer: "dpf", urls: ["api.resend.com"], category: "email", packages: ["resend"], env: ["RESEND_API_KEY"] },
  { id: "sendgrid", name: "Twilio SendGrid", country: "US", transfer: "dpf", category: "email", packages: ["@sendgrid/mail"], urls: ["api.sendgrid.com", "smtp.sendgrid.net"] },
  { id: "postmark", name: "Postmark", country: "US", transfer: "check", category: "email", packages: ["postmark"], urls: ["api.postmarkapp.com", "smtp.postmarkapp.com"] },
  { id: "mailgun", name: "Mailgun", country: "US (EU region available)", transfer: "dpf", category: "email", packages: ["mailgun.js", "mailgun-js"], urls: ["api.mailgun.net", "api.eu.mailgun.net", "smtp.mailgun.org"] },
  { id: "brevo", name: "Brevo", country: "FR", transfer: "eu", category: "email", packages: ["@getbrevo/brevo", "sib-api-v3-sdk"], urls: ["api.brevo.com", "api.sendinblue.com", "smtp-relay.brevo.com"], env: ["BREVO_API_KEY", "SENDINBLUE_API_KEY"] },
  { id: "mailchimp", name: "Mailchimp (Intuit)", country: "US", transfer: "dpf", category: "email", marketing: true, prefixes: ["@mailchimp/"], urls: ["api.mailchimp.com"] },
  { id: "klaviyo", name: "Klaviyo", country: "US", transfer: "dpf", category: "email", marketing: true, packages: ["klaviyo-api"], urls: ["a.klaviyo.com"] },
  { id: "mailerlite", name: "MailerLite", country: "LT", transfer: "eu", category: "email", marketing: true, packages: ["@mailerlite/mailerlite-nodejs"], urls: ["connect.mailerlite.com"] },
  { id: "kit", name: "Kit (ConvertKit)", country: "US", transfer: "dpf", category: "email", marketing: true, urls: ["api.convertkit.com", "api.kit.com"] },
  { id: "activecampaign", name: "ActiveCampaign", country: "US", transfer: "dpf", category: "email", marketing: true, packages: ["@activecampaign/activecampaign-api"], urls: ["api-us1.com"] },
  { id: "twilio", name: "Twilio", country: "US", transfer: "dpf", urls: ["api.twilio.com"], category: "sms", packages: ["twilio"] },
  // AI
  { id: "openai", name: "OpenAI", country: "US", transfer: "check", category: "ai", packages: ["openai", "@ai-sdk/openai", "@langchain/openai", "@llamaindex/openai"], prefixes: ["@openai/"], urls: ["api.openai.com"], code: [/\b(ChatOpenAI|OpenAIEmbeddings|OpenAILLM)\s*\(/], env: ["OPENAI_API_KEY"] },
  { id: "anthropic", name: "Anthropic", country: "US", transfer: "check", category: "ai", packages: ["@anthropic-ai/sdk", "@ai-sdk/anthropic", "@langchain/anthropic", "@llamaindex/anthropic"], urls: ["api.anthropic.com"], env: ["ANTHROPIC_API_KEY"] },
  { id: "google-ai", name: "Google Gemini", country: "US", transfer: "dpf", category: "ai", urls: ["generativelanguage.googleapis.com"], packages: ["@google/generative-ai", "@google/genai", "@ai-sdk/google", "@langchain/google-genai"], env: ["GEMINI_API_KEY", "GOOGLE_API_KEY"] },
  { id: "mistral", name: "Mistral AI", country: "FR", transfer: "eu", category: "ai", urls: ["api.mistral.ai"], packages: ["@mistralai/mistralai", "@ai-sdk/mistral", "@langchain/mistralai"], env: ["MISTRAL_API_KEY"] },
  // Google Workspace APIs (one entry per API when the code shows which; otherwise the general one)
  { id: "google-calendar", name: "Google Calendar", country: "US", transfer: "dpf", category: "productivity", packages: ["@googleapis/calendar"], code: [/google\.calendar\(/, /googleapis\.com\/calendar\//], urls: ["googleapis.com/calendar"] },
  { id: "google-drive", name: "Google Drive", country: "US", transfer: "dpf", category: "productivity", packages: ["@googleapis/drive"], code: [/google\.drive\(/, /googleapis\.com\/(upload\/)?drive\//], urls: ["googleapis.com/drive"] },
  { id: "gmail", name: "Gmail", country: "US", transfer: "dpf", category: "email", packages: ["@googleapis/gmail"], code: [/google\.gmail\(/, /gmail\.googleapis\.com/, /smtp\.gmail\.com/, /\bservice\s*:\s*["']gmail["']/i], urls: ["gmail.googleapis.com"] },
  { id: "google-apis", name: "Google APIs (Calendar, Drive, Gmail …)", country: "US", transfer: "dpf", category: "productivity", packages: ["googleapis", "google-auth-library"], prefixes: ["@googleapis/"] },
  // Devices on the local network
  { id: "google-cast", name: "Google Cast / Google Home speaker", country: "Local network (Google device)", transfer: "local", category: "device", packages: ["castv2-client", "castv2", "chromecast-api", "nodecast-js", "@homebridge/castv2"] },
  // Danish public platforms as data sources
  { id: "aula", name: "Aula (Danish school platform)", country: "DK", transfer: "eu", category: "source", subjects: "children", urls: ["aula.dk"], code: [/\baula-(cli|mcp)\b/, /\bgo-aula\b/] },
  // Spreadsheets and no-code stores
  { id: "google-sheets", name: "Google Sheets", country: "US", transfer: "dpf", category: "spreadsheet", packages: ["google-spreadsheet"], code: [/sheets\.spreadsheets\.values\.(append|update|batchUpdate)/, /google\.sheets\(/], urls: ["sheets.googleapis.com"] },
  { id: "airtable", name: "Airtable", country: "US", transfer: "check", category: "spreadsheet", packages: ["airtable"], urls: ["api.airtable.com"] },
  { id: "notion", name: "Notion", country: "US", transfer: "dpf", category: "spreadsheet", packages: ["@notionhq/client"], urls: ["api.notion.com"] },
  // Auth
  { id: "clerk", name: "Clerk", country: "US", transfer: "dpf", category: "auth", prefixes: ["@clerk/"], urls: ["api.clerk.com", ".clerk.accounts.dev"] },
  { id: "auth0", name: "Auth0 (Okta)", country: "US", transfer: "dpf", category: "auth", packages: ["@auth0/nextjs-auth0", "auth0", "@auth0/auth0-react"], urls: [".auth0.com/oauth", ".auth0.com/api"] },
  // Analytics, monitoring, tracking
  { id: "sentry", name: "Sentry", country: "US (EU region available)", transfer: "dpf", category: "monitoring", prefixes: ["@sentry/"], urls: [".ingest.sentry.io", ".ingest.us.sentry.io", ".ingest.de.sentry.io"] },
  { id: "posthog", name: "PostHog", country: "US (EU region available)", transfer: "dpf", category: "analytics", packages: ["posthog-js", "posthog-node"], urls: ["i.posthog.com", "app.posthog.com"] },
  { id: "mixpanel", name: "Mixpanel", country: "US", transfer: "dpf", category: "analytics", packages: ["mixpanel-browser", "mixpanel"], urls: ["api.mixpanel.com", "api-eu.mixpanel.com", "cdn.mxpnl.com"] },
  { id: "segment", name: "Segment (Twilio)", country: "US", transfer: "dpf", category: "analytics", prefixes: ["@segment/"], urls: ["cdn.segment.com"] },
  { id: "google-analytics", name: "Google Analytics", country: "US", transfer: "dpf", category: "tracking", packages: ["react-ga4"], urls: ["googletagmanager.com", "google-analytics.com"] },
  { id: "meta-pixel", name: "Meta Pixel", country: "US", transfer: "dpf", category: "tracking", urls: ["connect.facebook.net"] },
  { id: "hotjar", name: "Hotjar", country: "MT", transfer: "eu", category: "tracking", urls: ["static.hotjar.com"] },
  { id: "clarity", name: "Microsoft Clarity", country: "US", transfer: "dpf", category: "tracking", urls: ["clarity.ms"] },
  { id: "google-fonts", name: "Google Fonts (from Google's servers)", country: "US", transfer: "dpf", category: "fonts", urls: ["fonts.googleapis.com", "fonts.gstatic.com"] },
  // CRM and business systems
  { id: "hubspot", name: "HubSpot", country: "US (EU data centre available)", transfer: "dpf", category: "crm", prefixes: ["@hubspot/"], urls: ["api.hubapi.com", "js.hs-scripts.com", "api.hsforms.com"] },
  { id: "pipedrive", name: "Pipedrive", country: "EE/US", transfer: "dpf", category: "crm", packages: ["pipedrive"], urls: ["api.pipedrive.com", ".pipedrive.com/api"] },
  { id: "economic", name: "e-conomic (Visma)", country: "DK", transfer: "eu", category: "accounting", urls: ["restapi.e-conomic.com", "apis.e-conomic.com"] },
  { id: "dinero", name: "Dinero (Visma)", country: "DK", transfer: "eu", category: "accounting", urls: ["api.dinero.dk"] },
  { id: "cloudinary", name: "Cloudinary", country: "US", transfer: "dpf", category: "storage", packages: ["cloudinary", "next-cloudinary"], urls: ["api.cloudinary.com"] },
  { id: "uploadthing", name: "UploadThing", country: "US", transfer: "check", category: "storage", packages: ["uploadthing", "@uploadthing/react"] },
  { id: "lovable-ai", name: "Lovable AI Gateway", country: "SE (forwards to US model providers)", transfer: "check", category: "ai", urls: ["ai.gateway.lovable.dev"], env: ["LOVABLE_API_KEY"] },
  { id: "elevenlabs", name: "ElevenLabs", country: "US", transfer: "dpf", category: "ai", packages: ["elevenlabs", "@elevenlabs/elevenlabs-js"], urls: ["api.elevenlabs.io"] },
  { id: "zapier", name: "Zapier", country: "US", transfer: "dpf", category: "automation", urls: ["hooks.zapier.com"] },
  { id: "make", name: "Make", country: "CZ", transfer: "eu", category: "automation", urls: ["hook.eu1.make.com", "hook.eu2.make.com", "hook.make.com", "hook.integromat.com"] },
  { id: "make-us", name: "Make (US region)", country: "US", transfer: "check", category: "automation", urls: ["hook.us1.make.com", "hook.us2.make.com"] },
  { id: "formspree", name: "Formspree", country: "US", transfer: "check", category: "forms", urls: ["formspree.io"], packages: ["@formspree/react"] },
  { id: "emailjs", name: "EmailJS", country: "check", transfer: "check", category: "email", packages: ["@emailjs/browser", "emailjs-com"], urls: ["api.emailjs.com"] },
  { id: "gravatar", name: "Gravatar (Automattic)", country: "US", transfer: "check", category: "avatars", urls: ["gravatar.com/avatar"] },
  { id: "dicebear", name: "DiceBear API", country: "DE", transfer: "eu", category: "avatars", urls: ["api.dicebear.com"] },
  // AI platforms, gateways and model hosts (December 2026)
  { id: "bedrock", name: "AWS Bedrock", country: "US (EU regions available)", transfer: "dpf", category: "ai", packages: ["@aws-sdk/client-bedrock-runtime", "@aws-sdk/client-bedrock-agent-runtime", "@ai-sdk/amazon-bedrock", "@langchain/aws"], code: [/bedrock-runtime|BedrockRuntime|ChatBedrock|BedrockChat/] },
  { id: "azure-openai", name: "Azure OpenAI (Microsoft)", country: "region of the Azure resource", transfer: "dpf", category: "ai", packages: ["@azure/openai", "@ai-sdk/azure"], urls: [".openai.azure.com"], code: [/\bAzureOpenAI\b|AzureChatOpenAI|AzureOpenAIClient/], env: ["AZURE_OPENAI_API_KEY", "AZURE_OPENAI_ENDPOINT"] },
  { id: "vertex-ai", name: "Google Vertex AI", country: "region of the Google Cloud project", transfer: "dpf", category: "ai", packages: ["@google-cloud/vertexai", "@ai-sdk/google-vertex", "@langchain/google-vertexai"], urls: ["aiplatform.googleapis.com"] },
  { id: "openrouter", name: "OpenRouter", country: "US (forwards to model providers)", transfer: "check", category: "ai", packages: ["@openrouter/ai-sdk-provider"], urls: ["openrouter.ai/api"], env: ["OPENROUTER_API_KEY"] },
  { id: "together", name: "Together AI", country: "US", transfer: "check", category: "ai", packages: ["together-ai", "@ai-sdk/togetherai"], urls: ["api.together.xyz", "api.together.ai"], env: ["TOGETHER_API_KEY"] },
  { id: "replicate", name: "Replicate", country: "US", transfer: "check", category: "ai", packages: ["replicate"], urls: ["api.replicate.com"], env: ["REPLICATE_API_TOKEN"] },
  { id: "huggingface", name: "Hugging Face (Inference)", country: "US", transfer: "check", category: "ai", packages: ["@huggingface/inference"], urls: ["api-inference.huggingface.co", "router.huggingface.co", ".endpoints.huggingface.cloud"], code: [/\bInferenceClient\s*\(|HuggingFaceEndpoint\s*\(|HuggingFaceInference(Embeddings)?\s*\(/] },
  { id: "perplexity", name: "Perplexity", country: "US", transfer: "check", category: "ai", packages: ["@ai-sdk/perplexity"], urls: ["api.perplexity.ai"], env: ["PERPLEXITY_API_KEY"] },
  { id: "deepseek", name: "DeepSeek", country: "CN", transfer: "check", category: "ai", packages: ["@ai-sdk/deepseek"], urls: ["api.deepseek.com"], env: ["DEEPSEEK_API_KEY"] },
  { id: "xai", name: "xAI (Grok)", country: "US", transfer: "check", category: "ai", packages: ["@ai-sdk/xai"], urls: ["api.x.ai"], env: ["XAI_API_KEY"] },
  { id: "cohere", name: "Cohere", country: "CA/US", transfer: "check", category: "ai", packages: ["cohere-ai", "@ai-sdk/cohere", "@langchain/cohere"], urls: ["api.cohere.ai", "api.cohere.com"], env: ["COHERE_API_KEY"] },
  { id: "fireworks", name: "Fireworks AI", country: "US", transfer: "check", category: "ai", packages: ["@ai-sdk/fireworks"], urls: ["api.fireworks.ai"], env: ["FIREWORKS_API_KEY"] },
  { id: "litellm", name: "LiteLLM (routes to the provider of the chosen model)", country: "provider of the chosen model", transfer: "check", category: "ai", code: [/\blitellm\.(a?completion|embedding)\s*\(|from\s+litellm\s+import\s+[\w, ]*\b(a?completion|embedding)\b/] },
  { id: "ollama", name: "Ollama (local models)", country: "your own machine or server", transfer: "self-hosted", category: "ai", packages: ["ollama", "ollama-ai-provider", "@langchain/ollama"], urls: ["localhost:11434", "127.0.0.1:11434"] },
  // Voice
  { id: "deepgram", name: "Deepgram", country: "US", transfer: "check", category: "ai", packages: ["@deepgram/sdk"], urls: ["api.deepgram.com"], env: ["DEEPGRAM_API_KEY"] },
  { id: "assemblyai", name: "AssemblyAI", country: "US (EU endpoint available)", transfer: "dpf", category: "ai", packages: ["assemblyai"], urls: ["api.assemblyai.com"], env: ["ASSEMBLYAI_API_KEY"] },
  { id: "vapi", name: "Vapi", country: "US", transfer: "check", category: "ai", packages: ["@vapi-ai/web", "@vapi-ai/server-sdk"], urls: ["api.vapi.ai"], env: ["VAPI_API_KEY"] },
  // Vector databases: embeddings of people's text are personal data too
  { id: "pinecone", name: "Pinecone", country: "US (EU region available)", transfer: "check", category: "vector", packages: ["@pinecone-database/pinecone", "@langchain/pinecone"], urls: [".pinecone.io"], env: ["PINECONE_API_KEY"] },
  { id: "weaviate", name: "Weaviate", country: "self-hosted or Weaviate Cloud (region chosen)", transfer: "check", category: "vector", packages: ["weaviate-client", "weaviate-ts-client", "@langchain/weaviate"], urls: [".weaviate.cloud", ".weaviate.network"] },
  { id: "qdrant", name: "Qdrant", country: "self-hosted or Qdrant Cloud (region chosen)", transfer: "check", category: "vector", packages: ["@qdrant/js-client-rest", "@langchain/qdrant"], urls: [".cloud.qdrant.io"] },
  { id: "chroma", name: "Chroma Cloud", country: "US", transfer: "check", category: "vector", urls: ["api.trychroma.com"] },
  // LLM observability: these keep whole prompts and answers
  { id: "langfuse", name: "Langfuse (EU cloud)", country: "DE", transfer: "eu", category: "monitoring", prefixes: ["@langfuse/"], packages: ["langfuse", "langfuse-node", "langfuse-langchain"], urls: ["cloud.langfuse.com"], env: ["LANGFUSE_SECRET_KEY"] },
  { id: "langfuse-us", name: "Langfuse (US cloud)", country: "US", transfer: "check", category: "monitoring", urls: ["us.cloud.langfuse.com"] },
  { id: "helicone", name: "Helicone", country: "US", transfer: "check", category: "monitoring", packages: ["@helicone/helicone"], urls: ["oai.helicone.ai", "anthropic.helicone.ai", "gateway.helicone.ai"], env: ["HELICONE_API_KEY"] },
  // Maps, messaging, realtime and more (added December 2026 from the answer-key review)
  { id: "google-maps", name: "Google Maps Platform", country: "US", transfer: "dpf", category: "maps", urls: ["maps.googleapis.com"], packages: ["@googlemaps/js-api-loader", "@react-google-maps/api", "@vis.gl/react-google-maps", "@googlemaps/google-maps-services-js", "google-map-react"] },
  { id: "pusher", name: "Pusher", country: "UK (EU cluster available)", transfer: "check", category: "realtime", packages: ["pusher", "pusher-js"], urls: ["pusherapp.com"] },
  { id: "whatsapp", name: "WhatsApp Business (Meta)", country: "IE/US", transfer: "dpf", category: "messaging", packages: ["whatsapp-web.js", "@whiskeysockets/baileys"], urls: ["waba.360dialog.io", "waba-v2.360dialog.io", "api.whatsapp.com", "graph.facebook.com/v"], code: [/["'`]whatsapp:\+?\d*/] },
  { id: "telegram", name: "Telegram", country: "AE", transfer: "check", category: "messaging", packages: ["node-telegram-bot-api", "telegraf", "grammy"], urls: ["api.telegram.org"] },
  { id: "viber", name: "Rakuten Viber", country: "LU", transfer: "eu", category: "messaging", packages: ["viber-bot"], urls: ["chatapi.viber.com"] },
  { id: "groq", name: "Groq", country: "US", transfer: "check", category: "ai", packages: ["groq-sdk", "@ai-sdk/groq"], urls: ["api.groq.com"], env: ["GROQ_API_KEY"] },
  { id: "langsmith", name: "LangSmith (LangChain)", country: "US (EU region available)", transfer: "check", category: "monitoring", packages: ["langsmith"], urls: ["api.smith.langchain.com"], env: ["LANGCHAIN_API_KEY", "LANGSMITH_API_KEY"] },
  { id: "render", name: "Render", country: "US (EU region available)", transfer: "dpf", category: "hosting", files: ["render.yaml"] },
  { id: "railway", name: "Railway", country: "US (EU region available)", transfer: "dpf", category: "hosting", files: ["railway.json", "railway.toml", "railway.yml", "railway.yaml"] },
  { id: "heroku", name: "Heroku (Salesforce)", country: "US (EU region available)", transfer: "dpf", category: "hosting", urls: ["herokuapp.com"] },
  { id: "xero", name: "Xero", country: "NZ/US", transfer: "check", category: "accounting", packages: ["xero-node"], urls: ["api.xero.com"] },
  { id: "clicksend", name: "ClickSend", country: "AU", transfer: "check", category: "sms", packages: ["clicksend"], urls: ["rest.clicksend.com"] },
  { id: "jsonplaceholder", name: "JSONPlaceholder (public test API)", country: "US", transfer: "check", category: "test-api", urls: ["jsonplaceholder.typicode.com"] },
  { id: "bytescale", name: "Bytescale", country: "UK", transfer: "check", category: "storage", packages: ["@bytescale/sdk", "@bytescale/upload-widget", "@bytescale/upload-widget-react"], urls: ["upload.bytescale.com", "api.bytescale.com"] },
  { id: "tilores", name: "Tilores", country: "DE", transfer: "eu", category: "crm", urls: ["api.tilores.io", "saas-umgegerbe-dev.tilores.io"], packages: ["@tilores/sdk"] },
  { id: "fattureincloud", name: "Fatture in Cloud (TeamSystem)", country: "IT", transfer: "eu", category: "accounting", packages: ["@fattureincloud/fattureincloud-ts-sdk"], urls: ["api-v2.fattureincloud.it"] },
  // Added 23 December 2026. Package names checked in the public registries; the country in the vendor's own legal pages.
  // "dpf" only where the vendor itself states that it is certified; otherwise "check".
  // Databases and backends
  { id: "convex", name: "Convex", country: "US", transfer: "check", category: "database", packages: ["convex"], urls: [".convex.cloud", ".convex.site"], env: ["CONVEX_DEPLOYMENT", "NEXT_PUBLIC_CONVEX_URL"] },
  { id: "appwrite", name: "Appwrite", country: "IL (EU region available)", transfer: "check", category: "database", packages: ["appwrite", "node-appwrite", "react-native-appwrite"], urls: ["cloud.appwrite.io"] },
  { id: "turso", name: "Turso", country: "US (EU region available)", transfer: "check", category: "database", packages: ["@libsql/client", "@tursodatabase/serverless"], urls: [".turso.io"], env: ["TURSO_DATABASE_URL", "TURSO_AUTH_TOKEN"] },
  { id: "upstash", name: "Upstash", country: "US (EU region available)", transfer: "dpf", category: "database", prefixes: ["@upstash/"], urls: [".upstash.io"], env: ["UPSTASH_REDIS_REST_URL", "UPSTASH_VECTOR_REST_URL"] },
  { id: "xata", name: "Xata", country: "US (EU region available)", transfer: "check", category: "database", packages: ["@xata.io/client"], urls: [".xata.sh"], env: ["XATA_API_KEY"] },
  { id: "nhost", name: "Nhost", country: "SE", transfer: "eu", category: "database", prefixes: ["@nhost/"], urls: [".nhost.run"] },
  { id: "aiven", name: "Aiven", country: "FI", transfer: "eu", category: "database", urls: [".aivencloud.com"] },
  { id: "cockroachdb", name: "CockroachDB Cloud", country: "US (EU region available)", transfer: "dpf", category: "database", urls: [".cockroachlabs.cloud"] },
  // Search
  { id: "algolia", name: "Algolia", country: "FR/US", transfer: "check", category: "search", packages: ["algoliasearch"], prefixes: ["@algolia/"], urls: [".algolia.net", ".algolianet.com"], env: ["ALGOLIA_API_KEY"] },
  // Hosting
  { id: "cloudflare", name: "Cloudflare", country: "US", transfer: "dpf", category: "hosting", packages: ["cloudflare"], urls: ["api.cloudflare.com", ".r2.cloudflarestorage.com", ".workers.dev"], files: ["wrangler.toml", "wrangler.json", "wrangler.jsonc"] },
  { id: "digitalocean", name: "DigitalOcean", country: "US (EU region available)", transfer: "dpf", category: "hosting", urls: [".digitaloceanspaces.com", ".ondigitalocean.app", "api.digitalocean.com"] },
  { id: "fly", name: "Fly.io", country: "US (EU region available)", transfer: "dpf", category: "hosting", urls: [".fly.dev"], files: ["fly.toml"] },
  { id: "scaleway", name: "Scaleway", country: "FR", transfer: "eu", category: "hosting", urls: [".scw.cloud"] },
  { id: "ovh", name: "OVHcloud", country: "FR", transfer: "eu", category: "hosting", urls: [".cloud.ovh.net", "api.ovh.com"] },
  // Email
  { id: "mailersend", name: "MailerSend", country: "US", transfer: "dpf", category: "email", packages: ["mailersend"], urls: ["api.mailersend.com", "smtp.mailersend.net"], env: ["MAILERSEND_API_KEY"] },
  { id: "mailjet", name: "Mailjet (Sinch)", country: "FR", transfer: "eu", category: "email", packages: ["node-mailjet"], urls: ["api.mailjet.com", "in-v3.mailjet.com"] },
  { id: "loops", name: "Loops", country: "US", transfer: "dpf", category: "email", marketing: true, packages: ["loops"], urls: ["app.loops.so/api"], env: ["LOOPS_API_KEY"] },
  { id: "sparkpost", name: "SparkPost (Bird)", country: "US (EU region available)", transfer: "check", category: "email", packages: ["sparkpost"], urls: ["api.sparkpost.com", "api.eu.sparkpost.com"] },
  { id: "mandrill", name: "Mailchimp Transactional (Mandrill)", country: "US", transfer: "dpf", category: "email", urls: ["mandrillapp.com"] },
  { id: "plunk", name: "Plunk", country: "BE", transfer: "eu", category: "email", packages: ["@plunk/node"], urls: ["api.useplunk.com"], env: ["PLUNK_API_KEY"] },
  { id: "customerio", name: "Customer.io", country: "US (EU region available)", transfer: "dpf", category: "email", marketing: true, packages: ["customerio-node"], urls: ["track.customer.io", "track-eu.customer.io", "api.customer.io"] },
  { id: "smtp2go", name: "SMTP2GO", country: "NZ", transfer: "check", category: "email", urls: ["api.smtp2go.com", "mail.smtp2go.com"] },
  { id: "mailtrap", name: "Mailtrap (Railsware)", country: "US (EU region available)", transfer: "check", category: "email", packages: ["mailtrap"], urls: ["send.api.mailtrap.io", "live.smtp.mailtrap.io"] },
  { id: "zeptomail", name: "ZeptoMail (Zoho)", country: "IN", transfer: "check", category: "email", packages: ["zeptomail"], urls: ["api.zeptomail.com", "api.zeptomail.eu"] },
  { id: "emailoctopus", name: "EmailOctopus", country: "UK", transfer: "check", category: "email", marketing: true, urls: ["emailoctopus.com/api", "api.emailoctopus.com"] },
  { id: "getresponse", name: "GetResponse", country: "PL", transfer: "eu", category: "email", marketing: true, urls: ["api.getresponse.com"] },
  // Payments
  { id: "paddle", name: "Paddle", country: "UK", transfer: "check", category: "payments", prefixes: ["@paddle/"], urls: ["api.paddle.com", "cdn.paddle.com"], env: ["PADDLE_API_KEY"] },
  { id: "lemonsqueezy", name: "Lemon Squeezy (Stripe)", country: "US", transfer: "check", category: "payments", packages: ["@lemonsqueezy/lemonsqueezy.js"], urls: ["api.lemonsqueezy.com"], env: ["LEMONSQUEEZY_API_KEY", "LEMON_SQUEEZY_API_KEY"] },
  { id: "adyen", name: "Adyen", country: "NL", transfer: "eu", category: "payments", prefixes: ["@adyen/"], urls: [".adyen.com/v"] },
  { id: "klarna", name: "Klarna", country: "SE", transfer: "eu", category: "payments", urls: ["api.klarna.com", "x.klarnacdn.net"] },
  { id: "braintree", name: "Braintree (PayPal)", country: "LU/US", transfer: "check", category: "payments", packages: ["braintree", "braintree-web", "braintree-web-drop-in"], urls: ["api.braintreegateway.com"] },
  { id: "quickpay", name: "QuickPay", country: "DK", transfer: "eu", category: "payments", urls: ["api.quickpay.net"] },
  { id: "nexi", name: "Nexi Checkout (Nets Easy)", country: "DK/IT", transfer: "eu", category: "payments", urls: ["api.dibspayment.eu", "checkout.dibspayment.eu"] },
  { id: "gocardless", name: "GoCardless", country: "UK", transfer: "check", category: "payments", packages: ["gocardless-nodejs"], urls: ["api.gocardless.com"] },
  { id: "square", name: "Square (Block)", country: "US", transfer: "check", category: "payments", packages: ["square", "react-square-web-payments-sdk"], urls: ["connect.squareup.com"] },
  { id: "polar", name: "Polar", country: "US", transfer: "check", category: "payments", prefixes: ["@polar-sh/"], urls: ["api.polar.sh"] },
  { id: "revenuecat", name: "RevenueCat", country: "US", transfer: "check", category: "payments", packages: ["react-native-purchases"], prefixes: ["@revenuecat/"], urls: ["api.revenuecat.com"] },
  { id: "razorpay", name: "Razorpay", country: "IN", transfer: "check", category: "payments", packages: ["razorpay"], urls: ["api.razorpay.com", "checkout.razorpay.com"] },
  // Login and identity
  { id: "workos", name: "WorkOS", country: "US", transfer: "check", category: "auth", prefixes: ["@workos-inc/"], urls: ["api.workos.com"], env: ["WORKOS_API_KEY"] },
  { id: "kinde", name: "Kinde", country: "AU (EU region available)", transfer: "check", category: "auth", prefixes: ["@kinde-oss/"], urls: [".kinde.com"] },
  { id: "stytch", name: "Stytch (Twilio)", country: "US", transfer: "dpf", category: "auth", packages: ["stytch"], prefixes: ["@stytch/"], urls: ["api.stytch.com"], env: ["STYTCH_SECRET"] },
  { id: "okta", name: "Okta", country: "US (EU region available)", transfer: "dpf", category: "auth", prefixes: ["@okta/"], urls: [".okta.com/oauth2", ".okta.com/api", ".okta-emea.com"] },
  { id: "criipto", name: "Criipto (Idura) – MitID and other eIDs", country: "DK", transfer: "eu", category: "auth", prefixes: ["@criipto/"], urls: [".criipto.id"] },
  { id: "descope", name: "Descope", country: "US", transfer: "dpf", category: "auth", prefixes: ["@descope/"], urls: ["api.descope.com"] },
  // Signing
  { id: "penneo", name: "Penneo", country: "DK", transfer: "eu", category: "signing", urls: ["app.penneo.com/api"] },
  { id: "docusign", name: "DocuSign", country: "US (EU region available)", transfer: "check", category: "signing", packages: ["docusign-esign"], urls: ["docusign.net/restapi", "account.docusign.com"] },
  // SMS, push and chat
  { id: "vonage", name: "Vonage (Ericsson)", country: "US", transfer: "dpf", category: "sms", packages: ["nexmo"], prefixes: ["@vonage/"], urls: ["rest.nexmo.com", "api.nexmo.com"] },
  { id: "sinch", name: "Sinch", country: "SE/US", transfer: "check", category: "sms", prefixes: ["@sinch/"], urls: [".api.sinch.com"] },
  { id: "messagebird", name: "Bird (MessageBird)", country: "NL", transfer: "eu", category: "sms", packages: ["messagebird"], urls: ["rest.messagebird.com", "api.bird.com"] },
  { id: "plivo", name: "Plivo", country: "US", transfer: "dpf", category: "sms", packages: ["plivo"], urls: ["api.plivo.com"] },
  { id: "gatewayapi", name: "GatewayAPI (ONLINECITY.IO)", country: "DK", transfer: "eu", category: "sms", urls: ["gatewayapi.com/rest", "gatewayapi.eu/rest"] },
  { id: "onesignal", name: "OneSignal", country: "US", transfer: "dpf", category: "push", packages: ["react-onesignal", "onesignal-node", "react-native-onesignal", "@onesignal/node-onesignal"], urls: ["onesignal.com/api", "api.onesignal.com", "cdn.onesignal.com"] },
  { id: "expo-push", name: "Expo push service", country: "US", transfer: "dpf", category: "push", packages: ["expo-server-sdk"], urls: ["exp.host/--/api"] },
  { id: "slack", name: "Slack (Salesforce)", country: "US", transfer: "dpf", category: "messaging", prefixes: ["@slack/"], urls: ["hooks.slack.com", "slack.com/api"] },
  { id: "discord", name: "Discord", country: "US", transfer: "dpf", category: "messaging", packages: ["discord.js"], urls: ["discord.com/api"] },
  { id: "stream", name: "Stream (GetStream)", country: "NL/US", transfer: "dpf", category: "realtime", packages: ["stream-chat", "stream-chat-react", "getstream"], prefixes: ["@stream-io/"], urls: ["chat.stream-io-api.com"] },
  { id: "ably", name: "Ably", country: "UK", transfer: "check", category: "realtime", packages: ["ably"], urls: ["rest.ably.io"], env: ["ABLY_API_KEY"] },
  { id: "livekit", name: "LiveKit Cloud", country: "US", transfer: "dpf", category: "realtime", urls: [".livekit.cloud"] },
  { id: "daily", name: "Daily", country: "US", transfer: "dpf", category: "realtime", prefixes: ["@daily-co/"], urls: ["api.daily.co"] },
  { id: "zoom", name: "Zoom", country: "US", transfer: "dpf", category: "productivity", prefixes: ["@zoom/"], urls: ["api.zoom.us"] },
  { id: "calendly", name: "Calendly", country: "US", transfer: "dpf", category: "productivity", packages: ["react-calendly"], urls: ["api.calendly.com", "assets.calendly.com"] },
  { id: "microsoft-graph", name: "Microsoft Graph (Microsoft 365)", country: "US (EU Data Boundary)", transfer: "dpf", category: "productivity", packages: ["@microsoft/microsoft-graph-client"], urls: ["graph.microsoft.com"] },
  // Support, customers and forms
  { id: "intercom", name: "Intercom", country: "US (EU region available)", transfer: "dpf", category: "support", packages: ["intercom-client", "react-use-intercom"], prefixes: ["@intercom/"], urls: ["widget.intercom.io", "api.intercom.io"] },
  { id: "zendesk", name: "Zendesk", country: "US (EU region available)", transfer: "dpf", category: "support", packages: ["node-zendesk"], urls: [".zendesk.com/api", "static.zdassets.com"] },
  { id: "crisp", name: "Crisp", country: "FR", transfer: "eu", category: "support", packages: ["crisp-sdk-web", "crisp-api"], urls: ["client.crisp.chat", "api.crisp.chat"] },
  { id: "freshdesk", name: "Freshworks (Freshdesk)", country: "US (EU region available)", transfer: "dpf", category: "support", urls: [".freshdesk.com/api", "wchat.freshchat.com"] },
  { id: "tawk", name: "tawk.to", country: "US", transfer: "check", category: "support", packages: ["@tawk.to/tawk-messenger-react"], urls: ["embed.tawk.to"] },
  { id: "helpscout", name: "Help Scout", country: "US", transfer: "dpf", category: "support", urls: ["api.helpscout.net", "beacon-v2.helpscout.net"] },
  { id: "livechat", name: "LiveChat (Text)", country: "PL/US", transfer: "check", category: "support", prefixes: ["@livechat/"], urls: ["cdn.livechatinc.com", "api.livechatinc.com"] },
  { id: "salesforce", name: "Salesforce", country: "US (EU region available)", transfer: "dpf", category: "crm", packages: ["jsforce"], urls: [".my.salesforce.com", "login.salesforce.com"] },
  { id: "attio", name: "Attio", country: "UK", transfer: "check", category: "crm", urls: ["api.attio.com"] },
  { id: "typeform", name: "Typeform", country: "ES/US", transfer: "check", category: "forms", prefixes: ["@typeform/"], urls: ["api.typeform.com", "embed.typeform.com"] },
  { id: "tally", name: "Tally", country: "BE", transfer: "eu", category: "forms", urls: ["tally.so/widgets", "api.tally.so"] },
  { id: "shopify", name: "Shopify", country: "CA", transfer: "check", category: "commerce", packages: ["@shopify/hydrogen", "@shopify/admin-api-client", "@shopify/storefront-api-client"], prefixes: ["@shopify/shopify-"], urls: [".myshopify.com/admin", ".myshopify.com/api"] },
  { id: "billy", name: "Billy (Shine)", country: "DK", transfer: "eu", category: "accounting", urls: ["api.billysbilling.com"] },
  // Analytics
  { id: "amplitude", name: "Amplitude", country: "US (EU region available)", transfer: "dpf", category: "analytics", packages: ["amplitude-js"], prefixes: ["@amplitude/"], urls: ["api2.amplitude.com", "api.eu.amplitude.com", "cdn.amplitude.com"] },
  { id: "plausible", name: "Plausible", country: "EE", transfer: "eu", category: "analytics", packages: ["next-plausible", "plausible-tracker", "@plausible-analytics/tracker"], urls: ["plausible.io/js", "plausible.io/api"] },
  { id: "fathom", name: "Fathom Analytics", country: "CA", transfer: "check", category: "analytics", packages: ["fathom-client"], urls: ["cdn.usefathom.com"] },
  { id: "heap", name: "Heap (Contentsquare)", country: "US", transfer: "check", category: "analytics", urls: ["cdn.heapanalytics.com", "heapanalytics.com/api"] },
  { id: "fullstory", name: "FullStory", country: "US", transfer: "dpf", category: "tracking", prefixes: ["@fullstory/"], urls: ["edge.fullstory.com"] },
  // Errors and monitoring
  { id: "logrocket", name: "LogRocket", country: "US", transfer: "dpf", category: "monitoring", packages: ["logrocket", "logrocket-react"], urls: ["cdn.logrocket.io", "cdn.lr-ingest.io"] },
  { id: "datadog", name: "Datadog", country: "US (EU region available)", transfer: "dpf", category: "monitoring", packages: ["dd-trace"], prefixes: ["@datadog/"], urls: ["api.datadoghq.com", "api.datadoghq.eu"], env: ["DD_API_KEY"] },
  { id: "newrelic", name: "New Relic", country: "US (EU region available)", transfer: "dpf", category: "monitoring", packages: ["newrelic", "@newrelic/browser-agent"], env: ["NEW_RELIC_LICENSE_KEY"], urls: ["log-api.newrelic.com", "api.newrelic.com"] },
  { id: "bugsnag", name: "Bugsnag (SmartBear)", country: "US", transfer: "check", category: "monitoring", prefixes: ["@bugsnag/"], urls: ["notify.bugsnag.com"] },
  { id: "rollbar", name: "Rollbar", country: "US", transfer: "dpf", category: "monitoring", packages: ["rollbar", "@rollbar/react"], urls: ["api.rollbar.com"] },
  { id: "honeybadger", name: "Honeybadger", country: "US (EU region available)", transfer: "check", category: "monitoring", prefixes: ["@honeybadger-io/"], urls: ["api.honeybadger.io"] },
  { id: "betterstack", name: "Better Stack (Logtail)", country: "check", transfer: "check", category: "monitoring", prefixes: ["@logtail/"], urls: ["in.logs.betterstack.com", "in.logtail.com"] },
  { id: "axiom", name: "Axiom", country: "US (EU region available)", transfer: "dpf", category: "monitoring", packages: ["next-axiom"], prefixes: ["@axiomhq/"], urls: ["api.axiom.co"] },
  { id: "raygun", name: "Raygun", country: "NZ", transfer: "check", category: "monitoring", packages: ["raygun", "raygun4js"], urls: ["api.raygun.com"] },
  { id: "flare", name: "Flare (Spatie)", country: "BE", transfer: "eu", category: "monitoring", prefixes: ["@flareapp/"], urls: ["flareapp.io/api"] },
  { id: "launchdarkly", name: "LaunchDarkly", country: "US (EU region available)", transfer: "dpf", category: "feature-flags", packages: ["launchdarkly-js-client-sdk", "launchdarkly-react-client-sdk"], prefixes: ["@launchdarkly/"], urls: ["app.launchdarkly.com/api"] },
  // Files, content, maps and jobs
  { id: "imagekit", name: "ImageKit", country: "IN/US", transfer: "check", category: "storage", packages: ["imagekit", "imagekitio-react", "imagekitio-next"], prefixes: ["@imagekit/"], urls: ["upload.imagekit.io", "ik.imagekit.io"] },
  { id: "bunny", name: "bunny.net", country: "SI", transfer: "eu", category: "storage", urls: ["storage.bunnycdn.com", "video.bunnycdn.com", ".b-cdn.net"] },
  { id: "backblaze", name: "Backblaze B2", country: "US (EU region available)", transfer: "dpf", category: "storage", urls: [".backblazeb2.com"] },
  { id: "mux", name: "Mux", country: "US", transfer: "dpf", category: "storage", prefixes: ["@mux/"], urls: ["api.mux.com"] },
  { id: "dropbox", name: "Dropbox", country: "US", transfer: "dpf", category: "storage", packages: ["dropbox"], urls: ["api.dropboxapi.com", "content.dropboxapi.com"] },
  { id: "sanity", name: "Sanity", country: "US/NO", transfer: "check", category: "cms", packages: ["next-sanity"], prefixes: ["@sanity/"], urls: [".api.sanity.io"] },
  { id: "contentful", name: "Contentful", country: "DE/US (EU storage on request)", transfer: "check", category: "cms", packages: ["contentful", "contentful-management"], urls: ["cdn.contentful.com", "api.contentful.com"] },
  { id: "mapbox", name: "Mapbox", country: "US", transfer: "dpf", category: "maps", packages: ["mapbox-gl"], prefixes: ["@mapbox/"], urls: ["api.mapbox.com"] },
  { id: "inngest", name: "Inngest", country: "US", transfer: "check", category: "jobs", packages: ["inngest"], urls: ["inn.gs/e"] },
  { id: "trigger-dev", name: "Trigger.dev", country: "UK", transfer: "check", category: "jobs", prefixes: ["@trigger.dev/"], urls: ["api.trigger.dev"] },
  { id: "openstreetmap", name: "OpenStreetMap (Nominatim address search)", country: "UK", transfer: "check", category: "maps", urls: ["nominatim.openstreetmap.org"] },
  // More AI services found in public code
  { id: "cerebras", name: "Cerebras", country: "US", transfer: "check", category: "ai", packages: ["@cerebras/cerebras_cloud_sdk", "@ai-sdk/cerebras"], urls: ["api.cerebras.ai"], env: ["CEREBRAS_API_KEY"] },
  { id: "jina", name: "Jina AI", country: "check", transfer: "check", category: "ai", urls: ["api.jina.ai"], env: ["JINA_API_KEY"] },
  { id: "tavily", name: "Tavily", country: "US", transfer: "check", category: "ai", packages: ["@tavily/core", "@tavily/ai-sdk"], urls: ["api.tavily.com"], env: ["TAVILY_API_KEY"] },
  { id: "exa", name: "Exa", country: "US", transfer: "check", category: "ai", packages: ["exa-js"], urls: ["api.exa.ai"], env: ["EXA_API_KEY"] },
  { id: "google-recaptcha", name: "Google reCAPTCHA", country: "US", transfer: "dpf", category: "security", packages: ["react-google-recaptcha", "react-google-recaptcha-v3"], urls: ["google.com/recaptcha"] },
  { id: "hcaptcha", name: "hCaptcha", country: "US", transfer: "dpf", category: "security", prefixes: ["@hcaptcha/"], urls: ["hcaptcha.com/1/api.js", "hcaptcha.com/siteverify", "api.hcaptcha.com"] },
];

// The same vendors in other languages: package names in their manifests and the modules code imports.
// See ecoMatches in deps.js for the entry formats. Only official or widely used SDKs are listed.
const ECO = {
  supabase: { py: ["supabase"], go: ["github.com/supabase-community/supabase-go"], dotnet: ["Supabase"], java: [] },
  firebase: { py: ["firebase-admin"], go: ["firebase.google.com/go"], php: ["kreait/firebase-php"], java: ["com.google.firebase:*", "com.google.firebase"], dotnet: ["FirebaseAdmin"] },
  aws: { py: ["boto3", "botocore", "aioboto3"], go: ["github.com/aws/aws-sdk-go", "github.com/aws/aws-sdk-go-v2"], rb: ["aws-sdk*"], php: ["aws/aws-sdk-php"], java: ["software.amazon.awssdk:*", "com.amazonaws:*", "software.amazon.awssdk", "com.amazonaws"], dotnet: ["AWSSDK.*", "Amazon"] },
  mongodb: { py: ["pymongo", "motor", "mongoengine"], go: ["go.mongodb.org/mongo-driver"], rb: ["mongo", "mongoid"], php: ["mongodb/mongodb"], java: ["org.mongodb:*", "com.mongodb"], dotnet: ["MongoDB.Driver", "MongoDB"] },
  stripe: { py: ["stripe"], go: ["github.com/stripe/stripe-go"], rb: ["stripe", "payify"], php: ["stripe/stripe-php"], java: ["com.stripe:stripe-java", "com.stripe"], dotnet: ["Stripe.net", "Stripe"] },
  mollie: { py: ["mollie-api-python", "import:mollie"], php: ["mollie/mollie-api-php", "mollie/laravel-mollie"] },
  paypal: { py: ["paypalrestsdk", "paypal-checkout-serversdk", "import:paypalcheckoutsdk"], php: ["paypal/rest-api-sdk-php", "paypal/paypal-checkout-sdk"], java: ["com.paypal.sdk:*", "com.paypal"], dotnet: ["PayPalCheckoutSdk"] },
  resend: { py: ["resend"], go: ["github.com/resend/resend-go"], rb: ["resend"], php: ["resend/resend-php", "resend/resend-laravel"], java: ["com.resend:*", "com.resend"], dotnet: ["Resend"] },
  sendgrid: { py: ["sendgrid"], go: ["github.com/sendgrid/sendgrid-go"], rb: ["sendgrid-ruby"], php: ["sendgrid/sendgrid"], java: ["com.sendgrid:*", "com.sendgrid"], dotnet: ["SendGrid"] },
  postmark: { py: ["postmarker"], rb: ["postmark", "postmark-rails"], php: ["wildbit/postmark-php"], dotnet: ["Postmark"] },
  mailgun: { rb: ["mailgun-ruby"], php: ["mailgun/mailgun-php"], go: ["github.com/mailgun/mailgun-go"] },
  brevo: { py: ["brevo-python", "sib-api-v3-sdk"], php: ["getbrevo/brevo-php", "sendinblue/api-v3-sdk"] },
  mailchimp: { py: ["mailchimp-marketing", "mailchimp3"], php: ["mailchimp/marketing"] },
  twilio: { py: ["twilio"], go: ["github.com/twilio/twilio-go"], rb: ["twilio-ruby"], php: ["twilio/sdk"], java: ["com.twilio.sdk:*", "com.twilio"], dotnet: ["Twilio"] },
  openai: { py: ["openai", "langchain-openai", "import:langchain_openai", "llama-index-llms-openai"], go: ["github.com/openai/openai-go", "github.com/sashabaranov/go-openai"], rb: ["ruby-openai", "openai"], php: ["openai-php/client", "openai-php/laravel"], java: ["com.openai:*", "com.openai"], dotnet: ["OpenAI"] },
  anthropic: { py: ["anthropic", "langchain-anthropic", "import:langchain_anthropic"], go: ["github.com/anthropics/anthropic-sdk-go"], rb: ["anthropic"], java: ["com.anthropic:*", "com.anthropic"], dotnet: ["Anthropic"] },
  "google-ai": { py: ["google-generativeai", "google-genai", "import:google.generativeai", "import:google.genai", "langchain-google-genai", "import:langchain_google_genai"], go: ["github.com/google/generative-ai-go", "google.golang.org/genai"], java: ["com.google.genai:*", "com.google.genai"] },
  mistral: { py: ["mistralai", "langchain-mistralai", "import:langchain_mistralai"] },
  bedrock: { py: ["langchain-aws", "import:langchain_aws"], java: ["software.amazon.awssdk:bedrockruntime"], dotnet: ["AWSSDK.BedrockRuntime"] },
  "azure-openai": { py: ["import:openai.lib.azure"], java: ["com.azure:azure-ai-openai"], dotnet: ["Azure.AI.OpenAI"] },
  "vertex-ai": { py: ["google-cloud-aiplatform", "langchain-google-vertexai", "import:vertexai", "import:langchain_google_vertexai"], java: ["com.google.cloud:google-cloud-vertexai"], go: ["cloud.google.com/go/vertexai"] },
  together: { py: ["together", "langchain-together"] },
  replicate: { py: ["replicate"] },
  huggingface: { py: [] },
  cohere: { py: ["cohere", "langchain-cohere"], go: ["github.com/cohere-ai/cohere-go"] },
  ollama: { py: ["ollama", "langchain-ollama", "import:langchain_ollama"], go: ["github.com/ollama/ollama"] },
  deepgram: { py: ["deepgram-sdk"], go: ["github.com/deepgram/deepgram-go-sdk"] },
  assemblyai: { py: ["assemblyai"] },
  pinecone: { py: ["pinecone", "pinecone-client", "langchain-pinecone"], go: ["github.com/pinecone-io/go-pinecone"] },
  weaviate: { py: ["weaviate-client"], go: ["github.com/weaviate/weaviate-go-client"] },
  qdrant: { py: ["qdrant-client", "langchain-qdrant"], go: ["github.com/qdrant/go-client"] },
  langfuse: { py: ["langfuse"] },
  helicone: { py: ["helicone"] },
  litellm: { py: ["litellm"] },
  tilores: { py: ["tilores", "tilores-langchain", "import:tilores", "import:tilores_langchain"] },
  "google-apis": { py: ["google-api-python-client", "import:googleapiclient"], go: ["google.golang.org/api"], php: ["google/apiclient"], java: ["com.google.api-client:*", "com.google.apis:*"] },
  airtable: { py: ["pyairtable"] },
  notion: { py: ["notion-client"] },
  auth0: { py: ["auth0-python", "import:auth0"], go: ["github.com/auth0/go-auth0"], rb: ["omniauth-auth0", "auth0"], php: ["auth0/auth0-php", "auth0/login"], java: ["com.auth0:*", "com.auth0"], dotnet: ["Auth0.*", "Auth0"] },
  clerk: { py: ["clerk-backend-api", "import:clerk_backend_api"], go: ["github.com/clerk/clerk-sdk-go"] },
  sentry: { py: ["sentry-sdk"], go: ["github.com/getsentry/sentry-go"], rb: ["sentry-ruby", "sentry-rails"], php: ["sentry/sentry", "sentry/sentry-laravel", "sentry/sentry-symfony"], java: ["io.sentry:*", "io.sentry"], dotnet: ["Sentry*", "Sentry"] },
  posthog: { py: ["posthog"], go: ["github.com/posthog/posthog-go"], rb: ["posthog-ruby"], php: ["posthog/posthog-php"], java: ["com.posthog:*", "com.posthog.java:*", "com.posthog"], dotnet: ["PostHog*", "PostHog"] },
  mixpanel: { py: ["mixpanel"], go: ["github.com/mixpanel/mixpanel-go"], rb: ["mixpanel-ruby"], php: ["mixpanel/mixpanel-php"], java: ["com.mixpanel:*", "com.mixpanel"] },
  segment: { py: ["segment-analytics-python", "analytics-python", "import:segment.analytics"], go: ["github.com/segmentio/analytics-go"], rb: ["analytics-ruby"], php: ["segmentio/analytics-php"], java: ["com.segment.analytics.java:*", "com.segment.analytics"] },
  hubspot: { py: ["hubspot-api-client", "import:hubspot"], php: ["hubspot/api-client"] },
  cloudinary: { py: ["cloudinary"], rb: ["cloudinary"], php: ["cloudinary/cloudinary_php"], java: ["com.cloudinary:*", "com.cloudinary"], dotnet: ["CloudinaryDotNet"] },
  elevenlabs: { py: ["elevenlabs"] },
  "google-maps": { py: ["googlemaps"], php: ["googlemaps/google-maps-services-php"], java: ["com.google.maps:*", "com.google.maps"], go: ["googlemaps.github.io/maps"] },
  pusher: { py: ["pusher"], rb: ["pusher"], php: ["pusher/pusher-php-server"], java: ["com.pusher:*", "com.pusher"], dotnet: ["PusherServer"], go: ["github.com/pusher/pusher-http-go"] },
  telegram: { py: ["python-telegram-bot", "pyTelegramBotAPI", "aiogram", "import:telegram", "import:telebot"], go: ["github.com/go-telegram-bot-api/telegram-bot-api"], php: ["irazasyed/telegram-bot-sdk"] },
  groq: { py: ["groq", "langchain-groq", "import:groq", "import:langchain_groq"] },
  langsmith: { py: ["langsmith"] },
  xero: { py: ["xero-python"], php: ["xeroapi/xero-php-oauth2", "calcinai/xero-php", "webfox/laravel-xero-oauth2"] },
  clicksend: { php: ["clicksend/clicksend-php"], py: ["clicksend-client"] },
  heroku: { py: ["django-heroku"] },
  make: { rb: ["integromat"] },
  convex: { py: ["convex"] },
  appwrite: { py: ["appwrite"], rb: ["appwrite"], php: ["appwrite/appwrite"], dotnet: ["Appwrite"] },
  turso: { go: ["github.com/tursodatabase/libsql-client-go"] },
  upstash: { py: ["upstash-redis", "upstash-vector"] },
  xata: { py: ["xata"] },
  algolia: { py: ["algoliasearch"], go: ["github.com/algolia/algoliasearch-client-go"], rb: ["algolia", "algoliasearch-rails"], php: ["algolia/algoliasearch-client-php"], java: ["com.algolia:algoliasearch", "com.algolia"], dotnet: ["Algolia.Search"] },
  cloudflare: { py: ["cloudflare"], go: ["github.com/cloudflare/cloudflare-go"] },
  digitalocean: { go: ["github.com/digitalocean/godo"] },
  scaleway: { go: ["github.com/scaleway/scaleway-sdk-go"] },
  mailersend: { py: ["mailersend"], go: ["github.com/mailersend/mailersend-go"], rb: ["mailersend-ruby"], php: ["mailersend/mailersend", "mailersend/laravel-driver"] },
  mailjet: { py: ["mailjet-rest"], go: ["github.com/mailjet/mailjet-apiv3-go"], rb: ["mailjet"], php: ["mailjet/mailjet-apiv3-php"], java: ["com.mailjet:mailjet-client", "com.mailjet"], dotnet: ["Mailjet.Api", "Mailjet.Client"] },
  sparkpost: { py: ["sparkpost"], php: ["sparkpost/sparkpost"] },
  mandrill: { py: ["mailchimp-transactional", "import:mailchimp_transactional"], php: ["mailchimp/transactional"] },
  customerio: { py: ["customerio"], rb: ["customerio"] },
  mailtrap: { py: ["mailtrap"], rb: ["mailtrap"], php: ["railsware/mailtrap-php"] },
  paddle: { py: ["paddle-python-sdk", "import:paddle_billing"], php: ["paddlehq/paddle-php-sdk", "laravel/cashier-paddle"] },
  lemonsqueezy: { php: ["lemonsqueezy/laravel"] },
  adyen: { py: ["Adyen", "import:Adyen"], go: ["github.com/adyen/adyen-go-api-library"], rb: ["adyen-ruby-api-library"], php: ["adyen/php-api-library"], java: ["com.adyen:adyen-java-api-library", "com.adyen"], dotnet: ["Adyen"] },
  braintree: { py: ["braintree"], go: ["github.com/braintree-go/braintree-go"], rb: ["braintree"], php: ["braintree/braintree_php"], java: ["com.braintreepayments.gateway:braintree-java", "com.braintreegateway"], dotnet: ["Braintree"] },
  quickpay: { rb: ["quickpay-ruby-client"], php: ["quickpay/quickpay-php-client"] },
  gocardless: { py: ["gocardless-pro"], go: ["github.com/gocardless/gocardless-pro-go"], rb: ["gocardless_pro"], php: ["gocardless/gocardless-pro"], java: ["com.gocardless:gocardless-pro", "com.gocardless"], dotnet: ["GoCardless"] },
  square: { py: ["squareup", "import:square"], rb: ["square.rb"], php: ["square/square"], java: ["com.squareup:square", "com.squareup.square"], dotnet: ["Square"] },
  polar: { py: ["polar-sdk"] },
  razorpay: { py: ["razorpay"], go: ["github.com/razorpay/razorpay-go"], rb: ["razorpay"], php: ["razorpay/razorpay"], java: ["com.razorpay:razorpay-java", "com.razorpay"] },
  workos: { py: ["workos"], go: ["github.com/workos/workos-go"], rb: ["workos"], php: ["workos/workos-php"], dotnet: ["WorkOS.net", "WorkOS"] },
  kinde: { py: ["kinde-python-sdk", "import:kinde_sdk"], rb: ["kinde_sdk"], php: ["kinde-oss/kinde-auth-php"] },
  stytch: { py: ["stytch"], go: ["github.com/stytchauth/stytch-go"], rb: ["stytch"] },
  okta: { py: ["okta"], go: ["github.com/okta/okta-sdk-golang"], php: ["okta/sdk"], java: ["com.okta.sdk:okta-sdk-api", "com.okta.spring:okta-spring-boot-starter", "com.okta"], dotnet: ["Okta.Sdk", "Okta.AspNetCore"] },
  descope: { py: ["descope"], go: ["github.com/descope/go-sdk"] },
  penneo: { php: ["penneo/penneo-sdk-php"] },
  docusign: { py: ["docusign-esign"], rb: ["docusign_esign"], php: ["docusign/esign-client"], java: ["com.docusign:docusign-esign-java", "com.docusign"], dotnet: ["DocuSign.eSign.dll", "DocuSign.eSign"] },
  vonage: { py: ["vonage"], go: ["github.com/vonage/vonage-go-sdk"], rb: ["vonage"], php: ["vonage/client", "laravel/vonage-notification-channel"], java: ["com.vonage:server-sdk", "com.vonage"], dotnet: ["Vonage"] },
  sinch: { py: ["sinch"] },
  messagebird: { py: ["messagebird"], rb: ["messagebird-rest"], php: ["messagebird/php-rest-api"] },
  plivo: { py: ["plivo"], go: ["github.com/plivo/plivo-go"], rb: ["plivo"], php: ["plivo/plivo-php"], java: ["com.plivo:plivo-java", "com.plivo"], dotnet: ["Plivo"] },
  onesignal: { py: ["onesignal-sdk"] },
  slack: { py: ["slack-sdk", "slack-bolt"], go: ["github.com/slack-go/slack"], rb: ["slack-ruby-client"], java: ["com.slack.api:slack-api-client", "com.slack.api"] },
  discord: { py: ["discord.py", "import:discord"], go: ["github.com/bwmarrin/discordgo"] },
  stream: { py: ["stream-chat"], go: ["github.com/GetStream/stream-chat-go"] },
  ably: { py: ["ably"], go: ["github.com/ably/ably-go"], rb: ["ably"], php: ["ably/ably-php"], dotnet: ["ably.io", "IO.Ably"] },
  "microsoft-graph": { py: ["msgraph-sdk", "import:msgraph"], go: ["github.com/microsoftgraph/msgraph-sdk-go"], php: ["microsoft/microsoft-graph"], java: ["com.microsoft.graph:microsoft-graph", "com.microsoft.graph"], dotnet: ["Microsoft.Graph"] },
  intercom: { py: ["python-intercom", "import:intercom"], go: ["github.com/intercom/intercom-go"], rb: ["intercom", "intercom-rails"], php: ["intercom/intercom-php"], dotnet: ["Intercom.Dotnet.Client", "Intercom"] },
  zendesk: { py: ["zenpy"], rb: ["zendesk_api"], php: ["zendesk/zendesk_api_client_php"] },
  salesforce: { py: ["simple-salesforce"], rb: ["restforce"] },
  shopify: { py: ["ShopifyAPI", "import:shopify"], rb: ["shopify_api"], php: ["shopify/shopify-api"] },
  amplitude: { py: ["amplitude-analytics", "import:amplitude"], rb: ["amplitude-api"], java: ["com.amplitude:java-sdk", "com.amplitude"] },
  datadog: { py: ["ddtrace", "datadog", "datadog-api-client"], go: ["github.com/DataDog/dd-trace-go", "github.com/DataDog/datadog-go", "gopkg.in/DataDog/dd-trace-go.v1"], rb: ["ddtrace", "datadog"], php: ["datadog/dd-trace"], java: ["com.datadoghq:dd-trace-api", "datadog.trace.api"], dotnet: ["Datadog.Trace"] },
  cerebras: { py: ["cerebras-cloud-sdk", "import:cerebras"] },
  tavily: { py: ["tavily-python", "import:tavily"] },
  exa: { py: ["exa-py", "import:exa_py"] },
  newrelic: { py: ["newrelic"], go: ["github.com/newrelic/go-agent"], rb: ["newrelic_rpm"], java: ["com.newrelic.agent.java:newrelic-api", "com.newrelic.api"], dotnet: ["NewRelic.Agent.Api", "NewRelic.Api.Agent"] },
  bugsnag: { py: ["bugsnag"], go: ["github.com/bugsnag/bugsnag-go"], rb: ["bugsnag"], php: ["bugsnag/bugsnag", "bugsnag/bugsnag-laravel"], java: ["com.bugsnag:bugsnag", "com.bugsnag"], dotnet: ["Bugsnag"] },
  rollbar: { py: ["rollbar"], go: ["github.com/rollbar/rollbar-go"], rb: ["rollbar"], php: ["rollbar/rollbar", "rollbar/rollbar-laravel"], java: ["com.rollbar:rollbar-java", "com.rollbar"], dotnet: ["Rollbar"] },
  honeybadger: { py: ["honeybadger"], go: ["github.com/honeybadger-io/honeybadger-go"], rb: ["honeybadger"], php: ["honeybadger-io/honeybadger-php", "honeybadger-io/honeybadger-laravel"] },
  betterstack: { py: ["logtail-python", "import:logtail"], rb: ["logtail", "logtail-rails"], php: ["logtail/monolog-logtail"] },
  axiom: { py: ["axiom-py"], go: ["github.com/axiomhq/axiom-go"] },
  raygun: { py: ["raygun4py"], rb: ["raygun4ruby"], php: ["mindscape/raygun4php"], dotnet: ["Mindscape.Raygun4Net.AspNetCore", "Mindscape.Raygun4Net"] },
  flare: { php: ["spatie/laravel-ignition", "spatie/laravel-flare", "facade/ignition"] },
  launchdarkly: { py: ["launchdarkly-server-sdk", "import:ldclient"], go: ["github.com/launchdarkly/go-server-sdk"], rb: ["launchdarkly-server-sdk"], php: ["launchdarkly/server-sdk"], java: ["com.launchdarkly:launchdarkly-java-server-sdk", "com.launchdarkly"], dotnet: ["LaunchDarkly.ServerSdk", "LaunchDarkly.Sdk"] },
  imagekit: { py: ["imagekitio"], rb: ["imagekitio"], php: ["imagekit/imagekit"] },
  backblaze: { py: ["b2sdk"] },
  mux: { py: ["mux-python"], go: ["github.com/muxinc/mux-go"], rb: ["mux_ruby"], php: ["muxinc/mux-php"] },
  dropbox: { py: ["dropbox"], java: ["com.dropbox.core:dropbox-core-sdk", "com.dropbox.core"] },
  contentful: { py: ["contentful"], rb: ["contentful"], php: ["contentful/contentful"], java: ["com.contentful.java:java-sdk", "com.contentful.java"], dotnet: ["contentful.csharp", "Contentful.Core"] },
  inngest: { py: ["inngest"], go: ["github.com/inngest/inngestgo"] },
};
for (const v of VENDORS) if (ECO[v.id]) v.eco = ECO[v.id];

/**
 * Detects vendors from package manifests and imports (JavaScript and the languages in deps.js), URLs, env names and
 * config files. `extra`: vendors the team defined itself in privacy.yaml (custom: true), matched by packages and URLs.
 */
export function detectVendors(files, extra = []) {
  const VENDORS_ALL = [...VENDORS, ...extra];
  const byDep = new Map(); // the same few packages are imported again and again
  const ofImport = (dep, base) => {
    if (!byDep.has(dep)) byDep.set(dep, VENDORS_ALL.filter((v) => (v.packages || []).includes(dep) || (v.packages || []).includes(base) || (v.prefixes || []).some((p) => dep.startsWith(p))));
    return byDep.get(dep);
  };
  const found = new Map();
  const hit = (v, file, line, how) => {
    if (!found.has(v.id)) found.set(v.id, { ...v, evidence: [] });
    const e = found.get(v.id).evidence;
    const same = e.findIndex((x) => x.file === file);
    if (same > -1) { if (e[same].how.startsWith("type import") && !how.startsWith("type import")) e[same] = { file, line, how }; return; }
    if (e.length < 25) e.push({ file, line, how });
  };
  // Every URL ends its host in .com, .io, .eu …: a file without that ending cannot name the vendor.
  const ending = (u) => u.match(/\.[a-z]+(?=[^a-z.]|$)/)?.[0] ?? "";
  const signs = VENDORS_ALL.map((v) => ({ v, files: v.files || [], urls: (v.urls || []).map((u) => [u, ending(u)]), code: v.code || [], env: v.env || [] }));
  const endings = [...new Set(signs.flatMap((s) => s.urls.map(([, e]) => e)))];
  for (const f of files) {
    const base = f.path.split("/").pop();
    if (base === "package.json") {
      let deps = {};
      // Development dependencies (test tools, type packages, a dev-only SDK) are not where users' data goes.
      try { const j = JSON.parse(f.text); deps = { ...j.dependencies, ...j.peerDependencies }; } catch { /* ignore */ }
      for (const dep of Object.keys(deps)) for (const v of VENDORS_ALL)
        if ((v.packages || []).includes(dep) || (v.prefixes || []).some((p) => dep.startsWith(p))) hit(v, f.path, lineOf(f, `"${dep}"`), `package ${dep}`);
      continue;
    }
    // Manifests of other languages: requirements.txt, pyproject.toml, go.mod, Gemfile, composer.json, pom.xml …
    const meco = manifestEco(base);
    if (meco) {
      for (const [dep, line] of manifestDeps(meco, f)) for (const v of VENDORS) if (ecoMatches(v.eco?.[meco], meco, dep, "dep")) hit(v, f.path, line, `package ${dep}`);
      continue;
    }
    if (/\.(md|mdx|txt)$/i.test(f.path)) continue; // documentation is not code
    // Translations and UI texts mention vendors ("smtp.gmail.com" as a placeholder) without using them.
    if (/(^|\/)(messages|locales?|i18n|lang|translations?)\/[\w-]+\.(json|ya?ml|po|properties)$/i.test(f.path)) continue;
    const ceco = codeEco(f.path);
    if (ceco) for (const [mod, line] of codeImports(ceco, f)) for (const v of VENDORS) if (ecoMatches(v.eco?.[ceco], ceco, mod, "import")) hit(v, f.path, line, `import ${mod}`);
    // Imports in code, incl. Deno/edge functions: from "x", require("x"), "npm:x", "esm.sh/x"
    if (/\.(m?[jt]sx?|cjs|vue|svelte|astro)$/.test(f.path)) {
      f.lines.forEach((l, i) => {
        if (!/from|require|import/.test(l) || /^\s*(\/\/|\*|\/\*)/.test(l)) return; // a commented-out import is not used
        for (const m of l.matchAll(/(?:from\s+|require\(\s*|import\(\s*)["'`](?:npm:|https:\/\/esm\.sh\/|https:\/\/cdn\.skypack\.dev\/)?(@?[\w.-]+(?:\/[\w.-]+)?)(?:@[\w.^~-]+)?[^"'`]*["'`]/g)) {
          const dep = m[1];
          const base = dep.startsWith("@") ? dep.split("/").slice(0, 2).join("/") : dep.split("/")[0];
          // "import type" only borrows the vendor's types: weaker evidence than code that uses it.
          const typeOnly = /^\s*import\s+type\b/.test(l);
          for (const v of ofImport(dep, base)) hit(v, f.path, i + 1, `${typeOnly ? "type import" : "import"} ${dep}`);
        }
      });
    }
    const has = new Set(endings.filter((e) => f.text.includes(e))), isEnv = /^\.env/.test(base);
    for (const { v, files, urls, code, env } of signs) {
      if (files.includes(base)) hit(v, f.path, 1, `config file ${base}`);
      for (const [u, end] of urls) if (has.has(end)) { const ln = urlLine(f, u); if (ln) hit(v, f.path, ln, `URL ${u}`); }
      for (const re of code) { if (!re.test(f.text)) continue; const i = f.lines.findIndex((l) => re.test(l)); if (i > -1) hit(v, f.path, i + 1, "API call"); }
      if (isEnv) for (const name of env) { const ln = lineOf(f, name + "="); if (ln) hit(v, f.path, ln, `env ${name}`); }
    }
  }
  // Python, Go, Java and .NET import what they use: a package in the manifest that no file imports is not in use
  // (Ruby and PHP load packages without imports, so there the manifest stays enough).
  const importing = new Set(files.map((f) => codeEco(f.path)).filter((e) => e && e !== "rb"));
  // The same for JavaScript: a package.json entry that no source file imports (and no URL or config shows) is not in use.
  if (files.some((f) => /\.(m?[jt]sx?|cjs|vue|svelte|astro)$/.test(f.path) && !/\.d\.ts$/.test(f.path))) {
    for (const [id, v] of found) if (v.evidence.length && v.evidence.every((e) => /^package /.test(e.how) && /(^|\/)package\.json$/.test(e.file))) found.delete(id);
  }
  for (const [id, v] of found) {
    const ev = v.evidence;
    const manifestOnly = ev.length > 0 && ev.every((e) => /^package /.test(e.how) && ["py", "go", "java", "dotnet"].includes(manifestEco(e.file.split("/").pop())) && importing.has(manifestEco(e.file.split("/").pop())));
    if (manifestOnly) found.delete(id);
  }
  // The general Google APIs entry only when no specific Google API was recognised.
  if (found.has("google-apis") && ["google-calendar", "google-drive", "gmail", "google-sheets"].some((id) => found.has(id))) found.delete("google-apis");
  const list = [...found.values()];
  for (const v of list) v.evidence = v.evidence.map((x, i) => [x, i]).sort((a, b) => evidenceRank(a[0]) - evidenceRank(b[0]) || a[1] - b[1]).map(([x]) => x).slice(0, 5);
  for (const v of list) { const h = hostingOf(v.id, files); if (h) Object.assign(v, h); }
  return list;
}

/**
 * Where a vendor actually runs, when the code or config says so: a self-hosted instance (its own URL, not the vendor's
 * cloud) or the vendor's EU region. Only clear signals count; otherwise the catalogue's country stands.
 */
const HOSTING = {
  supabase: { cloud: /\.supabase\.(co|in)\b/, url: /(SUPABASE_URL\s*=\s*|createClient\(\s*["'`])(https?:\/\/[^"'`\s]+)/ },
  posthog: { cloud: /posthog\.com\b/, eu: /(^|\.)eu(\.i)?\.posthog\.com\b/, url: /(api_host\s*[:=]\s*["'`]|POSTHOG_HOST\s*=\s*)(https?:\/\/[^"'`\s]+)/ },
  sentry: { cloud: /\.sentry\.io\b/, eu: /\.de\.sentry\.io\b/, url: /(dsn\s*[:=]\s*["'`]|SENTRY_DSN\s*=\s*)(https?:\/\/[^"'`\s]+)/ },
};
/** Strength of one piece of evidence, lower is stronger: code that calls the vendor, then the dependency, then config and URLs,
 *  then env files – and env example files last, since they only show a variable someone might set. */
export const isEnvExample = (file) => /(^|\/)\.env\.(sample|example|template|dist|defaults?)$|(^|\/)\.env-(sample|example)$/i.test(file);
export function evidenceRank(e) {
  const how = String(e.how ?? "");
  if (how.startsWith("import") || how === "API call") return 0;
  if (how.startsWith("package")) return 1;
  if (how.startsWith("config file") || how.startsWith("URL") || how.startsWith("type import")) return 2;
  return isEnvExample(e.file) ? 4 : 3;
}

export function hostingOf(id, files) {
  const spec = HOSTING[id];
  if (!spec) return null;
  const hosts = [];
  for (const f of files) if (spec.url.test(f.text)) f.lines.forEach((l, i) => {
    const m = l.match(spec.url);
    if (m && !/\$\{|process\.env|import\.meta/.test(m[2])) { try { hosts.push({ host: new URL(m[2]).hostname, file: f.path, line: i + 1 }); } catch { /* not a URL */ } }
  });
  if (!hosts.length) return null;
  if (spec.eu && hosts.every((h) => spec.eu.test(h.host))) return { country: "EU", transfer: "eu", hosting: `EU region (${hosts[0].host})` };
  const own = hosts.filter((h) => !spec.cloud.test(h.host) && !/^(localhost|127\.|0\.0\.0\.0)/.test(h.host));
  if (own.length && own.length === hosts.filter((h) => !/^(localhost|127\.|0\.0\.0\.0)/.test(h.host)).length)
    return { country: "self-hosted", transfer: "self-hosted", hosting: `self-hosted at ${own[0].host} – set country in privacy.yaml`, hostingEvidence: `${own[0].file}:${own[0].line}` };
  return null;
}

/** The first line that uses the address. A comment is not use: default config files name SendGrid and Clerk in theirs. */
function urlLine(f, needle) {
  if (!f.text.includes(needle)) return 0;
  return f.lines.findIndex((l) => l.includes(needle) && !/^\s*(\/\/|#(?!\{)|\*|\/\*|<!--|--\s)/.test(l)) + 1;
}

function lineOf(f, needle) {
  if (!f.text.includes(needle)) return 0; // most files name no vendor at all: one look at the whole text is enough
  const i = f.lines.findIndex((l) => l.includes(needle));
  return i > -1 ? i + 1 : 0;
}
