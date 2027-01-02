import { fullLabEntitlement } from "@/lib/course-installments/store";
import {scoutingCutCode} from "@/lib/scouting-cut-code";
import ScoutingCut from "./ScoutingCut";
import { programa, minutosPrograma } from "@/lib/edicion-directos";
import { SCOUTING_SLUG } from "@/lib/scouting-payment-links";
import AulaScouting from "./AulaScouting";
import type { ReactNode } from "react";
import Image from "next/image";
import { createClient } from "@/lib/supabase-server";
import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import ModuloAccordion from "./ModuloAccordion";
import NavBar from "@/components/NavBar";
import { createAdminClient } from "@/lib/supabase-admin";
import { estadoCertificado, formatMinutos, MINUTOS_SCOUTING, MINUTOS_VIDEO_LABORATORIO } from "@/lib/certificado";
import CertificadoPanel from "./CertificadoPanel";
import { readCourseEdition } from "@/lib/curso-landing";

export default async function PlayerIndex({ params, searchParams }: { searchParams: Promise<{horario?:string}>; params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const supabase = await createClient();

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect(`/login?redirect=/ver/${slug}`);

  // La ficha pública puede estar inactiva; un comprador conserva su acceso.
  const { data: curso } = await createAdminClient()
    .from("cursos")
    .select("*, modulos(id, titulo, portada_url, orden, lecciones_curso(id, titulo, duracion, orden, es_preview))")
    .eq("slug", slug)
    .single();

  if (!curso) notFound();

  const { data: acceso } = await supabase.rpc("tiene_acceso", { p_curso_id: curso.id });

  // También dejamos pasar si tiene acceso a al menos un módulo del curso
  const permisos = new Set<number>();
  if (!acceso) {
    const { data: modAcceso } = await supabase
      .from("accesos_modulo")
      .select("modulo_id")
      .eq("user_id", user.id)
      .in("modulo_id", (curso.modulos ?? []).map((m: { id: number }) => m.id));
    for (const row of modAcceso ?? []) permisos.add(row.modulo_id);
  }

  if (!acceso && !permisos.size) redirect(`/cursos/${slug}`);

  const { data: progresos } = await supabase
    .from("progreso")
    .select("leccion_id, completada")
    .eq("user_id", user.id);

  const scouting = slug === SCOUTING_SLUG;
  let individual: import("./AulaScouting").ClaseIndividual | undefined;
  let certificadoPanel: ReactNode = null;
  const plan=acceso ? await programa(createAdminClient(),curso.id) : null;
  const grupo=plan?.certificado ? plan : null;
  if ((slug === "laboratorio-2526" || scouting || grupo) && acceso && await fullLabEntitlement(user.id,curso.id).catch(()=>false)) {
    const admin = createAdminClient();
    const estado = await estadoCertificado(admin, user.id, curso.id,grupo);
    if (scouting && estado.sesion) {
      individual = {
        slug: estado.sesion.servicioSlug,
        minutos: estado.sesion.duracionMinutos,
        realizada: estado.minutosSesion > 0,
        fecha: estado.reservaPendiente?.fechaInicio,
        portada: estado.sesion.portada || curso.portada_url,
      };
    }
    // Si ya hay certificado y la sesión se ha realizado después, se actualizan las horas.
    if (!grupo && estado.certificado && !estado.certificado.revocado && estado.certificado.minutosSesion !== estado.minutosSesion) {
      await admin
        .from("certificados")
        .update({ minutos_sesion: estado.minutosSesion, actualizado_en: new Date().toISOString() })
        .eq("codigo", estado.certificado.codigo);
      estado.certificado.minutosSesion = estado.minutosSesion;
    }
    const { data: perfil } = await supabase.from("usuarios").select("nombre, apellido").eq("id", user.id).maybeSingle();
    const nombreInicial = [perfil?.nombre, perfil?.apellido].filter(Boolean).join(" ");
    const duracionSesion = estado.sesion?.duracionMinutos ?? 0;
    const base = grupo ? minutosPrograma(grupo) : scouting ? MINUTOS_SCOUTING : MINUTOS_VIDEO_LABORATORIO;
    const sinSesion = formatMinutos(base);
    const conSesion = formatMinutos(base + (scouting ? 45 : duracionSesion));
    if (!estado.certificado?.revocado) {
      certificadoPanel = (
        <CertificadoPanel grupo={grupo?{id:curso.id,directo:grupo.directo,grabacion:grupo.grabacion}:undefined} scouting={scouting} abierto={estado.abierto}
          leccionesTotal={estado.leccionesTotal}
          leccionesVistas={estado.leccionesVistas}
          elegible={estado.elegible}
          nombreInicial={nombreInicial}
          sesion={!grupo && estado.sesion ? { slug: estado.sesion.servicioSlug, titulo: estado.sesion.titulo, duracionLabel: formatMinutos(duracionSesion) } : null}
          sesionRealizada={estado.minutosSesion > 0}
          reservaPendienteLabel={
            estado.reservaPendiente
              ? new Date(estado.reservaPendiente.fechaInicio).toLocaleString("es-ES", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Madrid" })
              : null
          }
          certificado={
            estado.certificado
              ? { codigo: estado.certificado.codigo, horasLabel: scouting ? conSesion : formatMinutos(estado.certificado.minutosVideo + estado.certificado.minutosSesion) }
              : null
          }
          horasSinSesion={sinSesion}
          horasConSesion={conSesion}
        />
      );
    }
  }

  const edicion = readCourseEdition(curso.landing_config) || (slug === "laboratorio-2526" ? "Temporada 2025/26" : slug === "laboratorio-2627" ? "Temporada 2026/27" : "");
  const etiquetaCurso = edicion ? `Curso · ${edicion}` : "Curso";
  const modulos = curso.modulos?.sort((a: { orden: number }, b: { orden: number }) => a.orden - b.orden);
  if (slug === SCOUTING_SLUG) {
    const cutCode=acceso&&user.email_confirmed_at?await scoutingCutCode(user.id):null;
    return <>
      <NavBar logoHref="/cuenta" links={[{ label: "Mis cursos", href: "/cuenta" }]} />
      <AulaScouting individual={individual} notice={(await searchParams).horario} slug={slug} title={curso.titulo} edition={edicion}
        modules={(modulos ?? []).filter((m: { id: number }) => acceso || permisos.has(m.id))} />
      <div className="container" style={{paddingBottom:80}}>
        {cutCode && user.email && <>
          <h2 className="section-label">Recursos del curso</h2>
          <ScoutingCut email={user.email} code={cutCode}/>
        </>}
        {certificadoPanel}
        {!acceso && modulos?.length === 3 && modulos.every((m:{id:number})=>permisos.has(m.id)) &&
          <section style={{border:"1px solid var(--borde)",borderRadius:14,padding:24}}>
            <h3>Clase individual y certificado · 6 h 45 min</h3>
            <p>La inscripción completa incluye una videollamada de 45 minutos con Jorge a elegir en su agenda. El certificado se desbloquea al completar las tres sesiones.</p>
            <small>Tu acceso actual es por módulos.</small>
          </section>}
      </div>
    </>;
  }
  const primeraLeccion = modulos?.[0]?.lecciones_curso?.sort((a: { orden: number }, b: { orden: number }) => a.orden - b.orden)[0];

  return (
    <>
      <NavBar logoHref="/cuenta" links={[{ label: "← Mis cursos", href: "/cuenta" }]} />

      <div style={{ paddingTop: 80, minHeight: "100vh" }}>
        {/* Banner del curso */}
        {curso.portada_url && (
          <div style={{ position: "relative", width: "100%", height: 280, overflow: "hidden" }}>
            <Image src={curso.portada_url} alt={curso.titulo} fill priority
              style={{ objectFit: "cover", objectPosition: "center 30%" }} />
            <div style={{ position: "absolute", inset: 0, background: "linear-gradient(to bottom, rgba(10,10,10,0.2) 0%, rgba(10,10,10,0.85) 100%)" }} />
            <div className="curso-banner-overlay" style={{ position: "absolute", bottom: 0, left: 0, right: 0, padding: "24px 32px" }}>
              <p style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.12em", textTransform: "uppercase", color: "var(--oro)", marginBottom: 6 }}>{etiquetaCurso}</p>
              <h2 style={{ fontSize: "clamp(20px, 3vw, 32px)", marginBottom: 0 }}>{curso.titulo}</h2>
            </div>
          </div>
        )}

        <div className="container" style={{ paddingTop: 40 }}>
          {!curso.portada_url && <><p className="section-label">{etiquetaCurso}</p><h2 style={{ marginBottom: 8 }}>{curso.titulo}</h2></>}
          {primeraLeccion && (
            <Link href={`/ver/${slug}/${primeraLeccion.id}`} className="btn-primary" style={{ display: "inline-block", marginBottom: 40 }}>
              Empezar →
            </Link>
          )}

          {certificadoPanel}

          <ModuloAccordion
            modulos={modulos ?? []}
            slug={slug}
            completadas={progresos?.filter((p) => p.completada).map((p) => p.leccion_id) ?? []}
          />
        </div>
      </div>
    </>
  );
}
