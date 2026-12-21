// AI development: providers through SDKs, LangChain and the Vercel AI SDK, vector stores, LLM observability,
// personal fields in prompts, embeddings of people's text and stored conversations. Run: node --test test/*.test.js
import { test } from "node:test";
import assert from "node:assert/strict";
import { scanFiles } from "../src/scan.js";
import { toFile } from "../src/files.js";

const run = (files) => scanFiles(Object.entries(files).map(([p, t]) => toFile(p, t)), { human: new Map(), vendorIds: null, ignores: [], customVendors: [] });
const ids = (files) => run(files).vendors.map((v) => v.id);
const of = (files, rule) => run(files).findings.filter((x) => x.rule === rule);
const pkg = (deps) => JSON.stringify({ name: "t", dependencies: deps });

test("providers behind LangChain, LlamaIndex and the Vercel AI SDK are the real provider", () => {
  assert.ok(ids({ "package.json": pkg({ "@langchain/anthropic": "1" }), "src/a.ts": 'import { ChatAnthropic } from "@langchain/anthropic";\n' }).includes("anthropic"));
  assert.ok(ids({ "requirements.txt": "langchain-openai==0.2\n", "app/a.py": "from langchain_openai import ChatOpenAI\n" }).includes("openai"));
  assert.ok(ids({ "package.json": pkg({ "@ai-sdk/amazon-bedrock": "1" }), "src/a.ts": 'import { bedrock } from "@ai-sdk/amazon-bedrock";\n' }).includes("bedrock"));
  assert.ok(ids({ "app/a.py": "import boto3\nclient = boto3.client('bedrock-runtime', region_name='eu-central-1')\n", "requirements.txt": "boto3\n" }).includes("bedrock"));
  assert.ok(ids({ "src/a.ts": 'const ai = new AzureOpenAI({ endpoint: "https://acme.openai.azure.com" });\n' }).includes("azure-openai"));
  assert.ok(ids({ "src/a.ts": 'await fetch("https://openrouter.ai/api/v1/chat/completions", { method: "POST" });\n' }).includes("openrouter"));
});

test("vector stores and LLM observability are vendors; Langfuse EU and US are told apart", () => {
  assert.ok(ids({ "package.json": pkg({ "@pinecone-database/pinecone": "3" }), "src/v.ts": 'import { Pinecone } from "@pinecone-database/pinecone";\n' }).includes("pinecone"));
  assert.ok(ids({ "requirements.txt": "qdrant-client\n", "app/v.py": "from qdrant_client import QdrantClient\n" }).includes("qdrant"));
  const eu = run({ "package.json": pkg({ langfuse: "3" }), "src/t.ts": 'import { Langfuse } from "langfuse";\nnew Langfuse({ baseUrl: "https://cloud.langfuse.com" });\n' }).vendors;
  assert.equal(eu.find((v) => v.id === "langfuse")?.transfer, "eu");
  assert.ok(ids({ "src/t.ts": 'const host = "https://us.cloud.langfuse.com";\n' }).includes("langfuse-us"));
});

test("a local model is not a transfer", () => {
  const f = of({ "package.json": pkg({ ollama: "0.5" }), "src/chat.ts": 'import ollama from "ollama";\nexport async function POST(req) { const { message } = await req.json();\n  return ollama.chat({ model: "llama3", messages: [{ role: "user", content: message }] }); }\n' }, "VT-AI-001");
  assert.equal(f.length, 1);
  assert.equal(f[0].severity, "info");
  assert.match(f[0].detail, /no transfer/);
});

test("personal fields written into a prompt are named; an ID number or health data makes it a risk", () => {
  const files = (field) => ({ "package.json": pkg({ openai: "4" }), "src/reply.ts": `import OpenAI from "openai";\nconst ai = new OpenAI();\nexport async function reply(user) {\n  return ai.chat.completions.create({ model: "gpt-4o", messages: [{ role: "user", content: \`Write to \${user.${field}} about the booking\` }] });\n}\n` });
  const email = of(files("email"), "VT-AI-001")[0];
  assert.match(email.detail, /personal fields in the prompt: email/);
  assert.equal(email.severity, "warn");
  assert.equal(of(files("diagnosis"), "VT-AI-001")[0].severity, "risk");
  const py = of({ "requirements.txt": "openai\n", "app/reply.py": "from openai import OpenAI\nclient = OpenAI()\n\ndef reply(patient):\n    prompt = f\"Summarise for {patient.email}\"\n    return client.chat.completions.create(model='gpt-4o', messages=[{'role': 'user', 'content': prompt}])\n" }, "VT-AI-001")[0];
  assert.match(py.detail, /email/);
});

test("embeddings of people's text are a finding; embedding product descriptions is not", () => {
  const people = of({ "package.json": pkg({ openai: "4", "@pinecone-database/pinecone": "3" }), "src/rag.ts": 'import OpenAI from "openai";\nimport { Pinecone } from "@pinecone-database/pinecone";\nexport async function index(customer) {\n  const v = await new OpenAI().embeddings.create({ model: "text-embedding-3-small", input: customer.notes + customer.email });\n  await new Pinecone().index("crm").upsert([{ id: customer.id, values: v.data[0].embedding }]);\n}\n' }, "VT-AI-002");
  assert.equal(people.length, 1);
  assert.match(people[0].detail, /Pinecone/);
  assert.equal(of({ "package.json": pkg({ openai: "4" }), "src/products.ts": 'import OpenAI from "openai";\nexport const embed = (product) => new OpenAI().embeddings.create({ model: "text-embedding-3-small", input: product.description });\n' }, "VT-AI-002").length, 0);
});

test("a stored chat is personal data and needs a retention rule", () => {
  const r = of({ "supabase/migrations/1.sql": "create table chat_messages (id uuid primary key, thread_id uuid, role text, content text, created_at timestamptz);\nalter table chat_messages enable row level security;\n" }, "VT-RET-001");
  assert.equal(r.length, 1);
  assert.match(r[0].detail, /conversation/);
});

test("AI chat code: logged user messages, chats in localStorage, LangChain debug and chat history without expiry", () => {
  assert.equal(of({ "src/chat.ts": 'import OpenAI from "openai";\nexport async function send(messages) {\n  console.log("sending", messages);\n  return new OpenAI().chat.completions.create({ model: "gpt-4o", messages });\n}\n' }, "VT-LOG-001").length, 1);
  assert.equal(of({ "src/hooks/use-app.ts": 'localStorage.setItem("conversations", JSON.stringify(convos));\n' }, "VT-STORE-001").length, 1);
  assert.equal(of({ "app/agent.py": "from langchain.globals import set_debug\nfrom langchain_openai import ChatOpenAI\nset_debug(True)\nllm = ChatOpenAI()\nllm.invoke('hi')\n" }, "VT-LOG-001").length, 1);
  assert.equal(of({ "app/memory.py": "from langchain_community.chat_message_histories import SQLChatMessageHistory\nh = SQLChatMessageHistory(session_id=sid, connection='sqlite:///chat.db')\n" }, "VT-RET-001").length, 1);
  assert.equal(of({ "app/bot.py": "import redis\nr = redis.Redis()\nr.rpush(f'chat_history:{phone}', body)\n" }, "VT-RET-001").length, 1);
  assert.equal(of({ "app/bot.py": "import redis\nr = redis.Redis()\nr.rpush(f'chat_history:{phone}', body)\nr.expire(f'chat_history:{phone}', 86400)\n" }, "VT-RET-001").length, 0);
});

test("template variables in a prompt are traced; a package imported by path (firebase/app) counts", () => {
  const t = of({ "requirements.txt": "langchain-openai\n", "app/p.py": "from langchain_openai import ChatOpenAI\nfrom langchain.prompts import PromptTemplate\nprompt = PromptTemplate.from_template('Greet {first_name} {last_name} in {city}')\nchain = prompt | ChatOpenAI()\nchain.invoke({'first_name': u.first_name, 'last_name': u.last_name, 'city': u.city})\n" }, "VT-AI-001")[0];
  assert.match(t.detail, /name/);
  assert.ok(ids({ "package.json": pkg({ firebase: "10" }), "src/f.ts": 'import { initializeApp } from "firebase/app";\n' }).includes("firebase"));
});

test("a vector store holding only documentation is not a recipient of personal data", () => {
  assert.equal(of({ "package.json": pkg({ "@pinecone-database/pinecone": "3" }), "scripts/crawl.ts": 'import { Pinecone } from "@pinecone-database/pinecone";\nexport const upsertDocs = (pages) => new Pinecone().index("docs").upsert(pages);\n' }, "VT-VEN-001").length, 0);
});
