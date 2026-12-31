const assert = require("node:assert/strict");
const ts = require("typescript");
const fs = require("node:fs");
const test = require("node:test");

// Exercise the actual submit handlers without a Supabase connection or a browser session.
function form(path, auth) {
  const messages = [];
  const mocks = {
    react: { useState: v => [v, x => messages.push(x)] },
    "react/jsx-runtime": require("react/jsx-runtime"),
    "next/navigation": { useSearchParams: () => new URLSearchParams() },
    "@/lib/supabase-browser": { createClient: () => ({ auth }) },
    "@/lib/safe-return-path": { safeReturnPath: () => "/cuenta" },
  };
  const out = {};
  const code = ts.transpileModule(fs.readFileSync("src/app/" + path + ".tsx","utf8"), {
    compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
  }).outputText;
  new Function("exports","require","FormData",code)(out, k => mocks[k] || {}, Map);
  const el = out.default();
  assert.equal(el.props.method, "post");
  return async fields => {
    await el.props.onSubmit({preventDefault(){},currentTarget:Object.entries(fields)});
    return messages.join(" ");
  };
}

test("Login reads autofill at submit, trims only the email and distinguishes service failures",async()=>{
  for (const [error, message] of [[{code:"invalid_credentials"},/incorrectos/],[{status:429},/Demasiados/],[{status:503},/conexión/]]) {
    let submitted;
    const submit = form("login/LoginForm",{signInWithPassword: async fields => {submitted=fields; return {error}}});
    const password = "  synthetic test! ";
    const result = await submit({email:" test@example.invalid ",password});
    assert.deepEqual(submitted,{email:"test@example.invalid",password});
    assert.match(result,message);
  }
});
test("Recovery compares both fields and preserves whitespace",async()=>{
  let submitted;
  const submit = form("nueva-contrasena/NuevaContrasenaForm",{updateUser: async fields => {submitted=fields;return {error:null}}});
  const password = "  synthetic test! ";
  await submit({password,confirm:password.trim()});
  assert.equal(submitted,undefined);
  await submit({password,confirm:password});
  assert.deepEqual(submitted,{password});
});
