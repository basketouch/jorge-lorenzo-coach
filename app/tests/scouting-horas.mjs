import assert from "node:assert/strict";
import {leerRespuesta,contar,opciones} from "../src/lib/scouting-horas.ts";
for(let a=0;a<8;a++)for(let b=0;b<8;b++)for(let c=0;c<8;c++){
  const f=new FormData();
  [a,b,c].forEach((m,i)=>{
    if(!m) f.append("s"+i,"libre");
    else opciones[i].forEach((v,k)=>{if(m&(1<<k))f.append("s"+i,String(v))});
  });
  assert.deepEqual(leerRespuesta(f),[a,b,c]);
}
assert.deepEqual(contar([[1,0,3],[2,1,1],[7,2,7],[0,0,0]],0),[2,2,1]);
const bad=new FormData();
bad.append("s0","libre");
bad.append("s0","18");
bad.append("s1","18");
assert.deepEqual(leerRespuesta(bad),[-1,-1,-1]);
