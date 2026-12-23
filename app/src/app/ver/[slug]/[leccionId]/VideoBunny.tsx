"use client";

import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase-browser";

// Reproductor de Bunny Stream con registro de visionado.
// Escucha los eventos del reproductor (player.js) y guarda, por alumno y lección, el porcentaje máximo visto y
// el tiempo de reproducción acumulado. La marca «completada» sigue siendo manual.

const PLAYERJS_SRC = "https://assets.mediadelivery.net/playerjs/player-0.1.0.min.js";
const GUARDADO_CADA_MS = 20_000;
// Un salto de posición mayor que esto entre dos eventos seguidos se considera un avance manual, no reproducción.
const SALTO_MAXIMO_S = 3;
const UMBRAL_SUGERENCIA = 90;

type PlayerJs = {
  on(evento: string, cb: (data?: { seconds?: number; duration?: number }) => void): void;
  off?(evento: string): void;
};
type PlayerJsGlobal = { Player: new (el: HTMLIFrameElement) => PlayerJs };

function cargarPlayerJs(): Promise<PlayerJsGlobal | null> {
  const w = window as unknown as { playerjs?: PlayerJsGlobal };
  if (w.playerjs) return Promise.resolve(w.playerjs);
  return new Promise((resolve) => {
    let script = document.querySelector<HTMLScriptElement>(`script[src="${PLAYERJS_SRC}"]`);
    if (!script) {
      script = document.createElement("script");
      script.src = PLAYERJS_SRC;
      script.async = true;
      document.head.appendChild(script);
    }
    script.addEventListener("load", () => resolve(w.playerjs ?? null));
    script.addEventListener("error", () => resolve(null));
  });
}

export default function VideoBunny({
  src,
  leccionId,
  completada,
  porcentajeInicial,
  archivo, grupo,
}: {
  src: string;
  leccionId: number;
  completada: boolean;
  porcentajeInicial: number;
  archivo?:string;
  grupo?:boolean;
}) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [porcentaje, setPorcentaje] = useState(porcentajeInicial);

  useEffect(() => {
    const iframe = iframeRef.current;
    if (!iframe) return;

    const supabase = createClient();
    const pendientes: [number,number][]=[];
    async function guardarTramos(){
      if(!archivo || !pendientes.length || guardando || !duracion) return;
      guardando=true;
      try {
        while(pendientes.length){
          const lote=pendientes.slice(0,1);
          const {data,error}=await supabase.rpc(grupo?"curso_registrar_tramos":"scouting_registrar_tramos",{
            leccion:leccionId,archivo,dur:Math.ceil(duracion),partes:lote
          });
          if(error) break;
          pendientes.shift();
          if(!cancelado) setPorcentaje(Number(data));
        }
      } finally {guardando=false;}
    }
    let cancelado = false;
    let ultimaPos: number | null = null;
    let duracion = 0;
    let maxPos = 0;
    let pendienteS = 0; // reproducción aún sin guardar
    let maxGuardado = 0; // porcentaje ya enviado
    let guardando = false;

    async function guardar() {
      if(archivo) { await guardarTramos(); return; }
      if (guardando || duracion <= 0) return;
      const pct = Math.min(100, Math.floor((maxPos / duracion) * 100));
      const segundos = Math.floor(pendienteS);
      if (segundos < 1 && pct <= maxGuardado) return;
      guardando = true;
      const { error } = await supabase.rpc("registrar_visionado", {
        p_leccion_id: leccionId,
        p_porcentaje: pct,
        p_segundos: segundos,
        p_duracion_s: Math.round(duracion),
      });
      guardando = false;
      // Si falla, se conserva lo pendiente y se reintenta en el siguiente guardado.
      if (!error) {
        pendienteS -= segundos;
        maxGuardado = Math.max(maxGuardado, pct);
      }
    }

    function alOcultar() {
      if (document.visibilityState === "hidden") void guardar();
    }

    const intervalo = window.setInterval(() => void guardar(), GUARDADO_CADA_MS);
    document.addEventListener("visibilitychange", alOcultar);
    window.addEventListener("pagehide", alOcultar);

    void cargarPlayerJs().then((playerjs) => {
      if (cancelado || !playerjs) return;
      const player = new playerjs.Player(iframe);
      player.on("ready", () => {
        player.on("timeupdate", (d) => {
          const pos = d?.seconds;
          if (typeof pos !== "number") return;
          if (d?.duration && d.duration > 0) duracion = d.duration;
          if (ultimaPos !== null) {
            const avance = pos - ultimaPos;
            if (avance > 0 && avance <= SALTO_MAXIMO_S) {
              pendienteS += avance;
              const a=Math.floor(ultimaPos), b=Math.floor(pos);
              if(archivo && b>a && a>=0 && b<=duracion) {
                const anterior=pendientes[pendientes.length-1];
                if(anterior && !(guardando && pendientes.length===1) && anterior[1]===a && b-anterior[0]<=110) anterior[1]=b;
                else pendientes.push([a,b]);
              }
            }
          }
          ultimaPos = pos;
          if (pos > maxPos) maxPos = pos;
          if (!archivo && duracion > 0) {
            const pct = Math.min(100, Math.floor((maxPos / duracion) * 100));
            setPorcentaje((actual) => (pct > actual ? pct : actual));
          }
        });
        // Tras una pausa o un salto, la siguiente medida no debe contarse como reproducción.
        const reiniciar = () => { ultimaPos = null; void guardar(); };
        player.on("pause", reiniciar);
        player.on("seeked", () => { ultimaPos = null; });
        player.on("ended", () => {
          if (duracion > 0) maxPos = duracion;
          ultimaPos = null;
          void guardar();
        });
      });
    });

    return () => {
      cancelado = true;
      window.clearInterval(intervalo);
      document.removeEventListener("visibilitychange", alOcultar);
      window.removeEventListener("pagehide", alOcultar);
      void guardar();
    };
  }, [src, leccionId, archivo, grupo]);

  return (
    <>
      <div style={{ position: "relative", paddingBottom: "56.25%", background: "#000" }}>
        <iframe
          ref={iframeRef}
          src={src}
          style={{ position: "absolute", top: 0, left: 0, width: "100%", height: "100%", border: 0 }}
          allow="autoplay; fullscreen; picture-in-picture"
          allowFullScreen
        />
      </div>
      {!completada && porcentaje >= UMBRAL_SUGERENCIA && (
        <p style={{ fontSize: 13, color: "var(--texto-suave)", padding: "10px 16px 0" }}>
          Has visto la mayor parte del vídeo. Cuando quieras, puedes marcar la lección como completada.
        </p>
      )}
    </>
  );
}
