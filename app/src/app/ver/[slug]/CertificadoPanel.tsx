"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";

type Props = {
  scouting?: boolean;
  grupo?:{id:number;directo:number;grabacion:number};
  abierto?:boolean;
  leccionesTotal: number;
  leccionesVistas: number;
  elegible: boolean;
  nombreInicial: string;
  sesion: { slug: string; titulo: string; duracionLabel: string } | null;
  sesionRealizada: boolean;
  reservaPendienteLabel: string | null;
  certificado: { codigo: string; horasLabel: string } | null;
  horasSinSesion: string;
  horasConSesion: string;
};

export default function CertificadoPanel(p: Props) {
  const router = useRouter();
  const [nombre, setNombre] = useState(p.nombreInicial);
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const porcentaje = p.leccionesTotal ? Math.round((p.leccionesVistas / p.leccionesTotal) * 100) : 0;
  const disponible = p.elegible || p.certificado !== null;
  const faltan = p.leccionesTotal - p.leccionesVistas;

  async function emitir() {
    setError(null);
    if (nombre.trim().length < 2) {
      setError("Escribe tu nombre completo tal como quieres que figure.");
      return;
    }
    setEnviando(true);
    try {
      const res = await fetch("/api/certificado", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nombre, cursoId:p.grupo?.id, scouting: p.scouting }),
      });
      const json = (await res.json()) as { codigo?: string; error?: string };
      if (!res.ok || !json.codigo) throw new Error(json.error ?? "No se ha podido emitir el certificado.");
      router.push(`/certificado/${json.codigo}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se ha podido emitir el certificado.");
      setEnviando(false);
    }
  }

  return (
    <section style={{ border: "1px solid var(--borde)", borderRadius: 8, padding: "24px 28px", marginBottom: 40, background: "rgba(201,168,76,0.04)" }}>
      <p style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.12em", textTransform: "uppercase", color: "var(--oro)", marginBottom: 6 }}>Tu certificado</p>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap", marginBottom: 16 }}>
        <h3 style={{ fontSize: 20, margin: 0 }}>Certificado de formación completada</h3>
        <span
          style={{
            fontSize: 12, fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase", padding: "5px 12px", borderRadius: 999,
            color: disponible ? "#6fcf97" : "var(--texto-suave)",
            border: `1px solid ${disponible ? "#6fcf97" : "var(--borde)"}`,
            background: disponible ? "rgba(111,207,151,0.08)" : "transparent",
          }}
        >
          {disponible ? "Disponible" : "No disponible"}
        </span>
      </div>

      {p.grupo ? <p style={{fontSize:14,marginBottom:16}}>El certificado de {p.horasSinSesion} estará disponible tras el último directo al completar todas las sesiones.</p> : p.scouting ? (
        <p style={{fontSize:14,color:"var(--texto-suave)",marginBottom:16}}>
          El certificado de {p.horasConSesion} se habilita al finalizar el último directo y completar las tres sesiones. Puedes hacer la clase individual después.
        </p>
      ) : p.sesion && (
        <p style={{ fontSize: 14, color: "var(--texto-suave)", margin: "0 0 16px" }}>
          El curso completo son <strong style={{ color: "var(--texto)" }}>{p.horasConSesion}</strong>: {p.horasSinSesion} {p.scouting ? "en tres sesiones" : "de vídeo"} y una clase individual de {p.sesion.duracionLabel} con Jorge.
        </p>
      )}

      <div style={{ marginBottom: 20 }}>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, color: "var(--texto-suave)", marginBottom: 6 }}>
          <span>{p.grupo ? `Por sesión · ${p.grupo.directo} % en directo o ${p.grupo.grabacion} % de la grabación` : p.scouting ? "Por sesión · 80 % en directo o 90 % de la grabación" : "Vídeos vistos (al menos al 90 %)"}</span>
          <span>{p.leccionesVistas} de {p.leccionesTotal}</span>
        </div>
        <div style={{ height: 6, background: "var(--borde)", borderRadius: 3, overflow: "hidden" }}>
          <div style={{ width: `${porcentaje}%`, height: "100%", background: "var(--oro)" }} />
        </div>
      </div>

      {!p.scouting && p.sesion && (
        <div style={{ borderTop: "1px solid var(--borde)", paddingTop: 16, marginBottom: 20 }}>
          <p style={{ fontSize: 15, fontWeight: 600, marginBottom: 4 }}>Tu clase individual con Jorge · {p.sesion.duracionLabel}</p>
          {p.sesionRealizada ? (
            <p style={{ fontSize: 14, color: "var(--texto-suave)", margin: 0 }}>Clase realizada.</p>
          ) : p.reservaPendienteLabel ? (
            <p style={{ fontSize: 14, color: "var(--texto-suave)", margin: 0 }}>Reservada para el {p.reservaPendienteLabel}.</p>
          ) : (
            <>
              <p style={{ fontSize: 14, color: "var(--texto-suave)", margin: "0 0 12px" }}>
                Forma parte de tu curso: una conversación individual por videollamada para repasar lo que más te ha servido y aplicarlo con tu equipo. No tiene coste y puedes pedir tu certificado sin esperar a hacerla.
              </p>
              <Link href={`/mentoria/${p.sesion.slug}`} className="btn-secondary">Reservar mi clase</Link>
            </>
          )}
        </div>
      )}

      <div style={{ borderTop: "1px solid var(--borde)", paddingTop: 16 }}>
        {p.certificado ? (
          <>
            <Link href={`/certificado/${p.certificado.codigo}`} className="btn-primary" style={{ display: "inline-block" }}>Ver y descargar mi certificado</Link>
          </>
        ) : p.elegible ? (
          <>
            <label htmlFor="cert-nombre" style={{ display: "block", fontSize: 13, color: "var(--texto-suave)", marginBottom: 6 }}>
              Nombre que figurará en el certificado
            </label>
            <input
              id="cert-nombre"
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              maxLength={120}
              style={{ width: "100%", maxWidth: 420, padding: "10px 12px", borderRadius: 4, border: "1px solid var(--borde)", background: "transparent", color: "var(--texto)", marginBottom: 12 }}
            />
            <div>
              <button type="button" className="btn-primary" onClick={emitir} disabled={enviando} style={{ cursor: "pointer" }}>
                {enviando ? "Emitiendo…" : "Obtener mi certificado"}
              </button>
            </div>
            {error && <p role="alert" style={{ fontSize: 13, color: "#e5655a", marginTop: 10 }}>{error}</p>}
          </>
        ) : (
          <p style={{ fontSize: 14, color: "var(--texto-suave)", margin: 0 }}>
            {p.grupo ? (faltan ? "Completa las sesiones pendientes en directo o mediante la grabación." : "El certificado se habilitará al finalizar los directos.") : p.scouting && !p.abierto && faltan===0 ? "Has completado las tres sesiones. El certificado estará disponible al finalizar el último directo." : p.scouting ? `Te ${faltan === 1 ? "falta 1 sesión" : `faltan ${faltan} sesiones`}. La asistencia se actualiza tras cada directo.` : <>Te {faltan === 1 ? "falta 1 vídeo" : `faltan ${faltan} vídeos`} por ver para poder descargarlo.</>}
          </p>
        )}
      </div>
    </section>
  );
}
