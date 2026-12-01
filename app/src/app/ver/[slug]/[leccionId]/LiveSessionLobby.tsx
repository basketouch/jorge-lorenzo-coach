"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";

function formatCountdown(milliseconds: number) {
  const seconds = Math.max(0, Math.ceil(milliseconds / 1000));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const rest = seconds % 60;
  return hours > 0
    ? `${hours} h ${String(minutes).padStart(2, "0")} min`
    : `${minutes} min ${String(rest).padStart(2, "0")} s`;
}

export default function LiveSessionLobby({
  title,
  courseTitle,
  moduleTitle,
  startsAt,
  duration,
  earlyAccess,
}: {
  title: string;
  courseTitle: string;
  moduleTitle: string;
  startsAt: string;
  duration: number;
  earlyAccess: number;
}) {
  const router = useRouter();
  const opensAt = useMemo(() => new Date(startsAt).getTime() - earlyAccess * 60_000, [startsAt, earlyAccess]);
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    const tick = () => {
      const next = Date.now();
      setNow(next);
      if (next >= opensAt) router.refresh();
    };
    tick();
    const interval = window.setInterval(tick, 1_000);
    return () => window.clearInterval(interval);
  }, [opensAt, router]);

  const sessionDate = new Intl.DateTimeFormat("es-ES", { weekday: "long", day: "numeric", month: "long" }).format(new Date(startsAt));
  const sessionTime = new Intl.DateTimeFormat("es-ES", { hour: "2-digit", minute: "2-digit" }).format(new Date(startsAt));
  const opensTime = new Intl.DateTimeFormat("es-ES", { hour: "2-digit", minute: "2-digit" }).format(new Date(opensAt));

  return (
    <section style={{ minHeight: "min(64vw, 620px)", display: "grid", placeItems: "center", padding: "clamp(22px, 5vw, 56px)", background: "radial-gradient(circle at 75% 0%, rgba(201,168,76,.12), transparent 35%), #121212", borderBottom: "1px solid var(--borde)" }}>
      <div style={{ width: "min(820px, 100%)", background: "rgba(22,25,31,.94)", border: "1px solid rgba(201,168,76,.45)", borderRadius: 12, overflow: "hidden", boxShadow: "0 22px 52px rgba(0,0,0,.24)" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px 18px", flexWrap: "wrap", padding: "14px 20px", borderBottom: "1px solid var(--borde)", background: "rgba(201,168,76,.06)" }}>
          <span style={{ minWidth: 0, color: "var(--oro)", fontSize: 11, fontWeight: 800, letterSpacing: 1.4 }}>AULA VIRTUAL · JORGE LORENZO</span>
          <span style={{ display: "inline-flex", alignItems: "center", flexShrink: 0, gap: 7, marginLeft: "auto", color: "#e1bd52", fontSize: 11, fontWeight: 800, letterSpacing: .8, whiteSpace: "nowrap" }}><i style={{ width: 7, height: 7, display: "inline-block", borderRadius: "50%", background: "#e1bd52" }} /> PRÓXIMA SESIÓN</span>
        </div>
        <div style={{ padding: "clamp(24px, 4vw, 42px)" }}>
          <p style={{ color: "var(--texto-suave)", fontSize: 13, marginBottom: 10 }}>{courseTitle} <span style={{ color: "var(--oro)", margin: "0 7px" }}>·</span> {moduleTitle}</p>
          <h1 style={{ color: "var(--blanco)", fontSize: "clamp(28px, 4.6vw, 48px)", letterSpacing: "-.035em", lineHeight: 1.06, margin: "0 0 28px" }}>{title}</h1>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", borderTop: "1px solid var(--borde)", borderBottom: "1px solid var(--borde)", marginBottom: 28 }}>
            <SessionFact label="FECHA" value={sessionDate} />
            <SessionFact label="EMPIEZA" value={sessionTime} bordered />
            <SessionFact label="DURACIÓN" value={`${duration} min`} bordered />
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "auto minmax(0, 1fr)", gap: 16, alignItems: "center", padding: 16, borderRadius: 8, border: "1px solid rgba(201,168,76,.3)", background: "#1c1a16" }}>
            <div aria-hidden="true" style={{ width: 38, height: 38, display: "grid", placeItems: "center", borderRadius: "50%", background: "#3d3420", color: "var(--oro)", fontWeight: 900 }}>J</div>
            <div><p style={{ color: "var(--blanco)", fontSize: 14, fontWeight: 700, marginBottom: 2 }}>Imparte Jorge Lorenzo</p><p style={{ color: "var(--texto-suave)", fontSize: 13 }}>Podrás entrar al aula a las {opensTime}, {earlyAccess} min antes de empezar.</p></div>
          </div>
          <div style={{ display: "flex", alignItems: "end", justifyContent: "space-between", gap: 18, marginTop: 28, flexWrap: "wrap" }}>
            <div><p style={{ color: "var(--texto-suave)", fontSize: 11, fontWeight: 800, letterSpacing: 1.05, marginBottom: 4 }}>EL AULA ABRE EN</p><p aria-live="polite" style={{ color: "var(--oro-claro)", fontSize: "clamp(24px, 3vw, 34px)", fontWeight: 800, lineHeight: 1 }}>{now === null ? "Calculando…" : formatCountdown(opensAt - now)}</p></div>
            <p style={{ maxWidth: 260, color: "var(--texto-suave)", fontSize: 12, lineHeight: 1.55, textAlign: "right" }}>El acceso es automático para alumnos matriculados. Cámara, micro y chat se activarán al entrar.</p>
          </div>
        </div>
      </div>
    </section>
  );
}

function SessionFact({ label, value, bordered = false }: { label: string; value: string; bordered?: boolean }) {
  return <div style={{ minWidth: 0, padding: "16px 14px", borderLeft: bordered ? "1px solid var(--borde)" : undefined }}><p style={{ color: "var(--texto-suave)", fontSize: 10, fontWeight: 800, letterSpacing: 1, marginBottom: 5 }}>{label}</p><p style={{ color: "var(--texto)", fontSize: 14, fontWeight: 700, lineHeight: 1.3, textTransform: label === "FECHA" ? "capitalize" : undefined }}>{value}</p></div>;
}
