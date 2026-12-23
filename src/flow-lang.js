// Follows personal data through Python, PHP, C# and Ruby, with the same rules as flow.js for JavaScript: from where it
// comes in (a request, a form, a row, the signed-in user) through variables, functions and classes, also in other files,
// to where it leaves (log, email, AI prompt, another company). The code is read by parse-lang.js, never run.
import { parse, langOf } from "./parse-lang.js";
import { NONE, val, merge, all, size, covers, category, snake, byHost, TALK, CONTAINER, CLEANS } from "./flow.js";
import { isPersonObject as personObject } from "./pii.js";
import { ecoMatches } from "./deps.js";
import { VENDORS } from "./vendors.js";

const LOG = {
  py: /^(print|pprint|(.*\.)?_?(\w*logger|logging|log|LOG|LOGGER)(\(\))?\.(info|warn|warning|error|debug|critical|exception|log|fatal))$/,
  php: /^(error_log|syslog|logger|((.*\.)?(Log|_?\w*[lL]ogger|log)(\(\))?(\.(channel|stack|withContext)\(\))?\.(info|warning|error|debug|notice|critical|alert|emergency|log)))$/,
  rb: /^(puts|pp|p|(.*\.)?(\w*logger|log)\.(info|warn|error|debug|fatal|unknown))$/,
  cs: /^((System\.)?(Console\.(WriteLine|Write|Error\.WriteLine)|Diagnostics\.(Debug|Trace)\.WriteLine)|(Debug|Trace)\.WriteLine|(.*\.)?_?\w*[lL]og(ger)?(\.For\w*\(\))?\.(Log(Information|Warning|Error|Debug|Trace|Critical)?|Information|Info|Warning|Warn|Error|Debug|Verbose|Fatal|Trace))$/,
};
/** Hands the data on in the same or another shape. Any other unknown call is taken to return something else. */
const KEEPS = {
  py: /^(str|repr|dict|list|tuple|set|sorted|reversed|iter|next|deepcopy|copy|dumps|loads|strip|lstrip|rstrip|lower|upper|title|capitalize|casefold|format|join|split|replace|encode|decode|quote|quote_plus|urlencode|jsonify|model_dump|model_dump_json|model_validate|parse_obj|asdict|values|items|jsonable_encoder|escape|MIMEText|as_string|b64encode|gather|cast|scalars|unique|fetchone|fetchall|to_dict|partition|splitlines|enumerate|zip|smart_str|force_str|mark_safe|render_to_string|render|truncate|dedent|SystemMessage|HumanMessage|HumanMessagePromptTemplate|from_messages|Content|Part|To|Email|Personalization)$/,
  php: /^(json_encode|json_decode|trim|ltrim|rtrim|strtolower|strtoupper|mb_strtolower|mb_strtoupper|ucfirst|ucwords|lcfirst|sprintf|vsprintf|implode|explode|join|array_merge|array_values|array_filter|array_unique|array_intersect_key|collect|urlencode|rawurlencode|http_build_query|htmlspecialchars|htmlentities|e|nl2br|strval|print_r|var_export|serialize|toArray|toJson|jsonSerialize|str_replace|preg_replace|substr|mb_substr|strip_tags|addslashes|stripslashes|filter_var|sanitize_email|sanitize_text_field|wp_unslash|esc_html|esc_attr|values|filter|sort|sortBy|reverse|unique|load|fresh|refresh|validated|safe|all|clone|current|reset|end|iterator_to_array|wrap|view|render|merge|__|trans|get_object_vars|array)$/,
  rb: /^(to_s|to_str|to_json|to_h|to_a|to_hash|to_unsafe_h|strip|chomp|downcase|upcase|capitalize|titleize|titlecase|humanize|squish|join|split|merge|merge!|deep_merge|reverse_merge|permit|permit!|require|symbolize_keys|deep_symbolize_keys|stringify_keys|with_indifferent_access|as_json|attributes|slice|except|presence|compact|inspect|dup|clone|freeze|escape|encode|encode_www_form|encode_www_form_component|generate|dump|gsub|sub|truncate|html_safe|sanitize|force_encoding|scrub|reload|flatten|uniq|sort|sort_by|reverse|Array|String|format|sprintf|to_sym|to_query|parse|tr|delete|squeeze|with_params|transform_values|h|strip_tags|lines|chars|wrap|values)$/,
  cs: /^(ToString|ToLower|ToLowerInvariant|ToUpper|ToUpperInvariant|Trim|TrimStart|TrimEnd|ToList|ToArray|ToDictionary|ToListAsync|ToArrayAsync|AsEnumerable|AsQueryable|AsNoTracking|Serialize|SerializeToUtf8Bytes|SerializeObject|Deserialize|DeserializeObject|Format|Concat|Join|Replace|Split|Substring|EscapeDataString|EscapeUriString|UrlEncode|HtmlEncode|UrlPathEncode|Encode|GetBytes|GetString|ToBase64String|ConfigureAwait|Create|FromResult|Append|AppendLine|AppendFormat|AddQueryString|Result|GetAwaiter|GetResult|Adapt|Map|Distinct|Reverse|OrderBy|OrderByDescending|Take|Skip|Cast|OfType|Concat|Parse|WhenAll|Clone|PadLeft|PadRight|Insert|FromObject|GetValueOrDefault|Raw|CreateMessage|CreateUserMessage|FromString)$/,
};
/** Makes the whole record readable: a bare record in a log is only a reference to it in Python, C# and Ruby. */
const FLAT = /^(dict|asdict|model_dump|model_dump_json|dumps|jsonable_encoder|jsonify|to_dict|to_json|as_json|attributes|inspect|to_h|to_hash|generate|Serialize|SerializeObject|FromObject|values|json_encode|toArray|toJson|print_r|var_export|serialize|pformat|vars|model_to_dict|__dict__)$/;
const FIRST = /^(first|last|get|find|one|one_or_none|scalar|scalar_one|scalar_one_or_none|first_or_404|get_or_404|get_object_or_404|sample|pop|shift|array_shift|array_pop|firstOrFail|sole|First|FirstOrDefault|FirstAsync|FirstOrDefaultAsync|Single|SingleOrDefault|SingleAsync|SingleOrDefaultAsync|Last|LastOrDefault|ElementAt|Find|FindAsync|max_by|min_by|max|min|detect)$/;
/** Questions about rows whose answer is still rows (or one of them). */
const ROWS = /^(all|where|where_not|not|filter|filter_by|exclude|order|order_by|orderBy|orderByDesc|latest|oldest|limit|offset|take|skip|paginate|simplePaginate|page|per|with|includes|preload|eager_load|joins|left_joins|join|leftJoin|outerjoin|options|select|select_related|prefetch_related|distinct|using|scalars|unscoped|active|confirmed|find_each|find_in_batches|each|get|getOrCreate|get_or_create|update_or_create|updateOrCreate|firstOrCreate|firstOrNew|firstWhere|find_by|find_by!|find_sole_by|find_or_create_by|find_or_create_by!|find_or_initialize_by|findOrFail|findOrNew|findMany|findBy|findOneBy|findOne|findAll|query|execute|whereIn|whereNotNull|whereNull|whereHas|orWhere|when|chunk|cursor|lazy|lock|with_for_update|aggregate|create|create!|new|build|make|forceCreate|create_user|refresh_from_db|Include|ThenInclude|Where|IgnoreQueryFilters|AsSplitQuery|AsTracking|OrderBy|AsAsyncEnumerable|data)$/;
const ITER = /^(map|flatMap|flat_map|collect|each|each_with_index|each_with_object|each_slice|find_each|find_in_batches|each_entry|filter|select|reject|find|detect|any\?|all\?|sort_by|group_by|then|tap|yield_self|filter_map|index_by|each_pair|each_key|each_value|mapWithKeys|transform|chunk|tap|with|whenLoaded|when|partition|sum|every|contains|Select|SelectMany|Where|ForEach|ForEachAsync|Any|All|First|FirstOrDefault|Single|SingleOrDefault|OrderBy|GroupBy|ToDictionary|Aggregate|ContinueWith|chunkById|eachById|sync)$/;
const MAPS = /^(map|flatMap|flat_map|collect|filter_map|then|yield_self|mapWithKeys|transform|Select|SelectMany)$/;
const ADDS = /^(append|add|extend|insert|push|unshift|<<|update|setdefault|Add|AddRange|Append|AppendLine|TryAdd|TryAddWithoutValidation|Insert|store|merge!|attach|attach_alternative|set_content|add_header|put|prepend|concat|addAddress|addCC|addBCC|addReplyTo|setFrom|setTo|addTo|add_to|add_content|add_personalization|AddTo|AddContent|SetFrom|AddParameter|AddJsonBody|AddStringBody|AddBody|set_form_data|setBody|setText|setHtml)$/;
const VERB = /^(get|post|put|patch|delete|request|send|form_post|post_form|Post|Put|Patch|Get|Send|Execute|ExecuteAsync|PostAsync|PutAsync|PatchAsync|GetAsync|DeleteAsync|SendAsync|GetStringAsync|PostAsJsonAsync|PutAsJsonAsync|PatchAsJsonAsync|GetFromJsonAsync|UploadString|UploadStringTaskAsync|urlopen|Request|wp_remote_post|wp_remote_get|wp_remote_request|file_get_contents|requestAsync|postAsync|getAsync|PostJsonAsync|GetJsonAsync|request_get|async_request|open)$/;
const MAIL = /^(send_mail|send_mass_mail|sendmail|send_message|send_email|send_html_email|wp_mail|SendEmail|SendMail|SendEmailAsync|SendMailAsync|sendEmail|sendMail)$/;
const GEN = /((completions?|chat(\(\))?|messages(\(\))?|responses(\(\))?|embeddings(\(\))?|images(\(\))?)\.(create|stream|createStreamed|parse|complete|generate)|generate_content(_async|_stream)?|generateContent|CompleteChat\w*|GetChatCompletions\w*|GetChatMessageContents?Async|InvokePromptAsync|litellm\.a?completion|^a?completion|ollama\.(chat|generate)|\.(ainvoke|invoke|astream|apredict|predict|acomplete))$/;
const AI = /\b(openai|anthropic|langchain\w*|litellm|mistralai|cohere|groq|ollama|generativeai|genai|llama_index|OpenAI|Anthropic|AzureOpenAI|SemanticKernel|ruby_llm|RubyLLM|claude|chatgpt)\b|api\.(openai|anthropic|groq|mistral)\.|openrouter\.ai/;
/** Read from the settings: a value the owner chose, not a person's. */
const CONFIG = /^(config|env|getenv|os\.getenv|os\.environ\.get|settings?(\(\))?\.get|setting|option|get_option|ENV\.fetch|Setting\.get|Config\.get|_?config(uration)?\.(get|GetValue|GetSection|GetConnectionString)|Environment\.GetEnvironmentVariable|decouple\.config|getsetting|app_config|Rails\.application\.\w+(\.\w+)*|(\w+\.)*(credentials|settings|config)\.\w+)$/i;
const SETTINGS = /(^|\.)(settings?|config|configuration|_config|_configuration|ENV|environ|env|options|_options|_settings|constants|app\.config|GlobalConfig|SiteSetting|Setting|Rails\.application|_globalSettings|credentials|secrets)$/i;
const REQUEST = /^(self\.|c\.|ctx\.|this\.|flask\.|HttpContext\.|_?httpContext\.)?(_?request(\(\))?|Request|req)$/;
/** The class is a part of the machinery: what it is called says nothing about a person. */
const MACHINE = /(Service|Manager|Controller|Handler|Repository|Repo|Factory|Provider|Client|Options|Settings?|Config(uration)?|Builder|Helper|Validator|Context|Middleware|Job|Worker|Exception|Error|Tests?|Mailer|Mail|Notification|Listener|Event|Gateway|Adapter|Store|Dao|Policy|Resource|Collection|Module|Plugin|Task|Logger|Sender|View|ViewSet|Admin|Form|Filter|Serializer|Migration|Seeder|Observer|Command|Query|Export|Import|Transformer|Generator|Interface|Type|Enum|Permission|Role|Group|Kind|Status|Id)s?$/;
const SCALAR = /^(str|string|text|Optional\[str\]|\?string|string\?|EmailStr|String|char)$/, NO_DATA = /^(int|integer|float|bool|boolean|double|decimal|long|short|byte|Guid|DateTime\w*|datetime|date|timedelta|uuid|UUID|CancellationToken|Exception|Closure|callable|Callable|object\[\]|void|Type|TimeSpan|Uri)\??$/;
/** "client", "candidates" and "leads" are more often a client of an API and values than people. */
const isPersonObject = (n) => personObject(n) && !/^(clients?|candidates?|leads?)$/i.test(n);
const PERSON = /(^|[a-z])(User|Customer|Patient|Member|Employee|Applicant|Candidate|Person|People|Guest|Subscriber|Lead|UserProfile|Attendee|Student)s?$/;
const COMMON = /^(create|update|delete|destroy|remove|handle|execute|process|render|perform|dispatch|publish|notify|validate|resolve|register|getName|getValue|toString|to_string|__init__|constructor|initialize|configure|refresh|connect|disconnect|commit|rollback|select|filter|insert|append|extend|format|encode|decode|CreateAsync|UpdateAsync|DeleteAsync|GetAsync|SaveAsync|ExecuteAsync|SendAsync|HandleAsync|Create|Update|Delete|Execute|Handle|Process|Dispose|ToString|respond_to|redirect_to|assertEquals|setUp|filter_queryset|get_queryset|authorize|import|export|search|status|content|message|subject|payload|response|request)$/;
/** Vendors by the first part of the name, in the languages whose packages do not tell: Stripe::Customer, Stripe\Customer. */
const ROOT = { stripe: "stripe", twilio: "twilio", sendgrid: "sendgrid", postmark: "postmark", mailgun: "mailgun", resend: "resend", openai: "openai", anthropic: "anthropic", sentry: "sentry", posthog: "posthog", mixpanel: "mixpanel", segment: "segment", analyticsruby: "segment", hubspot: "hubspot", cloudinary: "cloudinary", pusher: "pusher", kreait: "firebase", aws: "aws", mollie: "mollie", sendinblue: "brevo", brevo: "brevo", mailchimpmarketing: "mailchimp", auth0: "auth0", telegram: "telegram", xeroapi: "xero", gemini: "google-ai" };
const byId = new Map(VENDORS.map((v) => [v.id, v]));
const vendorOf = (eco, name, kind) => VENDORS.find((v) => ecoMatches(v.eco?.[eco], eco, name, kind))?.id;

/** order_service and OrderService share a word that says something. */
const like = (a, b) => { const w = (s) => snake(s ?? "").split("_").filter((x) => x.length > 3 && !/^(service|manager|client|handler|helper|repository)$/.test(x)); const x = w(b); return w(a).some((y) => x.includes(y)); };
/** The name as written, without what is in the brackets: user.email, Mail.to().send, x[]. */
const dotted = (e) => e.k === "id" ? e.n.split("\\").pop() : e.k === "get" ? `${e.own ? "" : `${dotted(e.o)}.`}${e.n}` : e.k === "call" ? `${dotted(e.f)}()` : e.k === "idx" ? `${dotted(e.o)}[]` : e.k === "new" ? e.c.split("\\").pop() : e.k === "str" ? "…" : "";
const hostOf = (u) => u?.match(/^https?:\/\/([\w.-]+\.\w+)(?=[/:?#]|$)/)?.[1];
const own = (h) => /^(localhost|127\.|0\.0\.0\.0|example\.|www\.example)|\.(local|test|example|internal)$|example\.(com|org|net)$/.test(h);

/** All files together. Same answer as project() in flow.js. */
export function projectLang(files, { ai = false, limitMs = 10_000 } = {}) {
  const until = Date.now() + limitMs;
  const world = { ai, mods: new Map(), classes: new Map(), methods: new Map(), fns: new Map(), queue: new Set(), unit: null, out: null, ctxs: [], tails: new Map() };
  for (const f of files) {
    if (Date.now() > until) break;
    const lang = langOf(f.path); if (!lang) continue;
    try { const tree = parse(f.path, f.text); if (tree) world.mods.set(f.path, new Mod(world, f, lang, tree)); } catch { /* a file that cannot be read is left out */ }
  }
  for (const m of world.mods.values()) m.link();
  for (const m of world.mods.values()) for (const u of m.units) world.queue.add(u);
  // Until nothing new is learnt: whoever read a value that has since grown is looked at again.
  let n = 0;
  while (world.queue.size) { const [u] = world.queue; world.queue.delete(u); if (u.runs++ > 14) continue; u.run(); if ((++n & 31) === 0 && Date.now() > until) break; }
  world.out = [];
  for (const m of world.mods.values()) for (const u of m.units) { u.run(); if (Date.now() > until + 3000) break; }
  projectLang.runs = n; return world.out;
}

const cell = (name, line, x) => ({ name, line, v: NONE, readers: new Set(), ...x });

class Mod {
  constructor(world, f, lang, tree) {
    Object.assign(this, { world, path: f.path, text: f.text, lang, tree, units: [], uses: [], classes: [], vendors: new Set() });
    this.ai = AI.test(f.text); this.chatty = /chat|assistant/i.test(f.path);
    this.vars = new Map(); this.top = { vars: this.vars, up: null, mod: this, cls: null, fn: null };
    this.main = { mod: this, runs: 0, run: () => new Run(this, this.main).start(tree.body.filter((x) => x.k !== "def" && x.k !== "class"), this.top) };
    this.units.push(this.main); this.collect(tree.body, null);
    if (lang === "py") { const parts = f.path.replace(/\.py$/, "").replace(/\/__init__$/, "").split("/"); for (let i = 0; i < Math.min(parts.length, 6); i++) { const k = parts.slice(i).join("."); (world.tails.get(k) ?? world.tails.set(k, []).get(k)).push(this); } }
  }
  /** Functions and classes, wherever they are written. */
  collect(body, cls, ns = "") {
    for (const x of body) {
      if (x.k === "def") this.define(x, cls);
      else if (x.k === "class" || x.k === "mod") {
        const inner = `${ns}${x.ns ?? ""}${x.n}::`, c = { name: x.n, ns: `${ns}${x.ns ?? ""}`, bases: x.bases, mod: this, methods: new Map(), fields: new Map(), node: x, line: x.line }; this.classes.push(c);
        if (x.k === "class" || x.body.some((y) => y.k === "def")) (this.world.classes.get(x.n) ?? this.world.classes.set(x.n, []).get(x.n)).push(c);
        for (const p of x.primary ?? []) c.fields.set(p.n, cell(p.n, p.line, { type: p.type }));
        for (const y of x.body) { if (y.k === "field") c.fields.set(y.n, cell(y.n, y.line, { type: y.type, init: y.v })); if (this.lang === "py" && (y.k === "decl" || y.k === "set") && y.to.k === "id") c.fields.set(y.to.n, cell(y.to.n, y.line, { type: y.type ?? "", init: y.v })); }
        // PHP: "private Notifier $notifier" in the constructor is a field too, also when nothing here calls new.
        for (const y of x.body) if (y.k === "def" && y.n === "__construct") for (const p of y.params) if (p.keep && !c.fields.has(p.n)) c.fields.set(p.n, cell(p.n, p.line, { type: p.type }));
        this.collect(x.body, c, inner);
        const rest = x.body.filter((y) => !/^(def|class|mod|field|decl)$/.test(y.k) && !(this.lang === "py" && y.k === "set"));
        const init = { mod: this, runs: 0, run: () => { const r = new Run(this, init), S = { vars: new Map(), up: this.top, mod: this, cls: c, fn: null }; r.S = S; for (const q of c.fields.values()) if (q.init && q.init.k !== "none") r.keep(q, r.ev(q.init, S), q.init); r.start(rest, S); } };
        if (rest.length || [...c.fields.values()].some((q) => q.init && q.init.k !== "none")) this.units.push(init);
      } else if (x.k === "seq" || x.k === "each") { this.collect(x.body, cls, ns); }
      else if (x.k === "use") this.uses.push(x);
    }
  }
  define(x, cls) {
    const fn = this.fn(x, cls, this.top); const w = this.world;
    if (cls) { cls.methods.set(x.n, fn); (w.methods.get(x.n) ?? w.methods.set(x.n, []).get(x.n)).push(fn); }
    else { this.vars.set(x.n, cell(x.n, x.line, { v: val([], { fn }), fixed: true })); (w.fns.get(x.n) ?? w.fns.set(x.n, []).get(x.n)).push(fn); }
    const u = { mod: this, runs: 0, run: () => new Run(this, u).body(fn) }; this.units.push(u);
  }
  fn(x, cls, up) {
    const fn = { node: x, name: x.n ?? "", mod: this, cls, ret: cell("return", x.line), given: new Set(), params: x.params, S: null };
    const S = fn.S = { vars: new Map(), up, mod: this, cls: cls ?? up.cls, fn };
    x.params.forEach((p, i) => { const c = cell(p.n, p.line ?? x.line, { param: true, type: p.type ?? "" }); if (this.lang === "py" && cls && i === 0 && /^(self|cls)$/.test(p.n)) { c.self = true; } S.vars.set(p.n, c); });
    return fn;
  }
  /** What the imports stand for. */
  link() {
    const w = this.world;
    for (const c of this.classes) this.vars.has(c.name) || this.lang !== "py" || this.vars.set(c.name, cell(c.name, c.line, { v: val([], { cls: c }), fixed: true }));
    for (const u of this.uses) this.use(u, this.vars);
    if (this.lang === "cs") for (const u of this.uses) { const v = vendorOf("dotnet", u.from, "import"); if (v) this.vendors.add(v); }
    void w;
  }
  use(u, vars) {
    if (this.lang === "py") {
      const m = this.find(u.from), c = cell(u.as, u.line, { fixed: true });
      if (u.n === "*") { if (m && u.as !== u.from.split(".")[0]) c.v = val([], { mod: m }); else c.v = val([], { vendor: vendorOf("py", u.from, "import") }); }
      else { c.v = val([], { vendor: m ? undefined : vendorOf("py", u.from, "import") ?? vendorOf("py", `${u.from}.${u.n}`, "import") }); if (m) c.from = [m, u.n]; else { const sub = this.find(`${u.from}${u.from.endsWith(".") ? "" : "."}${u.n}`); if (sub) c.v = val([], { mod: sub }); } }
      vars.set(u.as, c);
    } else if (this.lang === "php") { const root = u.from.split("\\")[0].toLowerCase(), v = ROOT[root]; if (v) vars.set(u.as, cell(u.as, u.line, { fixed: true, v: val([], { vendor: v }) })); }
  }
  /** A Python module of this project: "app.mail", "..services.mail". */
  find(from) {
    const dots = from.match(/^\.*/)[0].length; let name = from.slice(dots);
    if (dots) { const dir = this.path.split("/").slice(0, -dots); name = [...dir, ...name.split(".").filter(Boolean)].join("/"); return this.world.mods.get(`${name}.py`) ?? this.world.mods.get(`${name}/__init__.py`) ?? null; }
    const hits = this.world.tails.get(name); return hits ? this.closest(hits, (m) => m.path) : null;
  }
  /** Of several with the same name: the one in the folder nearest to this file. */
  closest(list, path = (x) => x.mod.path) { if (list.length === 1) return list[0]; const near = (p) => { let i = 0; while (i < p.length && p[i] === this.path[i]) i++; return i; }; return list.reduce((a, b) => (near(path(b)) > near(path(a)) ? b : a)); }
  classNamed(n) { const name = n.split(/[\\.]/).pop(), l = this.world.classes.get(name)?.filter((c) => c.mod.lang === this.lang); return l?.length ? this.closest(l) : null; }
}

/** One function (or the top of a file, or of a class) read from start to end. */
class Run {
  constructor(mod, unit) { this.mod = mod; this.w = mod.world; this.unit = unit; this.L = mod.lang; this.depth = 0; }
  start(body, S) { this.w.unit = this.unit; this.S = S; return this.exec(body, S); }
  body(fn) { this.w.unit = this.unit; const v = this.exec(fn.node.body, fn.S); if (fn.node.last) this.join(fn.ret, v); }

  read(c) { c.readers.add(this.unit); return c.v; }
  join(c, v) { if (c.fixed || covers(c.v, v)) return; const next = merge(c.v, v); if (size(next) > size(c.v) && size(next) < 400) { c.v = next; if (!this.w.out) for (const u of c.readers) this.w.queue.add(u); } }
  /** Puts a value in a variable. `lit`: it was written here, so its name says nothing more about it. */
  keep(c, v, e) { if (e && /^(str|obj|arr|new|none|comp)$/.test(e.k)) c.literal = true; this.join(c, v); }

  // ---- Statements ----
  exec(list, S) { let last = NONE; for (const x of list) last = this.stmt(x, S) ?? NONE; return last; }
  stmt(x, S) {
    switch (x.k) {
      case "def": { if (S === this.mod.top || S.vars.get(x.n)?.v.fn?.node === x || (S.fn === null && S.cls)) return NONE; const fn = this.closure(x, S); S.vars.set(x.n, cell(x.n, x.line, { v: val([], { fn }), fixed: true })); this.w.unit = this.unit; this.exec(x.body, fn.S); return NONE; }
      case "class": case "mod": case "field": return NONE;
      case "use": if (S !== this.mod.top) this.mod.use(x, S.vars); return NONE;
      case "decl": if (x.to.k === "id") this.declare(x.to.n, S, x.line, x.type); return NONE;
      case "each": { const it = this.ev(x.it, S); this.assign(x.to, this.item(it), S, x); return this.exec(x.body, S); }
      case "ret": { const v = this.ev(x.v, S); let f = S; while (f && !f.fn) f = f.up; if (f) this.join(f.fn.ret, v); return NONE; }
    }
    return this.ev(x, S);
  }
  /** One of a list. */
  item(v) { if (!v.fields) return v; let out = val([...v.labels.values()], { inst: v.inst }); const n = [...v.fields].filter(([k]) => /^\d+$/.test(k)); if (!n.length) return v; for (const [, f] of n) out = merge(out, f); return out; }
  declare(n, S, line, type) { let c = S.vars.get(n); if (!c) S.vars.set(n, c = cell(n, line, { type: type ?? "" })); return c; }
  /** The variable a name stands for here. PHP and Python functions do not see the variables around them unless nested. */
  look(n, S) { for (let s = S; s; s = s.up) { const c = s.vars.get(n); if (c && !(s === this.mod.top && this.L === "php" && S !== s && !c.fixed)) return c; } return null; }
  assign(to, v, S, x) {
    const lit = x.k === "set" ? x.v : null;
    if (to.k === "id") {
      let c = this.L === "cs" || this.L === "rb" || S.vars.has(to.n) ? this.look(to.n, S) : null;
      if (!c && this.L === "cs" && S.cls) c = this.field(S.cls, to.n);
      c ??= this.declare(to.n, S, to.line ?? x.line, x.type); if (c.fixed) { if (S.vars.get(to.n) !== c) return; c = cell(to.n, x.line); S.vars.set(to.n, c); }
      if (lit && (lit.k === "call" || lit.k === "get" || lit.k === "idx") && !v.labels.size && this.fixed(lit, S)) c.literal = true;
      this.keep(c, this.step(v, x.line, `${to.n} = …`), lit); return;
    }
    if (to.k === "arr") { to.e.forEach((e, i) => this.assign(e, v.fields?.get(String(i)) ?? (v.labels.size ? this.prop(v, e.k === "id" ? e.n : "", x.line, S) : NONE), S, { ...x, k: "each" })); return; }
    if (to.k === "obj") { for (const [k, e] of to.f) this.assign(e, this.prop(v, k, x.line, S), S, { ...x, k: "each" }); return; }
    if (to.k === "get" || to.k === "idx") {
      const key = to.k === "get" ? to.n : to.i.k === "str" ? to.i.v : "";
      const self = to.k === "get" && this.isSelf(to.o, S);
      if (self) { this.keep(this.field(S.cls, key) ?? this.newField(S.cls, key, to.line), this.step(this.fits(S.cls, key, v), x.line, `${dotted(to)} = …`), lit); return; }
      if (to.k === "idx") this.ev(to.i, S);
      const c = this.root(to.o, S); if (c && !c.fixed && v !== NONE) this.join(c, val([], { fields: new Map([[key || "0", this.step(v, x.line, `${dotted(to)} = …`)]]), ...(to.k === "get" && this.L !== "php" && { attr: true }), ...(/^(BaseAddress|base_url|url|uri|RequestUri)$/.test(key) && v.str && { base: v.str }) }));
    }
  }
  /** The variable or field at the start of a.b.c, whose value grows when something is put into it. */
  root(e, S) { while (e.k === "get" || e.k === "idx" || e.k === "call") { if (e.k === "get" && this.isSelf(e.o, S)) return this.field(S.cls, e.n); e = e.k === "call" ? e.f : e.o; } return e.k === "id" ? this.look(e.n, S) ?? (this.L === "cs" && S.cls ? this.field(S.cls, e.n) : null) : null; }
  /** A name that is nothing in this project: a class of a framework or a package. */
  outside(n, S) { const c = this.look(n, S); return !c || (c.fixed && c.v === NONE && !c.from) || (c.fixed && !c.from && !size(c.v)); }
  isSelf(e, S) { return e.k === "id" && Boolean(S.cls) && (/^(this|self|static)$/.test(e.n) || (this.L === "py" && e.n === "cls")); }
  /** One class stands for many objects: the plain Name of something that is no person does not carry a person's name on. */
  fits(cls, k, v) { return !/^_?(name|title|label|text|value|key|path|file_?name|description)$/i.test(k) || PERSON.test(cls.name) || !v.labels.size ? v : { ...v, labels: new Map([...v.labels].filter(([, l]) => l.cat !== "name")) }; }
  field(cls, n, seen = 0) { if (!cls || seen > 5) return null; const c = cls.fields.get(n); if (c) return c; for (const b of cls.bases ?? []) { const p = cls.mod.classNamed(b); if (p && p !== cls) { const f = this.field(p, n, seen + 1); if (f) return f; } } return null; }
  newField(cls, n, line) { const c = cell(n, line, { type: "" }); cls.fields.set(n, c); return c; }
  method(cls, n, seen = 0) {
    if (!cls || seen > 5) return null; const m = cls.methods.get(n); if (m) return m;
    for (const b of cls.bases ?? []) { const p = cls.mod.classNamed(b); if (p && p !== cls) { const f = this.method(p, n, seen + 1); if (f) return f; } }
    // An interface: the class that does the work.
    if (!cls.methods.size || /^I[A-Z]|Interface$|Contract$/.test(cls.name)) { this.w.impl ??= this.impls(); const l = this.w.impl.get(cls.name); if (l && l.length < 4) for (const c of l) { const f = c !== cls && c.methods.get(n); if (f) return f; } }
    return null;
  }
  impls() { const m = new Map(); for (const l of this.w.classes.values()) for (const c of l) for (const b of c.bases ?? []) (m.get(b) ?? m.set(b, []).get(b)).push(c); return m; }

  // ---- What a name says ----
  src(cat, what, line, text, extra) { return { id: `${cat}:${what}:${this.mod.path}:${line}`, cat, what, path: [{ file: this.mod.path, line, text: text ?? what }], ...extra }; }
  named(name, line, base, { isPerson = false, sib = [], repo = false } = {}) {
    if (/^mail(er|s)?$/i.test(name) || /fingerprint$/i.test(name) || /(^|_)ids?(_|$)/.test(snake(name)) || (base && MACHINE.test(base) && /[a-z]/.test(base) && /^[A-Z_]/.test(base))) return null;
    const near = (re) => sib.some((x) => re.test(snake(x)));
    // The full name of a type, a file or a script, unless it is a person's.
    if (/^full_?name$/i.test(name) && (base || repo || this.L === "cs") && !isPerson && !isPersonObject(base ?? "") && !/user|author|customer|patient|member|contact|profile|person|employee|guest|student/i.test(base ?? "") && !near(/^(e_?mail|phone|user_?name|birth\w*)$/)) return null;
    if (/(device|config|build|service|browser|launch|encod\w+|aws|colou?r|transcod\w+)_?profile/i.test(base ?? "")) return null;
    const w = snake(name);
    // to_mail builds the message, assets_for_email is what is in it; neither is an address.
    if (/^(to|send|build|make|render|resend|duplicate)_(\w+_)?e?mail$|_for_e?mail$/.test(w)) return null;
    // A journal in the accounts, not a patient's.
    if (/journal/.test(w) && !/patient|health|medic|mood|therap|symptom|clinic/i.test(`${w} ${base ?? ""} ${sib.join(" ")}`)) return null;
    let cat = category(name, { base, isPerson, text: "", near });
    if (/^e_?mail_address/.test(w) && (cat || base)) cat = "email";
    return cat && this.src(cat, base ? `${base}.${name}` : name, line);
  }
  whole(cat, what, line, text, extra) { return val([this.src(cat, what, line, text, { whole: true, ...extra })]); }
  rows(name, line, text) { const t = snake(name.split(/[\\.]/).pop()); return this.whole("person", `${t} (database)`, line, text, { table: t }); }
  personal(n) { return PERSON.test(n) && !MACHINE.test(n) && !this.mod.vars.get(n)?.v.vendor; }
  step(v, line, text) {
    if (!v.labels.size && !v.fields) return v;
    const path = this.mod.path, one = (l) => { const last = l.path.at(-1); return (last.line === line && last.file === path) || l.path.length > 9 ? l : { ...l, path: [...l.path, { file: path, line, text }] }; };
    const go = (x, d) => ({ ...x, labels: new Map([...x.labels].map(([k, l]) => [k, one(l)])), ...(x.fields && d < 2 && { fields: new Map([...x.fields].map(([k, f]) => [k, go(f, d + 1)])) }) });
    return go(v, 0);
  }
  /** What a declared type tells: a class of this project, a person, or that there is nothing personal in it. */
  typed(type, c, S) {
    if (!type) return null; if (c.of !== undefined) return c.of; c.of = null;
    const t = type.replace(/\s/g, ""); if (NO_DATA.test(t)) { c.none = true; return null; }
    if (SCALAR.test(t)) { c.scalar = true; return null; }
    for (const n of (t.match(/[A-Za-z_][\w\\]*/g) ?? []).toReversed()) {
      const cls = this.mod.classNamed(n); if (cls) { if (MACHINE.test(cls.name) || /^I[A-Z][a-z]/.test(cls.name)) c.none = true; return c.of = this.dto(cls, c) ?? val([], { inst: cls }); }
      const v = this.sdk(n); if (v) return c.of = val([], { vendor: v });
    }
    if (/^(I[A-Z]|.*(Service|Manager|Factory|Logger|Client|Repository|Provider|Mailer|Context|Builder|Exception)\b)/.test(t) && !PERSON.test(t)) c.none = true;
    void S; return null;
  }
  /** A record handed in whole: a form, a DTO or a person with fields like email. */
  dto(cls, c) {
    if (MACHINE.test(cls.name) && !/(Request|Form|Command|Dto|Input|Model)$/i.test(cls.name)) return null;
    const names = [...cls.fields.keys()]; if (!names.length || !names.some((n) => (!/name$/i.test(n) || PERSON.test(cls.name)) && this.named(n, 1, cls.name, { isPerson: PERSON.test(cls.name), sib: names }))) return null;
    return val([{ ...this.src("person", c.name, c.line, c.name, { whole: true }), ...((cls.node.data || cls.bases.some((b) => /BaseModel|Schema|TypedDict/.test(b))) && { flat: true }) }], { inst: cls });
  }
  /** A class of a vendor's package, in C#: the file says "using Stripe;", the class is CustomerService. */
  sdk(n) { if (this.L !== "cs" || !this.mod.vendors.size || /^(I?Http|Smtp|Web|Tcp|Background|Hosted|Memory|Distributed)/.test(n)) return null; for (const v of this.mod.vendors) if (n.toLowerCase().includes(v.replace(/-.*/, "")) || (/(Service|Client|Resource)$/.test(n) && !/^I[A-Z]/.test(n) && this.mod.vendors.size === 1 && !this.w.classes.has(n) && !/^(Email|Mail|User|Notification|Message|Token|Auth|Account)Service$/.test(n))) return v; return null; }

  // ---- Expressions ----
  ev(e, S) {
    if (!e || e.k === "none" || this.depth > 90) return NONE;
    this.depth++; try { return this.ev2(e, S); } finally { this.depth--; }
  }
  ev2(e, S) {
    switch (e.k) {
      case "str": {
        if (!e.parts?.length) return val([], { str: e.v });
        let v = NONE, i = 0; const known = e.parts.map((p) => { const x = this.ev(p, S); v = merge(v, val([...all(this.bare(x)).values()])); return x.str; });
        const str = e.v.replace(/\{\}/g, () => known[i++] ?? "{}"), out = { ...v, labels: v.labels, str: str.length < 600 ? str : str.slice(0, 600) };
        const h = hostOf(str); if (h && !own(h) && !this.inHttp) this.sink("url", e.line, all(out), byHost(h)?.id ?? h, "…");
        return out;
      }
      case "id": return this.id(e, S);
      case "get": return this.get(e, S);
      case "idx": {
        const o = this.ev(e.o, S), full = dotted(e.o); if (SETTINGS.test(full)) return val([], { str: "{}" });
        if (e.i.k === "str") { if (/(^|\.)(params|headers|cookies|session|META|SERVER|_SERVER)$/.test(full) && /^(HTTP_|REMOTE_|X-|SERVER_)/i.test(e.i.v)) return /REMOTE_ADDR|FORWARDED_FOR|REAL_IP/i.test(e.i.v) ? val([this.src("ip_address", "IP address", e.line)]) : NONE; return this.prop(o, e.i.v, e.line, S, full.split(".").pop().replace(/[^\w]/g, "")); }
        const i = this.ev(e.i, S); return i.str && o.fields?.has(i.str) ? o.fields.get(i.str) : o;
      }
      case "obj": {
        const fields = new Map(); let v = NONE; const sib = e.f.map(([k]) => k);
        for (const [k, x] of e.f) { const y = this.ev(x, S, sib); fields.set(k || String(fields.size), k && fields.has(k) ? merge(fields.get(k), y) : y); }
        for (const m of e.more ?? []) { const s = this.ev(m, S); v = merge(v, val([...s.labels.values()])); for (const [k, f] of s.fields ?? []) fields.set(k, f); }
        return { ...v, labels: v.labels, fields };
      }
      case "arr": { let v = NONE; const f = new Map(); e.e.forEach((x, i) => { const y = this.ev(x, S); if (i < 12) f.set(String(i), y); v = merge(v, x.spread ? y : NONE); }); return f.size ? { ...v, labels: v.labels, fields: new Map([...(v.fields ?? []), ...f]) } : v; }
      case "bin": {
        const a = this.ev(e.a, S), b = this.ev(e.b, S);
        if (e.op === "or") return merge(a, b); if (e.op === "and") return b; if (e.op === "no") return NONE;
        if (this.L === "rb" && a.labels.size === 0 && e.a.k === "id" && !a.str) { const c = this.look(e.a.n, S); if (c && b !== NONE) this.join(c, b); }
        const str = a.str != null || b.str != null ? ((a.str ?? "{}") + (b.str ?? "{}")).slice(0, 600) : undefined;
        return { ...val([...all(this.bare(a)).values(), ...all(this.bare(b)).values()]), str };
      }
      case "set": {
        const v = this.ev(e.v, S); if (e.to.k === "get" || e.to.k === "idx") this.ev(e.to.o, S);
        this.assign(e.to, v, S, e);
        // request.body = {…}: what is sent later with this request to a known address.
        if ((e.to.k === "get") && /^(body|Content)$/.test(e.to.n)) { const b = this.ev(e.to.o, S).base; const h = hostOf(b); if (h && !own(h)) this.http(h, e.line, NONE, [v], dotted(e.to.o)); }
        return v;
      }
      case "seq": return this.exec(e.body, S);
      case "fn": { const fn = this.closure(e, S); this.runFn(fn); return val([], { fn }); }
      case "comp": { const T = { vars: new Map(), up: S, mod: this.mod, cls: S.cls, fn: null }; for (const f of e.fors) this.assignNew(f.to, this.item(this.ev(f.it, T)), T, e); return this.ev(e.v, T); }
      case "new": return this.create(e, S);
      case "call": return this.call(e, S);
      case "def": case "class": case "ret": case "each": case "decl": case "use": return this.stmt(e, S);
    }
    return NONE;
  }
  assignNew(to, v, S, x) { if (to.k === "id") S.vars.set(to.n, S.vars.get(to.n) ?? cell(to.n, x.line)); else if (to.k === "arr") for (const t of to.e) if (t.k === "id") S.vars.set(t.n, cell(t.n, x.line)); this.assign(to, v, S, { ...x, k: "each" }); }
  /** A record put into text or a log only shows itself in PHP; elsewhere just which object it is. */
  bare(v, d = 0) {
    if (this.L === "php" || d > 4) return v; const shut = (v.attr || v.inst) && !this.open(v.inst);
    return { ...v, labels: new Map([...v.labels].filter(([, l]) => !(l.whole && l.cat === "person" && !l.flat))), fields: shut || !v.fields ? undefined : new Map([...v.fields].map(([k, f]) => [k, this.bare(f, d + 1)])) };
  }
  /** Its fields show when it is written as text: a pydantic model, a dataclass, a record. */
  open(cls) { return Boolean(cls && (cls.node.data || cls.bases.some((b) => /BaseModel|TypedDict|NamedTuple|Struct/.test(b)) || cls.node.decor?.some((x) => /dataclass|define|attrs/.test(dotted(x))))); }
  closure(e, S) { e.recs ??= new Map(); let fn = e.recs.get(S); if (!fn) { fn = this.mod.fn(e, null, S); e.recs.set(S, fn); if (e.recs.size > 50) e.recs.clear(); } return fn; }
  runFn(fn) { if (fn.busy) return; fn.busy = true; try { const v = this.exec(fn.node.body, fn.S); if (!fn.node.body.some((x) => x.k === "ret") && this.L === "rb") this.join(fn.ret, v); } finally { fn.busy = false; } }

  id(e, S) {
    const n = e.n, L = this.L;
    if (L === "php" && /^(_POST|_GET|_REQUEST)$/.test(n)) return this.whole("request", "request body", e.line, `$${n}`);
    if (this.isSelf(e, S)) return val([], { inst: S.cls });
    const c = this.look(n, S);
    if (c) return this.value(c, S);
    if (L === "cs" && S.cls) { const f = this.field(S.cls, n); if (f) return this.fieldValue(f, S.cls, n, e.line, S); const m = this.method(S.cls, n); if (m?.node.getter) return this.enter(m, [], e, n); if (m) return val([], { fn: m }); }
    if (L === "rb") {
      if (n === "params") { const cls = S.cls; return cls?.bases.some((b) => /Mailer$/.test(b)) || /Mailer$/.test(cls?.name ?? "") ? NONE : this.whole("request", "request body", e.line, "params"); }
      if (S.cls && /^[a-z_]/.test(n)) { const m = this.method(S.cls, n); if (m) return this.enter(m, [], e, n); const f = this.field(S.cls, n); if (f) return this.fieldValue(f, S.cls, n, e.line, S); }
      const g = /^[a-z]/.test(n) && this.w.fns.get(n); if (g) return this.enter(this.mod.closest(g), [], e, n);
    }
    if (/^current_(user|customer|account|member|patient)$/.test(n) && n !== "current_account") return this.whole("person", "signed-in user", e.line, n);
    if (/^[A-Z]/.test(n)) {
      if (L === "php" && n.includes("\\") && ROOT[n.split("\\")[0].toLowerCase()]) return val([], { vendor: ROOT[n.split("\\")[0].toLowerCase()] });
      const cls = this.mod.classNamed(n); if (cls) return val([], { cls });
      if (L === "rb" || L === "php") { const v = ROOT[n.split("\\")[0].toLowerCase()]; if (v) return val([], { vendor: v }); }
      const v = this.sdk(n); return v ? val([], { vendor: v }) : NONE;
    }
    // Ruby: a bare word can be a field of the record the code belongs to.
    if (L === "rb" && !e.var && S.cls && !MACHINE.test(S.cls.name)) { const l = this.named(n, e.line, S.cls.name, { isPerson: PERSON.test(S.cls.name) }); if (l) return val([l]); }
    return NONE;
  }
  /** What a variable holds, or, when that was not seen, what its name says. */
  value(c, S) {
    if (c.self) return val([], { inst: S.cls ?? this.S.cls });
    if (c.from) { const [m, n] = c.from; const x = m.vars.get(n); if (x && x !== c) return x.fixed ? (x.from ? this.value(x, S) : x.v) : this.read(x); const cls = m.classes.find((q) => q.name === n); return cls ? val([], { cls }) : c.v; }
    if (c.fixed) return c.v;
    const v = this.read(c), t = this.typed(c.type, c, S); if (c.none) return t && !v.inst ? merge(v, t) : v;
    if (!v.labels.size && !v.fields && !v.fn && !v.vendor && !v.inst && !v.cls && !v.mod && !c.literal && (v.str == null || (c.param && (!v.str || v.str.includes("{}"))))) {
      if (t) return merge(v, t);
      const sib = c.param ? this.params(S, c) : [], put = (l) => ({ ...v, labels: new Map([[l.id, l]]) });
      const l = this.named(c.name, c.line, undefined, { sib }); if (l) return put(l);
      if (c.param && isPersonObject(c.name) && !c.scalar && !/^(client|contact|lead|booking|profile|person)s?$/i.test(c.name)) return put({ ...this.src("person", c.name, c.line), whole: true });
      if (this.mod.ai && c.param && /^(messages|chat_messages|user_?message|user_?input|user_?query|prompt|question|transcript|chat|conversation|chat_history)$/i.test(snake(c.name))) return put(this.src("conversation", c.name, c.line));
    }
    return t && !v.inst && !v.vendor ? merge(v, { ...t, labels: v.labels.size ? NONE.labels : t.labels }) : v;
  }
  params(S, c) { for (let s = S; s; s = s.up) if (s.vars.get(c.name) === c) return [...s.vars.values()].filter((x) => x.param).map((x) => x.name); return []; }
  fieldValue(f, cls, n, line, S) {
    const v = this.read(f), t = this.typed(f.type, f, S); if (v.labels.size || v.fields || v.vendor || v.inst || v.cls || v.fn) return t && !v.inst && !v.vendor ? merge(v, { ...t, labels: NONE.labels }) : v;
    if (t) return merge(v, t); if (f.none || v.str != null || f.literal) return v;
    const l = this.named(n, line, cls.name, { isPerson: PERSON.test(cls.name), sib: PERSON.test(cls.name) || !MACHINE.test(cls.name) ? [...cls.fields.keys()] : [] });
    if (l) return { ...v, labels: new Map([[l.id, l]]) };
    if (isPersonObject(n.replace(/^_/, "")) && !f.scalar && /^(?!client|contact|lead|booking|profile)/i.test(n.replace(/^_/, "")) && !SETTINGS.test(n)) return this.whole("person", n.replace(/^_/, ""), line, n);
    return v;
  }
  /** A setting, a header or a constant: known not to be a person's, though we do not know the value. */
  fixed(e, S) { void S; const d = dotted(e).replace(/\(\)$/, ""); return CONFIG.test(d) || SETTINGS.test(d.replace(/\.\w+$/, "").replace(/\[\]$/, "")); }

  get(e, S) {
    const full = dotted(e), n = e.n, L = this.L;
    if (this.isSelf(e.o, S)) {
      if (L === "py" && n === "request") return NONE;
      const m = this.method(S.cls, n); if (m) return L === "rb" || m.node.getter || m.node.decor?.some((d) => /property$/.test(dotted(d))) ? this.enter(m, [], e, n) : val([], { fn: m });
      const f = this.field(S.cls, n); if (f) return this.fieldValue(f, S.cls, n, e.line, S);
      if (L === "rb" && /^current_user$/.test(n)) return this.whole("person", "signed-in user", e.line, n);
      const l = this.named(n, e.line, S.cls.name, { isPerson: PERSON.test(S.cls.name) }); return l && !MACHINE.test(S.cls.name) ? val([l]) : NONE;
    }
    const src = this.source(full, e); if (src) return src;
    const o = this.ev(e.o, S), base = e.o.k === "id" || e.o.k === "get" ? e.o.n : e.o.k === "call" && e.o.f.n && !ROWS.test(e.o.f.n) && !FIRST.test(e.o.f.n) ? e.o.f.n : undefined;
    // Twilio::IncomingMessage, when the project has a module of that name itself.
    if (L === "rb" && o.vendor && /^[A-Z]/.test(n)) { const c = this.w.classes.get(n)?.find((x) => x.ns.includes(`${dotted(e.o).split(".").pop()}::`)); if (c) return val([], { cls: c }); }
    if (SETTINGS.test(dotted(e.o))) return val([], { str: "{}" });
    if (o.mod) { const c = o.mod.vars.get(n); return c ? (c.fixed ? (c.from ? this.value(c, S) : c.v) : this.read(c)) : NONE; }
    if (o.cls) { const m = this.method(o.cls, n); if (m) return L === "rb" ? this.enter(m, [], e, n) : val([], { fn: m }); const f = this.field(o.cls, n); if (f && f.v.str != null) return this.read(f); if (this.personal(o.cls.name) && (L === "rb" ? ROWS.test(n) || FIRST.test(n) : n === "objects" || n === "query")) return this.rows(o.cls.name, e.line, full); return val([], { cls: n === "objects" ? o.cls : undefined }); }
    if (e.o.k === "id" && /^[A-Z]/.test(e.o.n) && !o.vendor && this.outside(e.o.n, S)) return this.personal(e.o.n) && (n === "objects" || n === "query" || (L === "rb" && (ROWS.test(n) || FIRST.test(n)))) ? this.rows(e.o.n, e.line, full) : NONE;
    if (L === "rb" && (o.labels.size || o.fields || o.vendor || o.inst)) { if (LOG.rb.test(full)) return NONE; if (!o.fields?.has(n)) return this.known(o, n, [], e, S, base); }
    // _context.Users, db.Customers: a table.
    if (L === "cs" && /context|db/i.test(base ?? "") && /^[A-Z]/.test(n) && PERSON.test(n)) return this.rows(n, e.line, full);
    return this.prop(o, n, e.line, S, base);
  }
  /** The places where data comes in, by how they are written. */
  source(full, e) {
    const L = this.L, t = full.replace(/\(\)/g, ""), body = (what = "request body") => this.whole("request", what, e.line, full);
    if (L === "py") {
      if (/(^|\.)request\.(data|POST|GET|form|json|values|args|query_params|body|get_json|FILES)$/.test(t)) return body();
      if (/(^|\.)request\.(user|auth\.user)$/.test(t) || /^get_current_user$/.test(t) || /(^|\.)request\.state\.user$/.test(t)) return this.whole("person", "signed-in user", e.line, full);
      if (/\.(cleaned_data|validated_data)$/.test(t)) return body("form");
      if (/(^|\.)request\.(remote_addr|client\.host)$/.test(t)) return val([this.src("ip_address", "IP address", e.line, full)]);
    } else if (L === "php") {
      if (/(^|\.)(request)\.(all|validated|validate|post|input|safe|getParsedBody|json|toArray|getContent|query)$/i.test(t) && (e.k !== "call" || !e.args.length || t.endsWith("validate"))) return body();
      if (/^(Auth|auth)(\.guard)?\.user$/.test(t) || /(^|\.)request\.user$/.test(t) || /^wp_get_current_user$/.test(t) || /\.security\.getUser$|^this\.getUser$/.test(t)) return e.k === "call" ? this.whole("person", "signed-in user", e.line, full) : null;
      if (/(^|\.)request\.(ip|getClientIp)$/.test(t)) return e.k === "call" ? val([this.src("ip_address", "IP address", e.line, full)]) : null;
    } else if (L === "cs") {
      if (/(^|\.)Request\.(Form|Query|Body)$/.test(t)) return body();
      if (/_?userManager\.(GetUserAsync|FindBy\w+)$/i.test(t) && e.k === "call") return this.whole("person", /GetUser/.test(t) ? "signed-in user" : "user (database)", e.line, full, { table: "users" });
      if (/Connection\.RemoteIpAddress$/.test(t)) return val([this.src("ip_address", "IP address", e.line, full)]);
    } else if (/(^|\.)request\.(remote_ip|ip)$/.test(t)) return val([this.src("ip_address", "IP address", e.line, full)]);
    else if (/(^|\.)request\.(params|request_parameters)$/.test(t)) return body();
    return null;
  }
  /** One part of a value: user.email, data["phone"]. */
  prop(v, name, line, S, base) {
    if (v.fields?.has(name)) return v.fields.get(name);
    if (v.inst && name) { const f = this.field(v.inst, name); if (f && !v.labels.size) return this.fieldValue(f, v.inst, name, line, S); const g = this.method(v.inst, name); if (g && (g.node.getter || g.node.decor?.length || this.L === "rb")) { const r = this.read(g.ret); if (r.labels.size) return r; } }
    const s = snake(name); if (/^(length|size|count|id|ok|status|error|message_id|role|type|created_at|updated_at|token|model|pk|is_\w+|has_\w+)$/.test(s)) return NONE;
    const out = val([], { vendor: v.vendor, base: v.base }), whole = [...v.labels.values()].filter((l) => l.whole);
    const from = whole.some((l) => l.cat === "person"), at = base && /^[A-Za-z_]\w*$/.test(base) ? base.replace(/^_/, "") : undefined;
    const named = name && (whole.length || base) && !(v.inst && MACHINE.test(v.inst.name) && !whole.length) ? this.named(name, line, at && !/^(request|params|data|form|input|payload|validated|args|kwargs|self|this|dto|model|command|cmd|body|_POST|_GET|_REQUEST|POST|GET|validated_data|cleaned_data)$/i.test(at) ? at : from ? at : undefined, { isPerson: from, repo: /^(data|payload|model|item)$/i.test(at ?? "") }) : null;
    if (named && (whole.length || !v.str)) { named.what = at ? `${at}.${name}` : name; named.path[0].text = named.what; const l = whole[0] ? { ...named, table: whole[0].table, path: [...whole[0].path, ...(whole[0].path.at(-1).line === line && whole[0].path.at(-1).file === this.mod.path ? [] : named.path)] } : named; return { ...out, labels: new Map([[l.id, l]]) }; }
    if (this.mod.ai && TALK.test(s) && s !== "content" && whole.some((l) => l.cat === "request" || l.whole)) { const l = this.src("conversation", name, line); return { ...out, labels: new Map([[l.id, l]]) }; }
    if (whole.length && (!name || CONTAINER.test(name) || isPersonObject(name) || /^\d+$/.test(name))) return { ...out, labels: new Map(whole.map((l) => [l.id, l])) };
    return { ...out, labels: new Map([...v.labels].filter(([, l]) => !l.whole && l.cat === "conversation")) };
  }

  // ---- Calls ----
  /** A helper is called with many people's data: this call gets back only what this call put in. */
  enter(fn, args, e, label) {
    if (fn.params.length && fn.S.vars.get(fn.params[0].n)?.self) args = [{ v: NONE }, ...args];
    const mine = new Set(args.flatMap((a) => [...all(a.v).keys()])), ps = fn.params; let i = 0; const extra = new Map();
    for (const a of args) {
      let p = a.n ? ps.find((q) => q.n === a.n) : ps[i]; if (!a.n) { if (ps[i]?.star) p = ps[i]; else i++; }
      const v = this.step(a.v, e.line, `${label}(…)`);
      if (p) { if (a.v !== NONE && !(p.star && p.n === "args" && !a.v.labels.size)) this.join(fn.S.vars.get(p.n), a.n || !p.star ? v : { ...v }); } else if (a.n) extra.set(a.n, v);
    }
    if (extra.size) { const p = ps.findLast((q) => q.star || !q.key); if (p) this.join(fn.S.vars.get(p.n), val([], { fields: extra })); }
    for (const k of mine) if (!fn.given.has(k)) { fn.given.add(k); }
    const drop = new Set([...fn.given].filter((k) => !mine.has(k)));
    const only = (v, d = 0) => (!v.labels.size && !v.fields) || d > 5 ? v : { ...v, labels: new Map([...v.labels].filter(([k]) => !drop.has(k))), ...(v.fields && { fields: new Map([...v.fields].map(([k, f]) => [k, only(f, d + 1)])) }) };
    return only(this.read(fn.ret));
  }
  args(e, S) { // functions handed over are read last, when what they are called with is known
    const cbs = [], args = [...(e.args ?? []), ...(e.block ? [{ v: e.block, block: true }] : [])].map((a) => { if (a.v.k === "fn") { const fn = this.closure(a.v, S); cbs.push(fn); return { n: a.n, v: val([], { fn }), e: a.v, block: a.block }; } return { n: a.n, v: this.ev(a.v, S), e: a.v }; });
    return { args, cbs };
  }
  call(e, S) {
    const f = e.f, L = this.L, name = f.k === "id" || f.k === "get" ? f.n : "", full = dotted(f);
    const http = VERB.test(name) || /^curl_/.test(name), had = this.inHttp; if (http) this.inHttp = true;
    const { args, cbs } = this.args(e, S); this.inHttp = had;
    const done = (v) => { for (const c of cbs) this.runFn(c); return v; }, vals = args.filter((a) => !a.block).map((a) => a.v), first = args[0]?.v ?? NONE, key = first.str ?? "";
    if (CLEANS.test(name) && !/^(has_|sanitize_(email|text))/.test(name)) return done(NONE);
    if (LOG[L].test(full) && !(f.k === "id" && this.look(name, S) && L !== "py")) { this.log(e, vals, full); return done(NONE); }
    if (CONFIG.test(full)) return done(val([], { str: "{}" }));
    if (L === "php" && name === "compact") return val([], { fields: new Map(args.filter((a) => a.v.str).map((a) => [a.v.str, this.look(a.v.str, S) ? this.value(this.look(a.v.str, S), S) : NONE])) });
    if (L === "cs" && /^FindFirst(Value)?$/.test(name)) return /Email/.test(JSON.stringify(e.args[0]?.v ?? "")) ? done(val([this.src("email", "signed-in user", e.line, full)])) : done(NONE);
    const src = this.source(`${full}()`, e); if (src) return done(name === "validate" && L === "php" && args.length ? src : key && !/validat/.test(name) ? this.prop(src, key, e.line, S) : src);
    if (L === "php" && ((/(^|\.)(request(\(\))?)$/i.test(full) && f.k === "id") || (/(^|\.)request(\(\))?\.(input|get|post|query|string|str|json|only|header|old|offsetGet|request\.get|getPost|getVar|filled|has|merge|route|file)$/i.test(full)))) {
      if (/^(filled|has|merge|route|file|header)$/.test(name)) return done(NONE); const w = this.whole("request", "request body", e.line, full);
      return done(!args.length ? w : name === "only" ? this.pick(w, args, e, S) : key ? this.prop(w, key, e.line, S) : w);
    }
    if (L === "php" && name === "get" && /this\.(input|request)$/.test(dotted(f.o ?? f))) return this.prop(this.whole("request", "request body", e.line, full), key, e.line, S);

    // Who is asked: a function, a method, a client.
    const isGet = f.k === "get", self = isGet ? (this.isSelf(f.o, S) ? val([], { inst: S.cls }) : /^super(\(\))?$|^(parent|base)$/.test(dotted(f.o)) ? NONE : this.ev(f.o, S)) : NONE;
    const fnv = isGet ? self.fields?.get(name)?.fn ?? (self.mod ? this.modFn(self.mod, name, S) : null) : L === "rb" ? null : this.ev(f, S);
    let target = fnv?.fn ?? (fnv?.node ? fnv : null);
    if (!target && fnv?.cls) return done(this.make(fnv.cls, args, e, NONE));
    if (!target && isGet && (self.inst || self.cls)) target = this.method(self.inst ?? self.cls, name);
    if (!target && !isGet && L !== "py") target = (S.cls && this.method(S.cls, name)) || (/^[a-z_]/i.test(name) && this.w.fns.get(name) && this.mod.closest(this.w.fns.get(name).filter((x) => x.mod.lang === L).concat(this.w.fns.get(name).slice(0, 1)))) || null;
    if (target && target.mod.lang !== L) target = null;
    // Ruby: X.new, WelcomeMailer.welcome(user), WelcomeJob.perform_later(id); PHP: X::dispatch($user).
    const cls = self.cls;
    if (cls && L === "rb" && name === "new") return done(this.make(cls, args, e, NONE));
    if (!target && cls) { const go = /^(perform_later|perform_async|perform_now|perform_in|call|run)$/.test(name) ? "perform" : /^(dispatch|dispatchSync|dispatchNow)$/.test(name) ? "__construct" : /^(delay|apply_async)$/.test(name) ? "run" : null; if (go) target = this.method(cls, go); }
    if (target) { const r = this.enter(target, target.S.cls && target.node.params.length === vals.length + 1 && target.node.stat && isGet && !self.cls && L === "cs" ? [{ v: self }, ...args] : args, e, name); this.mails(e, name, full, vals, S, self, target); return done(r); }

    // The model of a person: User.objects.get(), User::where(), User.find_by(), db.query(User).
    const model = cls ? cls.name : isGet && f.o.k === "id" && /^[A-Z]/.test(f.o.n) && !self.vendor ? f.o.n : null;
    if (model && this.personal(model) && (ROWS.test(name) || FIRST.test(name))) return done(this.afterRows(name, this.rows(model, e.line, full), args, e, S, cbs));
    if (/^(query|select|scalar|scalars|get|get_object_or_404|exec|get_list_or_404|find|Set|getRepository)$/.test(name)) for (const a of e.args ?? []) { const x = a.v; if (x.k === "id" && /^[A-Z]/.test(x.n) && this.personal(x.n)) return done(this.rows(x.n, e.line, full)); if (x.k === "get" && x.o.k === "id" && this.personal(x.o.n)) { const l = this.named(x.n, e.line, x.o.n, { isPerson: true }); if (l) return done(val([l])); } }
    if (/^(table|from|from_)$/.test(name) && key && /^[\w.]+$/.test(key)) { if (PERSON.test(key.replace(/(^|_)([a-z])/g, (_, a, b) => b.toUpperCase())) || /^(profiles|contacts|leads)$/.test(key)) return done(this.rows(key, e.line, full)); return done(NONE); }
    if (isGet && L === "cs" && /^(Get|Find|Load|Fetch)\w*(ById|ByEmail|ByUserName|ByUsername|User|Customer|Patient|Member|Employee)\w*$/.test(name) && /(user|customer|patient|member|employee)s?_?(repository|repo|service|manager|store|dao)$/i.test(dotted(f.o)) && !/Id(s)?(Async)?$/.test(name.replace(/ById/, "ByX"))) return done(this.rows(dotted(f.o).replace(/^.*?_?(user|customer|patient|member|employee).*$/i, "$1"), e.line, full));

    if (this.leaves(e, name, full, args, vals, self, S)) return done(this.after(name, self));
    return done(this.known(self, name, args, e, S, isGet ? f.o.n : undefined, cbs));
  }
  modFn(m, name, S) { const c = m.vars.get(name); if (!c) return null; return c.from ? this.value(c, S) : c.v; }
  /** What a client answers is still that client: client.messages(), Stripe::Customer.create(…). */
  after(name, self) { return val([], { vendor: self.vendor, base: self.base }); }
  afterRows(name, v, args, e, S, cbs) {
    if (/^(create|create!|new|build|make|forceCreate|create_user)$/.test(name)) return v;
    if (cbs?.length && ITER.test(name)) for (const c of cbs) this.pass(c, [v], e, name);
    return v;
  }
  pass(fn, args, e, name) { fn.params.forEach((p, i) => { if (args[i] && args[i] !== NONE) this.join(fn.S.vars.get(p.n), args[i]); }); if (!fn.params.length && this.L === "rb" && args[0]) { const c = fn.S.vars.get("it") ?? fn.S.vars.set("it", cell("it", e.line)).get("it"); this.join(c, args[0]); } }
  pick(v, args, e, S) { const f = new Map(); for (const a of args) for (const s of a.v.str != null ? [a.v.str] : [...(a.v.fields?.values() ?? [])].map((x) => x.str)) if (s) f.set(s.split(":")[0], this.prop(v, s.split(":")[0], e.line, S)); return val([], { fields: f }); }
  /** A method nobody in the project wrote. */
  known(self, name, args, e, S, base, cbs = []) {
    const L = this.L, vals = args.filter((a) => !a.block).map((a) => a.v), isGet = e.k === "get" || e.f.k === "get", key = args[0]?.v.str;
    const table = [...self.labels.values()].some((l) => l.whole && l.table), whole = [...self.labels.values()].some((l) => l.whole);
    if (cbs.length && ITER.test(name)) { for (const c of cbs) this.pass(c, /^(reduce|each_with_object|Aggregate)$/.test(name) ? [NONE, this.item(self)] : [this.item(self)], e, name); if (MAPS.test(name)) { this.runFn(cbs[0]); return this.read(cbs[0].ret); } return /\?$|^(Any|All|sum|contains|every)$/.test(name) ? NONE : self; }
    if (L === "php" && /^array_(map|filter|walk)$/.test(name) && cbs.length) { const v = this.item(vals.find((x) => !x.fn) ?? NONE); this.pass(cbs[0], [v], e, name); this.runFn(cbs[0]); return name === "array_map" ? this.read(cbs[0].ret) : v; }
    if (/^(count|exists\??|any\??|Any|AnyAsync|Count|CountAsync|length|size|len|sum|isEmpty|isNotEmpty|empty\?|present\?|blank\?|nil\?|save!?|delete|destroy!?|update!?|touch|persisted\?|valid\?|id)$/.test(name) && !(L === "py" && name === "update")) return NONE;
    if (/^(pluck|values|values_list|value|only|only_fields|pick)$/.test(name) && args.length && isGet) return args.every((a) => a.v.str != null || a.v.fields || a.n) ? this.pick(self, args.filter((a) => !a.n), e, S) : self;
    if (isGet && key != null && /^(get|input|post|query|string|pop|fetch|dig|getlist|getAttribute|get_attribute|read_attribute|offsetGet|GetValueOrDefault|TryGetValue|GetValue|GetString|\[\])$/.test(name) && (self.labels.size || self.fields)) return this.prop(self, key, e.line, S, base);
    if (FLAT.test(name)) { const v = isGet && !/^(dumps|generate|Serialize|SerializeObject|FromObject)$/.test(name) ? self : vals[0] ?? NONE; return { ...v, str: undefined, labels: new Map([...v.labels].map(([k, l]) => [l.whole && !l.flat ? `${k}:all` : k, l.whole ? { ...l, flat: true } : l])) }; }
    if (KEEPS[L].test(name)) {
      if (!isGet || /^(dumps|loads|parse|Format|Concat|Join|join|Serialize\w*|Deserialize\w*|Escape\w*|UrlEncode|HtmlEncode|GetBytes|GetString|ToBase64String|Create|FromResult|quote\w*|urlencode|escape|encode_www_form\w*|MIMEText|b64encode|Map|WhenAll|AddQueryString|wrap|merge|merge!|deep_merge|reverse_merge|Append\w*|format|render_to_string|gather|CreateUserMessage|from_messages|model_validate|parse_obj|Raw|cast)$/.test(name) || (L === "rb" && !self.labels.size && !self.fields)) {
        const v = merge([self, ...vals].reduce(merge, NONE), NONE); const str = /^(URI|parse)$/.test(name) ? vals[0]?.str : name === "format" || name === "Format" || name === "sprintf" ? undefined : v.str;
        return /^(format|Format|sprintf|vsprintf|implode|Join|join|Concat|str|String)$/.test(name) ? { ...val([...all(this.bare(v)).values()]), str: self.str ?? vals[0]?.str } : { ...v, str };
      }
      return { ...val([...self.labels.values()], { fields: self.fields, str: self.str, form: self.form, inst: self.inst }) };
    }
    if (/^(URI|Uri|uri|URI\.parse|parse|urlparse|parse_url|Addressable)$/.test(name) && vals[0]?.str) return { ...vals[0] };
    if (table && (ROWS.test(name) || FIRST.test(name))) return self;
    if (whole && FIRST.test(name)) return self;
    if (self.fields?.has("0") && FIRST.test(name)) return this.item(self);
    if (ADDS.test(name) && isGet && e.k === "call") { const c = this.root(e.f.o, S); if (c && !c.fixed) for (const a of args) { const v = this.step(a.v, e.line, `${dotted(e.f)}(…)`); if (all(v).size) this.join(c, val([], { fields: new Map([[a.n ?? "0", v]]) })); } return self; }
    if (isGet && args.length === 0 && (whole || self.inst || PERSON.test(base?.replace(/^./, (x) => x.toUpperCase()) ?? ""))) { const n = name.replace(/^get_?(?=[A-Z_a-z])/, ""), low = n.replace(/^./, (x) => x.toLowerCase()).replace(/_display$/, ""); return this.prop(self, L === "rb" ? name : low, e.line, S, base); }
    if (/prompt/i.test(name) && this.mod.ai) return val([...vals.reduce((m, a) => new Map([...m, ...all(a)]), new Map()).values()]);
    if (/^(Client|new|session|Session|connect|builder|Http|baseUrl|base_url|withToken|withHeaders|with_headers|headers|asJson|asForm|acceptJson|timeout|retry|withOptions|withBasicAuth|auth|attach)$/.test(name)) { const b = args.find((a) => /^(url|base_url|base_uri)$/.test(a.n ?? ""))?.v.str ?? (hostOf(key) ? key : undefined); return val([], { base: b ?? self.base, vendor: self.vendor }); }
    if (self.vendor) return val([], { vendor: self.vendor });
    if (!isGet) { const v = this.ev(e.f, S); if (v.vendor) return val([], { vendor: v.vendor }); if (/^[A-Z]\w+$/.test(name) && !/(Exception|Error)$/.test(name)) return this.make(null, args, e, NONE, name); if (/^curl_init$/.test(name)) return val([], { base: key }); }
    // Only one method in the whole project is called this: it is that one.
    // Its name says enough, or what it is called on is named like the class.
    if (isGet && name.length > 5 && !COMMON.test(name) && !self.labels.size) { const l = this.w.methods.get(name); if (l?.length === 1 && l[0].mod.lang === L && (snake(name).split("_").length > 2 || like(base, l[0].cls?.name))) return this.enter(l[0], args, e, name); }
    return NONE;
  }
  create(e, S) {
    const { args, cbs } = this.args(e, S), n = e.c.split(/[\\.]/).pop(); const init = e.init ? this.ev(e.init, S) : NONE; for (const c of cbs) this.runFn(c);
    const own = this.look(e.c, S), cls = this.mod.classNamed(n); if (cls) return this.make(cls, args, e, init);
    if (own?.v.vendor && !(this.L === "php" && all(init).size)) return this.make(null, args, e, init, n, own.v.vendor);
    const root = this.L === "php" ? ROOT[e.c.split("\\")[0].toLowerCase()] : undefined;
    return this.make(null, args, e, init, n, root ?? this.sdk(n) ?? undefined);
  }
  /** A new object: a class of the project runs its constructor; of any other we remember what was put in. */
  make(cls, args, e, init, n = "", vendor) {
    const fields = new Map(init.fields);
    if (cls) {
      const c = this.method(cls, { py: "__init__", php: "__construct", cs: "constructor", rb: "initialize" }[this.L]); if (c) this.enter(c, args, e, cls.name);
      const ps = c ? c.params.filter((p) => !/^(self|cls)$/.test(p.n)) : cls.node.primary ?? []; let i = 0;
      for (const p of ps) if (p.keep) { const f = this.field(cls, p.n) ?? this.newField(cls, p.n, p.line); f.type ||= p.type; }
      for (const a of args) { const p = a.n ? { n: a.n } : ps[i++]; const k = p?.n ?? String(fields.size); if (a.v !== NONE) { fields.set(k, a.v); const f = cls.fields.get(k); if (f && (cls.node.primary?.length || ps.some((q) => q.n === k && q.keep))) this.join(f, this.step(this.fits(cls, k, a.v), e.line, `${cls.name}(…)`)); } }
      for (const [k, v] of init.fields ?? []) { const f = cls.fields.get(k); if (f && all(v).size) this.join(f, this.step(this.fits(cls, k, v), e.line, `${cls.name}(…)`)); }
      return val([], { inst: cls, ...(fields.size && { fields }) });
    }
    if (/(Exception|Error)$/.test(n)) return NONE;
    args.forEach((a, i) => fields.set(a.n ?? String(i), a.v));
    const base = args.map((a) => a.v.str ?? a.v.fields?.get("base_uri")?.str).find((s) => hostOf(s)) ?? ["BaseAddress", "RequestUri", "base_uri"].map((k) => fields.get(k)?.str).find(Boolean);
    if (/^(Uri|URI|Url)$/.test(n)) return { ...(args[0]?.v ?? NONE) };
    if (/^MailMessage$/.test(n) || !fields.size) return val([], { vendor, base, ...(fields.size && { fields }) });
    return val([], { vendor, base, fields });
  }

  // ---- Where data leaves ----
  sink(kind, line, labels, to, text, extra = {}) {
    if (!this.w.out) return; const list = [...labels.values()]; if (!list.length) return; const path = this.mod.path;
    this.w.out.push({ file: path, line, kind, to, browser: false, data: [...new Set(list.map((l) => l.cat))], from: list.slice(0, 6).map((l) => ({ cat: l.cat, what: l.what, table: l.table, path: l.path.at(-1).line === line && l.path.at(-1).file === path ? l.path : [...l.path, { file: path, line, text }] })), ...extra });
  }
  every(vals) { return new Map(vals.flatMap((v) => [...all(v)])); }
  log(e, vals, full) { if (!this.w.out) return; const seen = new Map(); for (const v of vals) for (const [k, l] of all(this.bare(v))) seen.set(k, l); this.sink("log", e.line, seen, full.replace(/\(\)/g, ""), `${full}(…)`); }
  http(host, line, url, rest, full) {
    const v = byHost(host), u = all(this.bare(url)); if (u.size) this.sink("url", line, u, v?.id ?? host, `${full}(…)`);
    this.sink(v?.category === "ai" ? "ai" : "vendor", line, this.every(rest), v?.id ?? host, `${full}(…)`);
  }
  mails() { return false; }
  /** Is this a place where data leaves? Then it is written down, and the answer is not the data. */
  leaves(e, name, full, args, vals, self, S) {
    const L = this.L, line = e.line, text = `${full}(…)`;
    if (L === "php" && /^curl_setopt(_array)?$/.test(name)) {
      const c = e.args[0]?.v.k === "id" ? this.look(e.args[0].v.n, S) : e.args[0]?.v.k === "get" ? this.root(e.args[0].v, S) : null, opt = e.args[1]?.v.k === "id" ? e.args[1].v.n : "";
      const url = opt === "CURLOPT_URL" ? vals[2] : vals[1]?.fields?.get("CURLOPT_URL"), body = opt === "CURLOPT_POSTFIELDS" ? vals[2] : vals[1]?.fields?.get("CURLOPT_POSTFIELDS");
      if (url?.str && c) this.join(c, val([], { base: url.str })); const h = hostOf(url?.str ?? vals[0]?.base ?? c?.v.base); if (h && !own(h)) this.http(h, line, url ?? NONE, body ? [body] : [], "curl_setopt"); return true;
    }
    if ((GEN.test(full) && (this.mod.ai || byId.get(self.vendor)?.category === "ai")) || (byId.get(self.vendor)?.category === "ai" && self.vendor && !/^(new|configure|set\w*|with\w*|Client|client|chat|messages|completions|factory|make|bind_tools|with_structured_output|GetChatClient|AsIChatClient|count_tokens)$/.test(name)) || (byId.get(self.vendor)?.category === "ai" && /^(chat|messages|completions)$/.test(name) && vals.length)) { this.sink("ai", line, this.every(vals), byId.get(self.vendor)?.category === "ai" ? self.vendor : "ai", text); return true; }
    if (VERB.test(name) && (vals.length || self.base)) {
      const url = args.find((a) => /^(url|uri|requestUri)$/.test(a.n ?? ""))?.v ?? vals.slice(0, 2).find((v) => hostOf(v.str)) ?? null, req = vals.find((v) => v.base), u = url?.str ?? req?.base ?? (vals[0]?.str?.startsWith("http") ? undefined : self.base), h = hostOf(u);
      if (h) { if (!own(h)) this.http(h, line, url ?? NONE, vals.filter((v) => v !== url), full); return true; }
    }
    // Email through the server the project is set up with.
    const mailer = S.cls && (S.cls.bases.some((b) => /Mailer$/.test(b)) || /Mailer$/.test(S.cls.name));
    if ((L === "rb" && name === "mail" && mailer) || (L === "php" && ((name === "mail" && e.f.k === "id") || /^(Mail|mail\(\))\.(to|cc|bcc|send|queue|later|raw|html|mailer)/.test(full) || (/^(addAddress|addBCC|addCC)$/.test(name)))) || (MAIL.test(name) && !self.vendor && (!/^send_message$/.test(name) || /mail|smtp/i.test(full))) || (/^(send|Send|SendAsync|send_messages|deliver|sendNow)$/.test(name) && /mail|smtp|email|msg|message/i.test(`${full} ${self.inst?.name ?? ""}`) && !self.vendor && !/slack|sms|telegram|discord|socket|channel|queue|bus|webhook|push/i.test(full))) {
      const extra = [...(name === "send" || name === "Send" || name === "deliver" ? [self] : []), ...vals]; this.sink("vendor", line, this.every(extra.map((v) => (v === self ? v : v))), "smtp", text); if (/^(to|cc|bcc|mailer)$/.test(name)) return true; return true;
    }
    if (self.vendor || (e.f.k === "id" && this.look(name, S)?.v.vendor && !/^[A-Z]/.test(name))) {
      const v = byId.get(self.vendor ?? this.look(name, S).v.vendor); if (!v || v.category === "database" || v.category === "ai") return false;
      if (!vals.length || KEEPS[L].test(name) || /\?$|^(construct|convert|from)_?/i.test(name) || /^(new|init|Client|client|configure|constructEvent|construct_event|setApiKey|set_api_key|resource|factory|before_send|with\w*|get|retrieve|list|Get\w*|on|validate\w*|ConstructEvent)$/.test(name)) return false;
      const data = this.every(vals); if (!data.size) return false; this.sink("vendor", line, data, v.id, text); return true;
    }
    return false;
  }
}
