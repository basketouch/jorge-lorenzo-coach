import assert from "node:assert/strict";
import { definirEdicion, validarCambio, acreditada, fechaSesion } from "../src/lib/asistencia-curso.ts";
import { calendario, fechas } from "../src/lib/scouting-horas.ts";

const curso = definirEdicion({cursoId:6,nombre:"Scouting",directo:80,grabacion:90,sesiones:calendario});
const otro = definirEdicion({cursoId:99,nombre:"Prueba",directo:75,grabacion:95,
  sesiones:[{id:901,fecha:"2027-05-01",minutos:60},{id:902,fecha:"2027-06-02",minutos:90}]});
assert.deepEqual(calendario.map(s=>fechaSesion(s.fecha)),fechas);
assert.equal(fechaSesion(otro.sesiones[1].fecha,true),"2 jun");
assert.equal(acreditada(curso,79,89,false),false);
assert.equal(acreditada(curso,80,null,false),true);
assert.equal(acreditada(curso,null,90,false),true);
assert.equal(acreditada(otro,null,90,false),false);
assert.equal(acreditada(otro,75,null,false),true);
assert.equal(acreditada(otro,null,null,true),true);
assert.throws(()=>definirEdicion({...otro,sesiones:[]}));
assert.throws(()=>definirEdicion({...otro,sesiones:[...otro.sesiones,otro.sesiones[1]]}));
const form=new FormData();
form.set("alumno","a");
form.set("accion","marcar");
form.set("sesion","901");
assert.equal(validarCambio(curso,["a"],form),null);
assert.equal(validarCambio(otro,[],form),null);
assert.equal(validarCambio(otro,["a"],form).leccion_id,901);
form.set("accion","quitar");
assert.equal(validarCambio(otro,["a"],form).accion,"quitar");
form.set("accion","otro");
assert.equal(validarCambio(otro,["a"],form),null);
