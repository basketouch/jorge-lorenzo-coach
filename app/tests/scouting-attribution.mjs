import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isScoutingLanding, landingRef, scoutingAttribution, scoutingRef } from "../src/lib/scouting-source.ts";

test("la visita y el pago comparten referencia, incluso en Threads y TikTok", () => {
  for (const source of ["hub","instagram","facebook","youtube","x","linkedin","threads","tiktok","skool","whatsapp","telegram","basketouch"]) {
    const campaign = "scouting-2027-01-e01-apertura-01-v1";
    const ref = landingRef("?utm_campaign=" + campaign + "&utm_source=" + source);
    assert.equal(ref, scoutingRef(source,campaign));
    assert.deepEqual(scoutingAttribution(ref), {utm_source:source, utm_campaign:campaign, utm_medium:source==="hub"?"email":"social"});
  }
});
test("sin inventar etiquetas, aceptar duplicados ni aportar datos personales", () => {
  for (const query of ["","?utm_campaign=x","?utm_campaign=test%40example.com&utm_source=hub","?utm_source=x&utm_source=hub&utm_campaign=ok","?utm_source=otro&utm_campaign=ok","?utm_source=hub&utm_campaign="+ "a".repeat(121)]) {
    assert.equal(landingRef(query),"");
  }
  assert.deepEqual(scoutingAttribution("jl1_x_enero_extra"),{});
  const slug = readFileSync(new URL("../src/lib/scouting-payment-links.ts",import.meta.url),"utf8").match(/SCOUTING_SLUG = "([^"]+)"/)[1];
  assert.ok(isScoutingLanding("/cursos/"+slug));
  assert.ok(isScoutingLanding("/cursos/"+slug+"/"));
  assert.ok(!isScoutingLanding("/ver/"+slug));
  assert.ok(!isScoutingLanding("/cursos/"+slug+"-mas"));
});
