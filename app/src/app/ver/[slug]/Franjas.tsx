"use client";
import { useState } from "react";
import { fechas, opciones, tramo } from "@/lib/scouting-horas";

export default function Franjas({initial}:{initial:number[]}) {
  const [values,setValues]=useState(initial);
  return <>
    {fechas.map((fecha,i)=><fieldset key={fecha} style={{border:0,padding:0}}>
      <legend style={{fontWeight:700}}>{fecha}</legend>
      {[...opciones[i],0].map((h,k)=>{
        const value=values[i]??-1;
        const checked=h ? value>0 && !!(value & (1<<k)) : value===0;
        return <label key={h} style={{display:"block",padding:"7px 0",cursor:"pointer"}}>
          <input type="checkbox" name={"s"+i} value={h||"libre"} checked={checked}
            onChange={()=>{
              const mask=Math.max(0,value) ^ (1<<k);
              const next=h ? mask||-1 : checked ? -1 : 0;
              setValues(prev=>prev.map((current,index)=>index===i?next:current));
            }}
            style={{accentColor:"var(--oro)",width:17,verticalAlign:"middle",marginRight:8}}/>
          {h?tramo(h):"Sin preferencia"}
        </label>;
      })}
    </fieldset>)}
    <div style={{gridColumn:"1/-1"}}>
      <button disabled={values.includes(-1)} className="btn-primary" style={{opacity:values.includes(-1) ? 0.55:1}}>Guardar disponibilidad</button>
      {values.includes(-1) && <p style={{marginTop:10}}>Elige una opción para cada sesión antes de guardar.</p>}
    </div>
  </>;
}
