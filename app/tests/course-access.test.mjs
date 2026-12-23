import test from "node:test";
import assert from "node:assert/strict";
import { safeReturnPath } from "../src/lib/safe-return-path.ts";
import { classroomWindow } from "../src/lib/classroom-window.ts";

test("internal navigation only", () => {
  for (const path of [null, "", "https://evil.invalid", "//evil.invalid", "/\\evil.invalid", "/%2Fevil.invalid", "/x/..//evil.invalid", "/x/../%2Fevil.invalid", "/\nevil.invalid"]) assert.equal(safeReturnPath(path), "/cuenta", path);
  for (const path of ["/cuenta", "/ver/scouting/1", "/drills/activar?x=1", "/nueva-contrasena"]) assert.equal(safeReturnPath(path), path);
});

const lesson = { fecha_inicio: "2027-01-19T19:00:00+01:00", duracion_minutos: 120, acceso_previo_minutos: 15, estado: "programada" };
const t = Date.parse(lesson.fecha_inicio);

test("student enters only between opening and closing; owner may prepare early", () => {
  assert.equal(classroomWindow(lesson, false, t-16*60_000).status, 423);
  assert.equal(classroomWindow(lesson, true, t-16*60_000).status, 200);
  assert.equal(classroomWindow(lesson, false, t-15*60_000).status, 200);
  assert.equal(classroomWindow(lesson, false, t+120*60_000).status, 410);
  assert.equal(classroomWindow(lesson, true, t+120*60_000).status, 410);
});

test("cancelled, ended and invalid lessons never grant entrance", () => {
  for (const estado of ["cancelada", "finalizada", "unknown"]) assert.notEqual(classroomWindow({...lesson, estado}, true, t).status, 200);
  assert.equal(classroomWindow({...lesson, fecha_inicio:"invalid"}, true, t).status, 503);
  assert.equal(classroomWindow({...lesson, duracion_minutos:0}, true, t).status, 503);
});

import { ensureDailyRoom, createDailyMeetingToken } from "../src/lib/daily.ts";
test("Daily refuses public rooms; private room requires tokens and uses no knocking", async () => {
  const priorFetch = globalThis.fetch;
  try {
    process.env.DAILY_API_KEY = "test-fixture";
    globalThis.fetch = async () => new Response(JSON.stringify({ url:"https://room.invalid/aula-3", privacy:"public" }));
    await assert.rejects(ensureDailyRoom(3), /not private/);
    let requestBody;
    globalThis.fetch = async (_url, init) => {
      if (init.method === "POST") requestBody = JSON.parse(init.body);
      return new Response(JSON.stringify({ url:"https://room.invalid/aula-3", privacy:"private" }));
    };
    assert.equal((await ensureDailyRoom(3)).privacy, "private");
    assert.equal(requestBody.properties.enable_knocking, false);
    globalThis.fetch = async (_url, init) => {
      requestBody = JSON.parse(init.body);
      return new Response(JSON.stringify({ token:"fake-token" }));
    };
    assert.equal(await createDailyMeetingToken({roomName:"aula-3",userId:"fixture",userName:"Fixture",isOwner:false,expiresAt:new Date(t+60_000)}), "fake-token");
    assert.equal(requestBody.properties.room_name, "aula-3");
    assert.equal(requestBody.properties.is_owner, false);
    assert.equal(requestBody.properties.exp, (t+60_000)/1000);
  } finally { globalThis.fetch = priorFetch; delete process.env.DAILY_API_KEY; }
});
