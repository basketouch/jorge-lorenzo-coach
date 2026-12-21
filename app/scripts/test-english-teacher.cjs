const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
const { renderToStaticMarkup } = require("react-dom/server");

// Render the actual page and call the route with a fake session and read-only course.
function load(file, dependencies = {}) {
  const source = fs.readFileSync(path.join(__dirname, "../src", file), "utf8");
  const { outputText } = ts.transpileModule(source, {
    fileName: file,
    compilerOptions: { jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  });
  const result = {};
  new Function("require", "exports", outputText)(name => dependencies[name] ?? require(name), result);
  return result;
}

const project = "g-p-" + "a".repeat(32);
const origin = "https://example.org";
const client = load("app/english/EnglishClient.tsx", { "next/navigation": { useRouter: () => ({}) }, "./english.css": {}, "./actions": {} });
const teacher = load("lib/english-teacher.ts");

function session(id) {
  const db = {
    auth: { getUser: async () => ({ data: { user: id ? { id } : null } }) },
    from: () => ({
      select() { return this; }, eq() { return this; }, is() { return this; },
      single() { return { data: { access_level: "member" } }; },
      order() { return { data: [{ id: "p", type: "phrase", en: "Switch!", es: "¡Cambio!" }] }; },
    }),
  };
  const deps = {
    "@/lib/english-teacher": teacher,
    "@/lib/supabase-server": { createClient: () => db },
    "@/lib/supabase-admin": { createAdminClient: () => db },
    "@/components/SiteNav": { default: () => null },
    "./PwaRegister": { default: () => null },
    "./fonts": { spaceGrotesk: {}, hankenGrotesk: {} },
    "./EnglishClient": client,
  };
  return {
    page: load("app/english/page.tsx", deps).default,
    get: load("app/api/english/profesor/route.ts", deps).GET,
  };
}

test("El acceso al profesor es privado y se comprueba de nuevo al pulsarlo", async t => {
  const previous = process.env;
  process.env = { ...previous, ENGLISH_TEACHER_OWNER_ID: "coach", ENGLISH_TEACHER_PROJECT_ID: project };
  t.after(() => { process.env = previous; });
  for (const id of ["coach", "student", null]) {
    const { page, get } = session(id);
    const html = renderToStaticMarkup(await page());
    assert.equal(html.includes("Hablar con mi profesor"), id === "coach");
    assert.ok(!html.includes(project));
    if (id === "coach") assert.match(html, /href="\/api\/english\/profesor" target="_blank" rel="noopener noreferrer"/);
    if (id) {
      for (const label of ["Frase del día", "Repaso rápido", "Hoy", "Vocab", "Frases", "Drills", "Práctica"]) {
        assert.ok(html.includes(label), label);
      }
    } else assert.ok(html.includes("Iniciar sesión"));
    const response = await get(new Request(origin + "/api/english/profesor?redirect=ignored"));
    assert.equal(response.status, 303);
    assert.equal(response.headers.get("cache-control"), "private, no-store");
    assert.equal(response.headers.get("location"), id === "coach"
      ? "https://chatgpt.com/g/" + project + "/project" : origin + "/english");
  }
  for (const bad of ["", "https://example.org", project + "/../other"]) {
    process.env.ENGLISH_TEACHER_PROJECT_ID = bad;
    assert.equal(teacher.englishTeacherUrl("coach"), null);
  }
});
