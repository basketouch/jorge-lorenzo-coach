"use client";
import { useState } from "react";
import { preferencias, seleccion } from "@/lib/scouting-horas";

export default function Franjas({initial}:{initial?:number[]}) {
  const [value,setValue] = useState(seleccion(initial));
  return <fieldset style={{border:0,padding:0,minWidth:0}}>
    <legend style={{fontWeight:700,marginBottom:10}}>Elige una franja · Hora de Madrid</legend>
    {preferencias.map(f=>
      <label key={f.id} style={{display:"flex",alignItems:"center",gap:10,padding:"12px 14px",cursor:"pointer",marginBottom:8,borderRadius:8,border:"1px solid "+(value===f.id?"var(--oro)":"var(--borde)")}}>
        <input type="radio" name="franja" required value={f.id} checked={value===f.id}
          onChange={()=>setValue(f.id)} style={{accentColor:"var(--oro)",width:17,flexShrink:0}}/>
        {f.etiqueta}
      </label>)}
    <button disabled={!value} className="btn-primary" style={{marginTop:8,opacity:value?1:0.55}}>Guardar preferencia</button>
  </fieldset>;
}
