// Vendor catalogue: who receives data, where the company is, and the transfer basis.
// transfer: "eu" = EU/EEA company, "dpf" = certified under the EU-US Data Privacy Framework (verified list),
//           "check" = non-EU company – check the DPF list or sign SCCs before relying on it,
//           "local" = a device on the user's own network (no transfer, but someone else may see or hear the data).
// subjects: "children" when the source is known to hold data about children (stricter rules, Art. 8 and recital 38).

import { codeEco, codeImports, ecoMatches, manifestDeps, manifestEco } from "./deps.js";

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
  { id: "brevo", name: "Brevo", country: "FR", transfer: "eu", category: "email", packages: ["@getbrevo/brevo", "sib-api-v3-sdk"], urls: ["api.brevo.com", "api.sendinblue.com", "smtp-relay.brevo.com"], env: ["BREVO_API_KEY", "SENDINBLUE_API_KEY"] },
  { id: "mailchimp", name: "Mailchimp (Intuit)", country: "US", transfer: "dpf", category: "email", marketing: true, prefixes: ["@mailchimp/"], urls: ["api.mailchimp.com"] },
  { id: "klaviyo", name: "Klaviyo", country: "US", transfer: "check", category: "email", marketing: true, packages: ["klaviyo-api"], urls: ["a.klaviyo.com"] },
  { id: "mailerlite", name: "MailerLite", country: "LT", transfer: "eu", category: "email", marketing: true, packages: ["@mailerlite/mailerlite-nodejs"], urls: ["connect.mailerlite.com"] },
  { id: "kit", name: "Kit (ConvertKit)", country: "US", transfer: "check", category: "email", marketing: true, urls: ["api.convertkit.com", "api.kit.com"] },
  { id: "activecampaign", name: "ActiveCampaign", country: "US", transfer: "check", category: "email", marketing: true, packages: ["@activecampaign/activecampaign-api"], urls: ["api-us1.com"] },
  { id: "twilio", name: "Twilio", country: "US", transfer: "dpf", urls: ["api.twilio.com"], category: "sms", packages: ["twilio"] },
  // AI
  { id: "openai", name: "OpenAI", country: "US", transfer: "check", category: "ai", packages: ["openai", "@ai-sdk/openai", "@langchain/openai", "@llamaindex/openai"], prefixes: ["@openai/"], urls: ["api.openai.com"], code: [/\b(ChatOpenAI|OpenAIEmbeddings|OpenAILLM)\s*\(/], env: ["OPENAI_API_KEY"] },
  { id: "anthropic", name: "Anthropic", country: "US", transfer: "check", category: "ai", packages: ["@anthropic-ai/sdk", "@ai-sdk/anthropic", "@langchain/anthropic", "@llamaindex/anthropic"], urls: ["api.anthropic.com"], env: ["ANTHROPIC_API_KEY"] },
  { id: "google-ai", name: "Google Gemini", country: "US", transfer: "dpf", category: "ai", urls: ["generativelanguage.googleapis.com"], packages: ["@google/generative-ai", "@google/genai", "@ai-sdk/google", "@langchain/google-genai"], env: ["GEMINI_API_KEY", "GOOGLE_API_KEY"] },
  { id: "mistral", name: "Mistral AI", country: "FR", transfer: "eu", category: "ai", urls: ["api.mistral.ai"], packages: ["@mistralai/mistralai", "@ai-sdk/mistral", "@langchain/mistralai"], env: ["MISTRAL_API_KEY"] },
  // Google Workspace APIs (one entry per API when the code shows which; otherwise the general one)
  { id: "google-calendar", name: "Google Calendar", country: "US", transfer: "dpf", category: "productivity", packages: ["@googleapis/calendar"], code: [/google\.calendar\(/, /googleapis\.com\/calendar\//] },
  { id: "google-drive", name: "Google Drive", country: "US", transfer: "dpf", category: "productivity", packages: ["@googleapis/drive"], code: [/google\.drive\(/, /googleapis\.com\/(upload\/)?drive\//] },
  { id: "gmail", name: "Gmail", country: "US", transfer: "dpf", category: "email", packages: ["@googleapis/gmail"], code: [/google\.gmail\(/, /gmail\.googleapis\.com/, /smtp\.gmail\.com/, /\bservice\s*:\s*["']gmail["']/i] },
  { id: "google-apis", name: "Google APIs (Calendar, Drive, Gmail …)", country: "US", transfer: "dpf", category: "productivity", packages: ["googleapis", "google-auth-library"], prefixes: ["@googleapis/"] },
  // Devices on the local network
  { id: "google-cast", name: "Google Cast / Google Home speaker", country: "Local network (Google device)", transfer: "local", category: "device", packages: ["castv2-client", "castv2", "chromecast-api", "nodecast-js", "@homebridge/castv2"] },
  // Danish public platforms as data sources
  { id: "aula", name: "Aula (Danish school platform)", country: "DK", transfer: "eu", category: "source", subjects: "children", urls: ["aula.dk"], code: [/\baula-(cli|mcp)\b/, /\bgo-aula\b/] },
  // Spreadsheets and no-code stores
  { id: "google-sheets", name: "Google Sheets", country: "US", transfer: "dpf", category: "spreadsheet", packages: ["google-spreadsheet"], code: [/sheets\.spreadsheets\.values\.(append|update|batchUpdate)/, /google\.sheets\(/] },
  { id: "airtable", name: "Airtable", country: "US", transfer: "check", category: "spreadsheet", packages: ["airtable"], urls: ["api.airtable.com"] },
  { id: "notion", name: "Notion", country: "US", transfer: "check", category: "spreadsheet", packages: ["@notionhq/client"], urls: ["api.notion.com"] },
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
  { id: "assemblyai", name: "AssemblyAI", country: "US (EU endpoint available)", transfer: "check", category: "ai", packages: ["assemblyai"], urls: ["api.assemblyai.com"], env: ["ASSEMBLYAI_API_KEY"] },
  { id: "vapi", name: "Vapi", country: "US", transfer: "check", category: "ai", packages: ["@vapi-ai/web", "@vapi-ai/server-sdk"], urls: ["api.vapi.ai"], env: ["VAPI_API_KEY"] },
  // Vector databases: embeddings of people's text are personal data too
  { id: "pinecone", name: "Pinecone", country: "US (EU region available)", transfer: "check", category: "vector", packages: ["@pinecone-database/pinecone", "@langchain/pinecone"], urls: [".pinecone.io"], env: ["PINECONE_API_KEY"] },
  { id: "weaviate", name: "Weaviate", country: "self-hosted or Weaviate Cloud (region chosen)", transfer: "check", category: "vector", packages: ["weaviate-client", "weaviate-ts-client", "@langchain/weaviate"], urls: [".weaviate.cloud", ".weaviate.network"] },
  { id: "qdrant", name: "Qdrant", country: "self-hosted or Qdrant Cloud (region chosen)", transfer: "check", category: "vector", packages: ["@qdrant/js-client-rest", "@langchain/qdrant"], urls: [".cloud.qdrant.io"] },
  { id: "chroma", name: "Chroma Cloud", country: "US", transfer: "check", category: "vector", urls: ["api.trychroma.com"] },
  // LLM observability: these keep whole prompts and answers
  { id: "langfuse", name: "Langfuse (EU cloud)", country: "DE", transfer: "eu", category: "monitoring", packages: ["langfuse", "langfuse-node", "langfuse-langchain", "@langfuse/tracing", "@langfuse/otel"], urls: ["cloud.langfuse.com"], env: ["LANGFUSE_SECRET_KEY"] },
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
  { id: "render", name: "Render", country: "US (EU region available)", transfer: "check", category: "hosting", files: ["render.yaml"] },
  { id: "railway", name: "Railway", country: "US (EU region available)", transfer: "check", category: "hosting", files: ["railway.json", "railway.toml", "railway.yml", "railway.yaml"] },
  { id: "heroku", name: "Heroku (Salesforce)", country: "US (EU region available)", transfer: "dpf", category: "hosting", urls: ["herokuapp.com"] },
  { id: "xero", name: "Xero", country: "NZ/US", transfer: "check", category: "accounting", packages: ["xero-node"], urls: ["api.xero.com"] },
  { id: "clicksend", name: "ClickSend", country: "AU", transfer: "check", category: "sms", packages: ["clicksend"], urls: ["rest.clicksend.com"] },
  { id: "jsonplaceholder", name: "JSONPlaceholder (public test API)", country: "US", transfer: "check", category: "test-api", urls: ["jsonplaceholder.typicode.com"] },
  { id: "bytescale", name: "Bytescale", country: "UK", transfer: "check", category: "storage", packages: ["@bytescale/sdk", "@bytescale/upload-widget", "@bytescale/upload-widget-react"], urls: ["upload.bytescale.com", "api.bytescale.com"] },
  { id: "tilores", name: "Tilores", country: "DE", transfer: "eu", category: "crm", urls: ["api.tilores.io", "saas-umgegerbe-dev.tilores.io"], packages: ["@tilores/sdk"] },
  { id: "fattureincloud", name: "Fatture in Cloud (TeamSystem)", country: "IT", transfer: "eu", category: "accounting", packages: ["@fattureincloud/fattureincloud-ts-sdk"], urls: ["api-v2.fattureincloud.it"] },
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
      for (const [u, end] of urls) if (has.has(end)) { const ln = lineOf(f, u); if (ln) hit(v, f.path, ln, `URL ${u}`); }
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

function lineOf(f, needle) {
  if (!f.text.includes(needle)) return 0; // most files name no vendor at all: one look at the whole text is enough
  const i = f.lines.findIndex((l) => l.includes(needle));
  return i > -1 ? i + 1 : 0;
}
