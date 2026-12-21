// Dependencies and imports outside JavaScript: Python, Go, Ruby, PHP, Java/Kotlin and .NET.
// Manifests say what a project installs; imports say what the code actually uses. Both are evidence for a vendor.

/** The ecosystem a dependency manifest belongs to, by file name. */
export function manifestEco(base) {
  if (/^requirements([-_.][\w.-]*)?\.(txt|in)$/i.test(base) || base === "Pipfile" || base === "pyproject.toml") return "py";
  if (base === "go.mod") return "go";
  if (base === "Gemfile") return "rb";
  if (base === "composer.json") return "php";
  if (base === "pom.xml" || /^build\.gradle(\.kts)?$/.test(base)) return "java";
  if (/\.(cs|fs|vb)proj$/i.test(base) || base === "packages.config" || base === "Directory.Packages.props") return "dotnet";
  return null;
}

/** The ecosystem whose imports a source file uses, by extension. */
export function codeEco(path) {
  if (/\.py$/.test(path)) return "py";
  if (/\.go$/.test(path)) return "go";
  if (/\.rb$/.test(path)) return "rb";
  if (/\.(java|kt|kts|scala)$/.test(path) && !/\.gradle\.kts$/.test(path)) return "java";
  if (/\.cs$/.test(path)) return "dotnet";
  return null;
}

/** [name, line] for each dependency a manifest declares. Java names are "group:artifact". */
export function manifestDeps(eco, f) {
  const out = [];
  const add = (name, i) => { if (name && !out.some((x) => x[0] === name)) out.push([name, i + 1]); };
  const base = f.path.split("/").pop();
  // Development and test dependencies are not what runs for the users: they say nothing about where data goes.
  if (eco === "py" && /^(requirements[-_.](dev|test|tests|lint|docs|ci)|dev[-_]requirements|test[-_]requirements)/i.test(base)) return out;
  if (/(^|\/)requirements\/(dev|test|tests|lint|docs|ci|local)\.(txt|in)$/i.test(f.path)) return out;
  if (eco === "py") {
    let section = "";
    f.lines.forEach((l, i) => {
      const t = l.replace(/#.*$/, "").trim();
      const head = t.match(/^\[([^\]]+)\]$/);
      if (head) { section = head[1].toLowerCase(); return; }
      if (/\.(txt|in)$/.test(base)) { if (!/^-/.test(t)) add(t.match(/^([A-Za-z0-9][\w.-]*)/)?.[1], i); return; }
      // Pipfile [packages] and Poetry [tool.poetry.dependencies]: name = "version"
      if (/(^|\.)(packages|dependencies)$/.test(section) && !/dev/.test(section)) add(t.match(/^([A-Za-z0-9][\w.-]*)\s*=/)?.[1], i);
      // PEP 621: dependencies = ["openai>=1", …] and optional dependency lists
      for (const m of t.matchAll(/["']([A-Za-z0-9][\w.-]*)\s*(?:\[[^\]]*\])?\s*(?:[<>=!~;@].*?)?["']/g)) if (section === "project" || section.startsWith("project.") || /dependency-groups/.test(section)) add(m[1], i);
    });
  } else if (eco === "go") {
    let block = false;
    f.lines.forEach((l, i) => {
      const t = l.replace(/\/\/.*$/, "").trim();
      if (/\/\/\s*indirect\b/.test(l)) return; // pulled in by another module, not used by this code
      if (/^require\s*\($/.test(t)) { block = true; return; }
      if (block && t === ")") { block = false; return; }
      const m = (block ? t : t.replace(/^require\s+/, "")).match(/^([\w.-]+\.[\w.-]+\/\S+)\s+v\d/);
      if (m && (block || /^require\s/.test(t))) add(m[1], i);
    });
  } else if (eco === "rb") {
    let devGroup = 0;
    f.lines.forEach((l, i) => {
      if (/^\s*group\s+[^\n]*\bdo\b/.test(l)) { devGroup = /:production|:default/.test(l) || !/:(development|test)/.test(l) ? 0 : 1; if (!devGroup) devGroup = -1; return; }
      if (devGroup && /^\s*end\b/.test(l)) { devGroup = 0; return; }
      if (devGroup === 1 || /group:\s*\[?:(development|test)/.test(l)) return;
      add(l.match(/^\s*gem\s+["']([\w.-]+)["']/)?.[1], i);
    });
  } else if (eco === "php") {
    let j = {};
    try { j = JSON.parse(f.text); } catch { /* not JSON */ }
    for (const name of Object.keys({ ...j.require })) add(name.toLowerCase(), Math.max(0, f.lines.findIndex((l) => l.includes(`"${name}"`))));
  } else if (eco === "java") {
    if (base === "pom.xml") {
      for (const m of f.text.matchAll(/<dependency>([\s\S]*?)<\/dependency>/g)) {
        const g = m[1].match(/<groupId>\s*([^<\s]+)\s*<\/groupId>/)?.[1], a = m[1].match(/<artifactId>\s*([^<\s]+)\s*<\/artifactId>/)?.[1];
        if (g && a) add(`${g}:${a}`, f.text.slice(0, m.index).split("\n").length - 1);
      }
    } else {
      f.lines.forEach((l, i) => { for (const m of l.matchAll(/["']([\w.-]+\.[\w.-]+):([\w.-]+)(?::[^"']*)?["']/g)) add(`${m[1]}:${m[2]}`, i); });
    }
  } else if (eco === "dotnet") {
    f.lines.forEach((l, i) => { for (const m of l.matchAll(/<Package(?:Reference|Version)\s+Include="([^"]+)"|<package\s+id="([^"]+)"/gi)) add(m[1] ?? m[2], i); });
  }
  return out;
}

/** [module, line] for each import in a source file. */
export function codeImports(eco, f) {
  const out = [];
  let goBlock = false;
  f.lines.forEach((l, i) => {
    let m;
    if (eco === "py") {
      // "from google import genai" imports the module google.genai.
      if ((m = l.match(/^\s*from\s+([\w.]+)\s+import\s+\(?\s*([\w\s,]+)/))) { out.push([m[1], i + 1]); for (const x of m[2].split(",")) { const n = x.trim().split(/\s+/)[0]; if (n) out.push([`${m[1]}.${n}`, i + 1]); } }
      else if ((m = l.match(/^\s*import\s+([\w.]+(?:\s*,\s*[\w.]+)*)/))) for (const x of m[1].split(",")) out.push([x.trim(), i + 1]);
    } else if (eco === "go") {
      if (/^\s*import\s*\($/.test(l)) { goBlock = true; return; }
      if (goBlock && /^\s*\)/.test(l)) { goBlock = false; return; }
      if ((m = l.match(/^\s*(?:import\s+)?(?:[\w.]+\s+)?"([^"]+)"\s*(?:\/\/.*)?$/)) && (goBlock || /^\s*import\s/.test(l))) out.push([m[1], i + 1]);
    } else if (eco === "rb") {
      if ((m = l.match(/^\s*require\s+["']([\w\/.-]+)["']/))) out.push([m[1], i + 1]);
    } else if (eco === "java") {
      if ((m = l.match(/^\s*import\s+(?:static\s+)?([\w.]+)/))) out.push([m[1], i + 1]);
    } else if (eco === "dotnet") {
      if ((m = l.match(/^\s*(?:global\s+)?using\s+(?:static\s+)?([\w.]+)\s*;/))) out.push([m[1], i + 1]);
    }
  });
  return out;
}

const pyName = (s) => s.toLowerCase().replace(/[_.]+/g, "-");

/**
 * Does a vendor's entry for an ecosystem match a dependency or an import?
 * Entries: a package name; "name*" for a prefix; Java "group:artifact" or "group:*" for manifests and a package
 * prefix ("com.stripe") for imports; "import:x.y" for a Python module whose name differs from the package.
 */
export function ecoMatches(entries, eco, name, kind) {
  for (const e of entries || []) {
    if (e.startsWith("import:")) {
      const mod = e.slice(7);
      if (kind === "import" && (name === mod || name.startsWith(mod + "."))) return true;
      continue;
    }
    const prefix = e.endsWith("*") ? e.slice(0, -1) : null;
    if (eco === "py") {
      if (kind === "dep" && (prefix ? pyName(name).startsWith(pyName(prefix)) : pyName(name) === pyName(e))) return true;
      if (kind === "import" && !prefix) { const mod = e.toLowerCase().replace(/-/g, "_"); if (name === mod || name.startsWith(mod + ".")) return true; }
    } else if (eco === "go") {
      if (name === e || name.startsWith(e + "/")) return true;
    } else if (eco === "rb") {
      if (prefix ? name.startsWith(prefix) : name === e || name.startsWith(e + "/")) return true;
    } else if (eco === "php") {
      if (kind === "dep" && name === e.toLowerCase()) return true;
    } else if (eco === "java") {
      if (e.includes(":")) {
        if (kind !== "dep") continue;
        const [g, a] = e.split(":");
        const [ng, na] = name.split(":");
        if (a === "*" ? ng === g || ng.startsWith(g + ".") : ng === g && na === a) return true;
      } else if (kind === "import" && (name === e || name.startsWith(e + "."))) return true;
    } else if (eco === "dotnet") {
      const n = name.toLowerCase(), x = e.toLowerCase();
      if (kind === "dep" && (prefix ? n.startsWith(prefix.toLowerCase()) : n === x)) return true;
      if (kind === "import" && !prefix && (n === x || n.startsWith(x + "."))) return true;
    }
  }
  return false;
}
