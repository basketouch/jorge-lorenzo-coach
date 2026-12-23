import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import ts from "typescript";

const source = await readFile(new URL("../src/lib/curso-landing.ts", import.meta.url), "utf8");
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } });
const { resolveLanding, validLanding, readCourseEdition } = await import("data:text/javascript;base64," + Buffer.from(outputText).toString("base64"));

const scouting = { slug: "scouting-del-analisis-al-plan-de-partido" };
test("edition stays blank until configured and old landing payloads remain valid", () => {
  const legacy = resolveLanding(scouting);
  assert.equal(legacy.labels.edicion, "");
  delete legacy.labels.edicion;
  assert.equal(validLanding(legacy), true);
  assert.equal(resolveLanding({ ...scouting, landing_config: legacy }).labels.edicion, "");
  assert.equal(resolveLanding({ slug: "laboratorio-2526" }).labels.edicion, "");
});
test("edition is editable and trimmed independently of the level or course title", () => {
  const config = resolveLanding(scouting);
  config.labels.edicion = " 1.ª edición ";
  assert.equal(validLanding(config), true);
  assert.equal(readCourseEdition(config), "1.ª edición");
  const next = resolveLanding({ ...scouting, landing_config: config });
  assert.equal(next.labels.edicion, "1.ª edición");
  assert.equal(next.labels.kicker, "Formación práctica · Nivel 1");
  config.labels.edicion = "  ";
  assert.equal(readCourseEdition(config), "");
});
test("invalid saved editions are hidden and rejected for writes", () => {
  for (const edition of [42, null, "A".repeat(61), "1.ª edición\nTexto adicional"]) {
    const config = resolveLanding(scouting);
    config.labels.edicion = edition;
    assert.equal(validLanding(config), false);
    assert.equal(readCourseEdition(config), "");
  }
});
