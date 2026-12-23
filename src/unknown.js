import { codeEco, codeImports, ecoMatches, manifestDeps, manifestEco } from "./deps.js";
import { isTestFile } from "./files.js";
import { VENDORS } from "./vendors.js";

// Services the code uses that the vendor list does not know. The list will never be complete, so the scanner says what
// it saw and lets a person decide: is this a vendor that gets personal data? Only names, file names and line numbers.

const SCRIPT = /\.(m?[jt]sx?|cjs|vue|svelte|astro)$/;
const CODE = /\.(m?[jt]sx?|cjs|vue|svelte|astro|py|go|rb|php|java|kt|kts|scala|cs)$/;
const NOT_APP = /(^|\/)(docs?|examples?|samples?|demos?|fixtures?|seeds?|scripts?|e2e|cypress|playwright|storybook|\.storybook|\.github|migrations?|locales?|i18n|lang|translations?|messages)\/|\.(d\.ts|stories\.[jt]sx?|config\.[mc]?[jt]s)$/i;

// ---------- Addresses ----------
/** Code that sends a request, or names the address of an API. A plain link to a page is neither. */
const REQUEST = /\bfetch\s*\(|\baxios\b|\bgot\b\s*[.(]|\bky\b\s*[.(]|superagent|XMLHttpRequest|sendBeacon|\.open\(\s*["'](GET|POST|PUT)|\brequests\.(get|post|put|patch|delete|request)|\bhttpx\b|\baiohttp\b|urlopen|session\.(get|post|put)|Net::HTTP|HTTParty|Faraday|RestClient|HTTP\.(get|post|put)|curl_(init|setopt)|CURLOPT_URL|Http::|wp_remote_(get|post|request)|Guzzle|\$?client->(get|post|request)|file_get_contents|HttpClient|PostAsync|GetAsync|SendAsync|PostAsJsonAsync|http\.(Get|Post|NewRequest)|HttpRequest|RestTemplate|WebClient|Retrofit|OkHttp|\.baseUrl\(/;
const NAMED = /\b\w*(api_?(base|url|host|endpoint|root)|base_?(url|uri)|endpoint|webhook_?url|service_?url|server_?url)\w*["']?\]?\s*(:\s*\w+\s*)?[:=]/i;
const API_HOST = /^(api|apis|rest|gateway|hooks?|webhooks?|ingest|events?|collect|track|data)[\w-]*\./;
const API_PATH = /^\/(api|v\d+(\.\d+)?|rest|graphql|webhooks?|hooks?)(\/|$|["'`?])/;
/** An app put on a hosting service: that is the project's own service, and the host is found by its config. */
const OWN_APP = /\.(vercel\.app|netlify\.app|onrender\.com|herokuapp\.com|railway\.app|fly\.dev|workers\.dev|pages\.dev|run\.app|web\.app|firebaseapp\.com|cloudfunctions\.net|azurewebsites\.net|azurefd\.net|amazonaws\.com|cloudfront\.net|supabase\.co|lovable\.app|bolt\.host|replit\.(app|dev)|repl\.co|glitch\.me|surge\.sh|ondigitalocean\.app)$/;
/** Registries, standards, code hosts and placeholders: nobody's personal data goes there. */
const NEUTRAL = /(^|\.)(example\.(com|org|net)|w3\.org|schema\.org|json-schema\.org|npmjs\.(org|com)|jsdelivr\.net|unpkg\.com|cdnjs\.cloudflare\.com|esm\.sh|skypack\.dev|deno\.land|jsr\.io|pypi\.org|rubygems\.org|packagist\.org|nuget\.org|maven\.org|golang\.org|github\.com|githubusercontent\.com|github\.io|gitlab\.com|bitbucket\.org|wikipedia\.org|wikimedia\.org|wikidata\.org|mozilla\.org|apache\.org|opensource\.org|creativecommons\.org|gnu\.org|ietf\.org|openid\.net|xmlsoap\.org|openxmlformats\.org|purl\.org|ogp\.me|sitemaps\.org|shields\.io|unsplash\.com|picsum\.photos|placeholder\.com|placehold\.co|dicebear\.com|exchangerate-api\.com|er-api\.com|githubcopilot\.com|exchangerate\.host|frankfurter\.(app|dev)|open-meteo\.com|openweathermap\.org|coingecko\.com|binance\.com|coinbase\.com|restcountries\.com|pokeapi\.co|dog\.ceo|thecatapi\.com|themoviedb\.org|jikan\.moe|openlibrary\.org|swapi\.dev|dummyjson\.com|reqres\.in|httpbin\.org|fakestoreapi\.com|mocki\.io|mockapi\.io|ngrok(-free)?\.(io|app|dev)|webhook\.site|requestbin\.com|vitejs\.dev|nextjs\.org|reactjs\.org|react\.dev|tailwindcss\.com|localhost\.run)$/i;
const PLACEHOLDER = /^(your|my|our|some|the)?[-_.]?(domain|company|site|app|api|server|host|backend|project|service|example|test|foo|bar|acme)?\.?(your|my)?[-_]?(domain|company|site|app|api|server|host|backend|project|service|example|test|foo|bar|acme|yourdomain|mydomain|yourapp|myapp|yoursite|yourcompany)\.(com|org|net|io|dev|app|co|local|test|invalid|example|eu)$/i;
/** api.test.com, api.your-company.com, api.my-custom-ai.com: written as an example, not a service. */
const MADE_UP = /(^|\.)((your|my|our|some)[-_]?[\w-]*|test|testing|foo|bar|foobar|acme|company|domain|mycompany|site|placeholder|dummy|fake|mock)\.[a-z]{2,}$/i;
const TLD = /\.[a-z]{2,24}$/;
const LOCAL = /(^|\.)(localhost|local|internal|lan|test|invalid|example|svc|cluster)$/;

// ---------- Packages ----------
const SDKISH = /(^|[-_./])(sdk|api|client|rest|connector)($|[-_./])/;
/** Libraries that sound like a client but talk to nothing outside, or to whatever the project itself points them at. */
const LIBRARY = /^(@(types|testing-library|radix-ui|tanstack|hookform|vitejs|eslint|babel|swc|rollup|storybook|nestjs|angular|vue|nuxt|sveltejs|astrojs|remix-run|trpc|apollo|graphql-[\w-]+|urql|reduxjs|prisma|drizzle-team|mikro-orm|typeorm|opentelemetry|modelcontextprotocol|ai-sdk|langchain|floating-ui|emotion|mui|chakra-ui|mantine|dnd-kit|tiptap|lexical|expo|react-native[\w-]*|capacitor|ionic|tauri-apps|electron[\w-]*|solana[\w-]*|ethersproject|metamask|walletconnect|web3[\w-]*|rainbow-me|reown|coinbase|openzeppelin|polkadot|cosmjs|bufbuild|connectrpc|grpc|hey-api|openapi[\w-]*|swagger[\w-]*|orpc|hono|fastify|elysiajs|effect|workspace|repo|shared|app|core|lib|packages|internal)\/)/;
const GENERIC = /^((react|vue|svelte|next|node|express|hono|fastify|koa|nest|web|browser|http|https|rest|graphql|grpc|trpc|ws|websocket|socket\.?io|mqtt|amqp|kafka|redis|postgres|pg|mysql|sqlite|mongo|elasticsearch|opensearch|clickhouse|influxdb|neo4j|cassandra|rabbitmq|nats|s3|ftp|sftp|smtp|imap|ldap|ssh|dns|oauth2?|openid|oidc|jwt|openapi|swagger|jsonrpc|json|xml|soap|web3|ethereum|bitcoin|docker|kubernetes|k8s|git|file|files|image|test|mock|query|cache|event|events|storage|user|users|admin|public|private|internal|shared|core|common|local|my|our|the|app|mcp|agent|platform|google|azure|aws|microsoft|spring|jakarta|javax|django|flask|fastapi|laravel|symfony|rails|rack|faraday|jersey|swagger|prometheus|asgi|wsgi|pydantic|typing|importlib|vite|webpack|babel|eslint)[-_./]?)+(sdk|api|client|rest|connector|js|ts|kit|core|lib|server|browser|node|react|dom|resources|contrib|php|python|ruby|go|java)*$/;
const ECO_NAME = { js: "npm", py: "pypi", go: "go", rb: "gem", php: "packagist", java: "maven", dotnet: "nuget" };

/** Does this package name look like the client of one outside service? Names only – a person decides. */
function serviceLike(eco, name) {
  const n = name.toLowerCase();
  if (eco === "js") {
    if (LIBRARY.test(n)) return false;
    const bare = n.replace(/^@/, "").replace("/", "-");
    return (/^@[a-z0-9-]+\/((node|js|web|browser|server|react|nextjs)-?)?(sdk|api|client|api-client|rest-client)(-(node|js|web|browser|server|react|typescript|ts))?$/.test(n) || /^[a-z0-9-]+-(sdk|api|client|node-sdk|js-sdk|api-client|sdk-node|sdk-js)$/.test(n)) && !GENERIC.test(bare);
  }
  if (eco === "php") { if (/^(ext-|php$|symfony\/|laravel\/|illuminate\/|guzzlehttp\/|psr\/|doctrine\/|league\/|api-platform\/|nyholm\/|php-http\/|zircote\/|darkaonline\/|wp-)/.test(n)) return false; const [org, pkg] = n.split("/"); return Boolean(pkg) && (SDKISH.test(pkg) || pkg === `${org}-php` || pkg === "php-sdk") && !GENERIC.test(pkg); }
  if (eco === "java") { const [g, a] = n.split(":"); return Boolean(a) && !/^(org\.(springframework|apache|eclipse|jboss|hibernate|glassfish|slf4j|junit|jetbrains|elasticsearch|opensearch|postgresql|openapitools|web3j|keycloak)|jakarta|javax|io\.(swagger|grpc|netty|micrometer|jsonwebtoken|ktor|kotest|quarkus|micronaut|opentelemetry|github\.openfeign|kubernetes|fabric8|projectreactor|prometheus)|com\.(fasterxml|sun|google\.(guava|code|protobuf|android\.gms|errorprone)|squareup\.(okhttp3?|retrofit2?|moshi)|android|jayway|h2database|mysql|zaxxer|auth0:java-jwt)|androidx|redis|software\.amazon|ch\.qos)/.test(g) && SDKISH.test(a) && !GENERIC.test(a); }
  if (eco === "go") { if (/^(golang\.org|google\.golang\.org|k8s\.io|sigs\.k8s\.io|go\.opentelemetry\.io|github\.com\/(docker|moby|kubernetes|prometheus|hashicorp|swaggo|go-openapi|ethereum|grpc|elastic|redis|containerd))/.test(n)) return false; const pkg = n.replace(/\/v\d+$/, "").split("/").slice(0, 3).pop(); return /^[a-z0-9.]+(-[a-z0-9]+)*-(sdk|go-sdk|sdk-go|go-client|client-go|api-go|go-api)$/.test(pkg) && !GENERIC.test(pkg); }
  if (eco === "dotnet") return /\.(sdk|client|api|apiclient|restclient)$|sdk$/.test(n) && !/^(microsoft|system|azure|grpc|graphql|swashbuckle|nswag|refit|restsharp|identitymodel|rabbitmq|prometheus|elastic|nest$|opentelemetry|docker|kubernetes|asp\.versioning)/.test(n);
  return /^[a-z0-9]+([-_.][a-z0-9]+)*[-_.](sdk|client|api|python-sdk|sdk-python|api-client|ruby-sdk|sdk-ruby|rest-client)$/.test(n) && !GENERIC.test(n);
}

const inList = (list, name) => (list || []).includes(name);
const known = (eco, dep, vendors) => vendors.some((v) => eco === "js" ? inList(v.packages, dep) || (v.prefixes || []).some((p) => dep.startsWith(p)) : ecoMatches(v.eco?.[eco], eco, dep, "dep"));
/** Is the host one of a vendor's addresses? "api.x.com/v1" and ".x.com" both name the host x.com. */
const knownHost = (host, urls) => urls.some((u) => u.startsWith(".") ? host.endsWith(u) || host === u.slice(1) : host === u || host.endsWith(`.${u}`));

/**
 * The services the code uses that are neither in the catalogue nor among the team's own vendors:
 * [{ key, kind: "host" | "package", name, eco, evidence: [{ file, line }] }], the most used first.
 */
export function unknownServices(files, { custom = [], own = [], limit = 20 } = {}) {
  const vendors = [...VENDORS, ...custom], urls = vendors.flatMap((v) => (v.urls || []).map((u) => u.split("/")[0])).filter(Boolean);
  const out = new Map();
  const add = (key, x, file, line) => {
    const e = out.get(key) ?? out.set(key, { key, ...x, evidence: [], n: 0 }).get(key);
    e.n++;
    if (e.evidence.length < 5 && !e.evidence.some((y) => y.file === file)) e.evidence.push({ file, line });
  };
  // The project's own addresses are not a vendor: the home page in package.json, and what the caller knows.
  const mine = [...own];
  for (const f of files) if (/(^|\/)package\.json$/.test(f.path)) { try { const h = JSON.parse(f.text).homepage; if (h) mine.push(new URL(h).hostname.replace(/^www\./, "")); } catch { /* no usable home page */ } }
  const isMine = (host) => mine.some((m) => host === m || host.endsWith(`.${m}`));
  const app = files.filter((f) => !isTestFile(f.path) && !NOT_APP.test(f.path) && !/veritrail-ignore-file\s+VT-/.test(f.text.slice(0, 500)));

  // What the code imports, so a package nobody uses is not asked about.
  const used = { js: new Set(), py: [], go: [], java: [], dotnet: [] }, has = {};
  for (const f of app) {
    if (SCRIPT.test(f.path)) { has.js = true; for (const m of f.text.matchAll(/(?:from\s+|require\(\s*|import\(\s*|import\s+)["'`](?:npm:)?(@[\w.-]+\/[\w.-]+|[\w.-]+)/g)) used.js.add(m[1]); }
    const eco = codeEco(f.path);
    if (eco && used[eco]) { has[eco] = true; for (const [mod] of codeImports(eco, f)) used[eco].push(mod.toLowerCase()); }
  }
  const imported = (eco, dep) => {
    if (!has[eco]) return true;
    if (eco === "js") return used.js.has(dep);
    const n = dep.toLowerCase();
    if (eco === "py") { const m = n.replace(/[-.]/g, "_"), stem = m.replace(/_(sdk|client|api|python|python_sdk|sdk_python|api_client)$/, ""); return used.py.some((x) => { const r = x.split(".")[0]; return r === m || r === stem || r.startsWith(`${stem}_`); }); }
    if (eco === "go") return used.go.some((x) => x === n || x.startsWith(`${n}/`));
    if (eco === "java") return used.java.some((x) => x.startsWith(`${n.split(":")[0]}.`));
    return used.dotnet.some((x) => x === n || x.startsWith(`${n}.`) || x.startsWith(n.split(".")[0]));
  };

  for (const f of app) {
    const base = f.path.split("/").pop(), eco = base === "package.json" ? "js" : manifestEco(base);
    if (eco) {
      let deps = [];
      if (eco === "js") { try { deps = Object.keys({ ...JSON.parse(f.text).dependencies }).map((d) => [d, Math.max(1, f.lines.findIndex((l) => l.includes(`"${d}"`)) + 1)]); } catch { /* not JSON */ } }
      else deps = manifestDeps(eco, f);
      const local = eco === "js" ? (() => { try { return JSON.parse(f.text).name ?? ""; } catch { return ""; } })() : "";
      for (const [dep, line] of deps) {
        if (local.startsWith("@") && dep.startsWith(`${local.split("/")[0]}/`)) continue; // a package of the same monorepo
        if (!serviceLike(eco, dep) || known(eco, dep, vendors)) continue;
        // Ruby and PHP load packages without an import, so there the manifest is enough.
        if (eco !== "rb" && eco !== "php" && !imported(eco, dep)) continue;
        add(`${ECO_NAME[eco]}:${dep}`, { kind: "package", name: dep, eco: ECO_NAME[eco] }, f.path, line);
      }
      continue;
    }
    if (!CODE.test(f.path) || !f.text.includes("://")) continue;
    f.lines.forEach((l, i) => {
      if (!l.includes("://") || /^\s*(\/\/|\*|\/\*|#|<!--)/.test(l) || /\b(href|src|to|link|rel|xmlns\w*)\s*[:=]\s*\{?\s*["'`]https?:/.test(l)) return;
      for (const m of l.matchAll(/["'`]https:\/\/([a-z0-9][a-z0-9.-]*[a-z0-9])(?::\d+)?([/?"'`][^\s"'`]*)?/gi)) {
        const host = m[1].toLowerCase(), path = m[2] ?? "";
        if (!TLD.test(host) || LOCAL.test(host) || NEUTRAL.test(host) || OWN_APP.test(host) || PLACEHOLDER.test(host) || MADE_UP.test(host) || isMine(host) || knownHost(host, urls)) continue;
        const near = f.lines.slice(Math.max(0, i - 2), i + 1).join("\n");
        // A request on the same line, or a host called api.…, says it all. Otherwise two signs: it is sent to nearby, it is
        // named as an API, it looks like one.
        const sure = REQUEST.test(l) || /^api\d*\./.test(host);
        if (!sure && Number(REQUEST.test(near)) + Number(NAMED.test(l)) + Number(API_HOST.test(host) || API_PATH.test(path)) < 2) continue;
        add(`domain:${host}`, { kind: "host", name: host, eco: null }, f.path, i + 1);
      }
    });
  }
  return [...out.values()].sort((a, b) => (a.kind === b.kind ? 0 : a.kind === "host" ? -1 : 1) || b.n - a.n || a.name.localeCompare(b.name)).slice(0, limit).map(({ n, ...x }) => x);
}
