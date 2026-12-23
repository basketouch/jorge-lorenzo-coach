import assert from "node:assert/strict";
import {leerRespuesta, seleccion, franjas} from "../src/lib/scouting-horas.ts";
for (const [id,mask] of [["1",1],["2",2],["3",4],["libre",0]]) {
  const f=new FormData();
  f.set("franja",id);
  assert.deepEqual(leerRespuesta(f),[mask,mask,mask]);
  assert.equal(seleccion(leerRespuesta(f)),id);
}
assert.equal(seleccion([1,2,1]),undefined);
assert.equal(franjas[1].etiqueta,"Domingos 19:00–21:00 · Miércoles 20:00–22:00");
for(const values of [[],["4"],["1","libre"],["1","3"],["18"]]){
  const f=new FormData();
  for(const v of values) f.append("franja",v);
  assert.equal(leerRespuesta(f),null);
}
const old=new FormData();
old.set("s0","18");
old.set("franja","2");
assert.equal(leerRespuesta(old),null);
