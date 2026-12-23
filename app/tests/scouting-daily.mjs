import assert from "node:assert/strict";
import { segundosEnSala } from "../src/lib/daily.ts";
const entrada=(join_time,duration,user_id="alumno")=>({join_time,duration,user_id});
const registros=[entrada(-90,3690),entrada(1000,2000),entrada(5040,2600),entrada(0,7200,"otro")];
assert.equal(segundosEnSala(registros,"alumno",0,7200),5760);
assert.equal(segundosEnSala(registros,"ausente",0,7200),0);
assert.equal(segundosEnSala([entrada(0,7200),entrada(30,7100)],"alumno",0,7200),7200);
