const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");

function load(file, dependencies = {}, globals = {}) {
  const source = fs.readFileSync(path.join(__dirname, "../src", file), "utf8");
  const { outputText } = ts.transpileModule(source, {
    fileName: file,
    compilerOptions: { jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  });
  const result = {};
  new Function("require", "exports", ...Object.keys(globals), outputText)(
    name => dependencies[name] ?? require(name), result, ...Object.values(globals)
  );
  return result;
}

const consent = load("lib/marketing-consent.ts");
const origin = "https://www.jorgelorenzo.coach";
const base = { nombre: "Prueba", email: "test@example.org", optIn: true, elapsedMs: 3500,
  consentVersion: consent.NEWSLETTER_CONSENT_VERSION };

function setup() {
  const writes = [], events = [];
  const db = {
    from(table) { assert.equal(table, "newsletter_subscribers"); return this; },
    select() { return this; }, eq() { return this; },
    maybeSingle() { return { data: { metadata: { kept: true }, source_list_ids: [4] } }; },
    upsert(row) { writes.push(row); return { error: null }; },
  };
  const { POST } = load("app/api/newsletter/subscribe/route.ts", {
    "@/lib/verify-lead": { verifyLead: async () => null },
    "@/lib/marketing-consent": consent,
    "@/lib/supabase-admin": { createAdminClient: () => db },
    "@/lib/whatsapp-consent": { normalizePhone: () => null },
  }, {
    process: { env: { HUB_CONTACT_EVENTS_URL: "https://hub.invalid", JORGE_LORENZO_COACH_CONTACT_EVENTS_SECRET: "test" } },
    fetch: async (_, options) => { events.push(JSON.parse(options.body)); return { ok: true }; },
  });
  const submit = data => POST(new Request(origin + "/api/newsletter/subscribe", {
    method: "POST", headers: { origin, cookie: "growth_attribution=%7B%22contact_list%22%3A%22other%22%7D" },
    body: JSON.stringify(data),
  }));
  return { submit, writes, events };
}

test("El primer envío cuenta desde que se abre la página y solo confirma un alta guardada", async () => {
  const { submit, writes, events } = setup();
  let time = 0, index = 0;
  const state = [base.nombre, base.email];
  const page = load("app/newsletter/page.tsx", {
    "@/components/LeadCheck": { useLeadCheck: () => ({ reset() {} }) },
    react: {
      useState(value) {
        const i = index++;
        state[i] ??= value;
        return [state[i], next => { state[i] = next; }];
      },
      useRef: current => ({ current }), useEffect: effect => effect(),
    },
    "@/lib/marketing-consent": consent, "@/lib/nav-links": { NAV_LINKS: [] },
    "@/lib/whatsapp-consent": {}, "@/components/Footer": {}, "@/components/NavHamburger": {},
  }, {
    performance: { now: () => time },
    fetch: (_, options) => submit(JSON.parse(options.body)),
  });
  function form(node) {
    if (node?.type === "form") return node.props;
    for (const child of [].concat(node?.props?.children ?? [])) {
      const match = form(child);
      if (match) return match;
    }
  }
  const { onSubmit } = form(page.default());
  time = 3500;
  await onSubmit({ preventDefault() {} });
  assert.equal(writes.length, 1);
  assert.equal(state[5], true);
  assert.deepEqual(writes[0].source_list_ids, [4, 15]);
  assert.equal(writes[0].metadata.kept, true);
  assert.equal(writes[0].metadata.latest_form_consent_version, base.consentVersion);
  assert.equal(events.length, 1);
  assert.equal(events[0].payload.contact_list, "newsletter-jorge-lorenzo");
  assert.equal(events[0].consent_text_version, base.consentVersion);
});

test("El filtro antispam, el formulario antiguo y la falta de consentimiento no generan altas", async () => {
  const { submit, writes, events } = setup();
  for (const [changes, status] of [
    [{ elapsedMs: 25 }, 429], [{ consentVersion: undefined }, 400],
    [{ website: "spam" }, 200], [{ optIn: false }, 400],
  ]) {
    const response = await submit({ ...base, ...changes });
    assert.equal(response.status, status);
    assert.notEqual((await response.json()).saved, true);
  }
  assert.equal(writes.length + events.length, 0);
});

test("Una pestaña antigua no puede confirmar un texto nuevo", async () => {
  const { POST } = load("app/api/newsletter/reconfirm/route.ts", {
    "@/lib/marketing-consent": consent, "@/lib/supabase-admin": {}, "@/lib/hub-newsletter-sync": {},
  });
  const response = await POST(new Request(origin, { method: "POST", body: JSON.stringify({ token: crypto.randomUUID() }) }));
  assert.equal(response.status, 400);
});
