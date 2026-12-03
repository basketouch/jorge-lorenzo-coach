"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type Opcion = { slug: string; nombre: string };
type Vinculo = { entidad: string; origen: string; avisoPago: boolean };

export default function EntidadUsuario({ userId, vinculos, opciones }: { userId: string; vinculos: Vinculo[]; opciones: Opcion[] }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const nombre = (slug: string) => opciones.find((o) => o.slug === slug)?.nombre ?? slug;
  const disponibles = opciones.filter((o) => !vinculos.some((v) => v.entidad === o.slug));

  async function enviar(entidad: string, action: "grant" | "revoke") {
    setLoading(true);
    await fetch("/api/admin/entidad", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId, entidad, action }),
    });
    setLoading(false);
    router.refresh();
  }

  return (
    <div style={{ paddingTop: 14 }}>
      <p style={{ fontSize: 13, color: "var(--texto-suave)", marginBottom: 8 }}>Colaboración de origen</p>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        {vinculos.length === 0 && <span style={{ fontSize: 13, color: "var(--texto-suave)" }}>Ninguna</span>}
        {vinculos.map((v) => (
          <span key={v.entidad} style={{ fontSize: 12, border: "1px solid var(--borde)", borderRadius: 999, padding: "4px 6px 4px 12px", display: "inline-flex", gap: 6, alignItems: "center" }}>
            <span>
              {nombre(v.entidad)}
              <span style={{ color: "var(--texto-suave)", marginLeft: 6 }}>
                {v.origen === "compra" ? (v.avisoPago ? "· compra, informado" : "· compra") : "· manual"}
              </span>
            </span>
            <button type="button" disabled={loading} onClick={() => enviar(v.entidad, "revoke")} aria-label={"Quitar " + nombre(v.entidad)}
              style={{ background: "none", border: 0, color: "var(--texto-suave)", cursor: "pointer", fontSize: 14, lineHeight: 1 }}>×</button>
          </span>
        ))}
        {disponibles.length > 0 && (
          <select
            value=""
            disabled={loading}
            onChange={(e) => e.target.value && enviar(e.target.value, "grant")}
            style={{ fontSize: 12, background: "transparent", color: "var(--texto-suave)", border: "1px solid var(--borde)", borderRadius: 6, padding: "4px 8px" }}
          >
            <option value="">+ Añadir colaboración</option>
            {disponibles.map((o) => <option key={o.slug} value={o.slug}>{o.nombre}</option>)}
          </select>
        )}
      </div>
    </div>
  );
}
