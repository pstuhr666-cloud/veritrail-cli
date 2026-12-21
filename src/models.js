// Data models outside SQL and JavaScript ORMs: Django, SQLAlchemy/SQLModel, Rails, JPA (Java/Kotlin),
// Entity Framework (C#) and GORM (Go). Each model becomes a table with its field names, so the same personal-data
// rules apply. Names are converted to snake_case ("firstName" → "first_name").

const snake = (s) => s.replace(/([a-z0-9])([A-Z])/g, "$1_$2").replace(/([A-Z])([A-Z][a-z])/g, "$1_$2").toLowerCase();
const lineAt = (text, index) => text.slice(0, index).split("\n").length;
const plural = (s) => (/s$/.test(s) ? s : /[^aeiou]y$/.test(s) ? s.slice(0, -1) + "ies" : s + "s");

/** Python class bodies: the indented lines after "class X(...):". */
function pyClasses(text) {
  const out = [];
  const lines = text.split("\n");
  lines.forEach((l, i) => {
    const m = l.match(/^(\s*)class\s+(\w+)\s*\(([^)]*)\)\s*:/);
    if (!m) return;
    const indent = m[1].length, body = [];
    for (let j = i + 1; j < lines.length; j++) {
      const x = lines[j];
      if (x.trim() && x.match(/^\s*/)[0].length <= indent) break;
      body.push(x);
    }
    out.push({ name: m[2], bases: m[3], body, line: i + 1 });
  });
  return out;
}

function python(f) {
  const out = [];
  for (const c of pyClasses(f.text)) {
    // Django models often inherit from the project's own base class, so the fields decide.
    const django = c.body.some((l) => /^\s+\w+\s*=\s*models\.\w+(Field|Key)\(/.test(l));
    const alchemy = c.body.some((l) => /^\s+__tablename__\s*=/.test(l));
    const sqlmodel = /SQLModel/.test(c.bases) && /table\s*=\s*True/.test(c.bases);
    if (!django && !alchemy && !sqlmodel) continue;
    const table = c.body.map((l) => l.match(/^\s+__tablename__\s*=\s*["'](\w+)["']/)?.[1]).find(Boolean)
      || c.body.map((l) => l.match(/^\s+db_table\s*=\s*["'](\w+)["']/)?.[1]).find(Boolean) || snake(c.name);
    const columns = [];
    for (const l of c.body) {
      const m = l.match(/^\s{2,8}(\w+)\s*(?::\s*[^=]+)?=\s*(?:models\.\w+|(?:db\.)?Column|mapped_column|Field)\(/)
        || (sqlmodel || alchemy ? l.match(/^\s{2,8}(\w+)\s*:\s*(?:Mapped\[)?[\w.\[\], |]+\]?\s*(?:=.*)?$/) : null);
      if (m && !m[1].startsWith("__") && !["objects", "Meta"].includes(m[1])) columns.push(m[1]);
    }
    if (columns.length) out.push({ name: table.toLowerCase(), columns, line: c.line, orm: django ? "django" : sqlmodel ? "sqlmodel" : "sqlalchemy" });
  }
  return out;
}

function rails(f) {
  const out = [];
  for (const m of f.text.matchAll(/create_table\s+["':]?(\w+)["']?[^\n]*\bdo\s*\|\s*(\w+)\s*\|([\s\S]*?)\n\s*end\b/g)) {
    const columns = [...m[3].matchAll(new RegExp(`^\\s*${m[2]}\\.\\w+\\s+["':]?(\\w+)`, "gm"))].map((c) => c[1]);
    out.push({ name: m[1].toLowerCase(), columns, line: lineAt(f.text, m.index), orm: "rails" });
  }
  return out;
}

/** Laravel migrations: Schema::create('table', function (Blueprint $table) { $table->string('email'); … }). */
function laravel(f) {
  const out = [];
  for (const m of f.text.matchAll(/Schema::create\(\s*["'](\w+)["']\s*,\s*(?:static\s+)?(?:function\s*\([^)]*\$(\w+)\s*\)|fn\s*\([^)]*\$(\w+)\s*\)\s*=>)/g)) {
    const v = m[2] || m[3];
    const body = f.text.slice(m.index, (f.text.indexOf("});", m.index) + 1 || f.text.length));
    const columns = [...body.matchAll(new RegExp(`\\$${v}->\\w+\\(\\s*["'](\\w+)["']`, "g"))].map((c) => c[1]);
    if (columns.length) out.push({ name: m[1].toLowerCase(), columns, line: lineAt(f.text, m.index), orm: "laravel" });
  }
  return out;
}

function jpa(f) {
  const at = f.text.search(/@Entity\b/);
  if (at < 0) return [];
  const rest = f.text.slice(at);
  const cls = rest.match(/\bclass\s+(\w+)/);
  if (!cls) return [];
  const table = rest.slice(0, cls.index).match(/@Table\s*\(\s*(?:name\s*=\s*)?"(\w+)"/)?.[1];
  const body = rest.slice(cls.index);
  const columns = new Set();
  for (const m of body.matchAll(/^\s*(?:@[\w.]+(?:\([^)]*\))?\s*)*(?:private|protected|public)\s+(?:final\s+)?[\w<>,.?\[\]\s]+?\s+(\w+)\s*(?:=[^;]*)?;/gm)) columns.add(m[1]);
  for (const m of body.matchAll(/(?:^|[(,])\s*(?:@[\w.]+(?:\([^)]*\))?\s*)*(?:override\s+)?(?:val|var)\s+(\w+)\s*:/gm)) columns.add(m[1]);
  return [{ name: (table || plural(snake(cls[1]))).toLowerCase(), columns: [...columns].map(snake), line: lineAt(f.text, at), orm: "jpa" }];
}

/** C# classes named in DbSet<T> anywhere in the project. */
function efEntities(files) {
  const set = new Map();
  for (const f of files.filter((x) => x.path.endsWith(".cs"))) for (const m of f.text.matchAll(/DbSet<(\w+)>\s+(\w+)/g)) set.set(m[1], m[2]);
  return set;
}

function ef(f, entities) {
  const out = [];
  for (const [cls, prop] of entities) {
    const m = f.text.match(new RegExp(`\\bclass\\s+${cls}\\b[^{]*\\{`));
    // A static class of the same name (error messages, constants) is not the entity.
    if (!m || /\bstatic\s+(partial\s+)?$/.test(f.text.slice(Math.max(0, m.index - 20), m.index))) continue;
    let depth = 1, i = m.index + m[0].length;
    while (i < f.text.length && depth > 0) { if (f.text[i] === "{") depth++; else if (f.text[i] === "}") depth--; i++; }
    const body = f.text.slice(m.index + m[0].length, i - 1);
    const columns = [...body.matchAll(/public\s+(?:virtual\s+|required\s+)*[\w<>?,.\[\]\s]+?\s+(\w+)\s*\{\s*get;/g)].map((c) => snake(c[1]));
    out.push({ name: snake(prop), columns, line: lineAt(f.text, m.index), orm: "ef" });
  }
  return out;
}

function gorm(f) {
  const out = [];
  for (const m of f.text.matchAll(/type\s+(\w+)\s+struct\s*\{([\s\S]*?)\n\}/g)) {
    if (!/gorm:"(?!-")|gorm\.Model/.test(m[2])) continue;
    // Request and response shapes (DTOs) describe the same table again; only the model is the table.
    if (/(DTO|Dto|Request|Response|Input|Payload|Params|Form)$/.test(m[1]) || /(^|\/)(dto|dtos|requests?|responses?)\//i.test(f.path)) continue;
    const columns = [...m[2].matchAll(/^\s*([A-Z]\w*)\s+[\w.*\[\]]+/gm)].map((c) => snake(c[1])).filter((c) => c !== "model");
    out.push({ name: plural(snake(m[1])), columns, line: lineAt(f.text, m.index), orm: "gorm" });
  }
  return out;
}

/** Tables from data models in Python, Ruby, Java/Kotlin, C#, Go and PHP (Laravel migrations). */
export function parseModels(files) {
  const out = [];
  const entities = efEntities(files);
  for (const f of files) {
    let found = [];
    if (f.path.endsWith(".py") && /\bclass\s+\w+\s*\(/.test(f.text)) found = python(f);
    else if (/(^|\/)schema\.rb$/.test(f.path) || (/(^|\/)db\/migrate\/.+\.rb$/.test(f.path))) found = rails(f);
    else if (/\.(java|kt)$/.test(f.path)) found = jpa(f);
    else if (f.path.endsWith(".cs") && entities.size) found = ef(f, entities);
    else if (f.path.endsWith(".go") && /gorm/.test(f.text)) found = gorm(f);
    // Laravel migrations, also the .php.stub migrations packages publish; schemas built inside tests are not the app's.
    else if (/\.php(\.stub)?$/.test(f.path) && /Schema::create\(/.test(f.text) && !/(^|\/)tests?\//i.test(f.path)) found = laravel(f);
    for (const t of found) out.push({ ...t, schema: "public", file: f.path });
  }
  return out;
}
