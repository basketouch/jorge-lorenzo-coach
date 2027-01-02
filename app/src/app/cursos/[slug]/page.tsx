import { sandboxEnabled, installmentsSalesEnabled, LAB_PLAN } from "@/lib/course-installments/model";
import {newGiftSalesEnabled,GIFT_CONTENT} from "@/lib/course-gifts";
import { publishedCourse, shareMetadata } from "@/lib/course-share";
import {openingAccess} from "@/lib/course-opening";
import { scoutingRef } from "@/lib/scouting-source";
import { calendario, franjas, tramo, resumen, cierre } from "@/lib/scouting-horas";
import Image from "next/image";
import { createAdminClient } from "@/lib/supabase-admin";
import { requireAdmin } from "@/lib/admin-guard";
import type { Metadata } from "next";
import { createClient } from "@/lib/supabase-server";
import Footer from "@/components/Footer";
import { notFound } from "next/navigation";
import CurriculumAccordion from "./CurriculumAccordion";
import CourseEditionLabel from "@/components/CourseEditionLabel";
import { resolveLanding } from "@/lib/curso-landing";
import SiteNav from "@/components/SiteNav";
import CuentaAtras from "./CuentaAtras";
import StripeCheckoutButton, { CoursePurchaseLink } from "@/components/StripeCheckoutButton";
import { formatPrecio } from "@/lib/format-price";
import { SCOUTING_ID, SCOUTING_SLUG, scoutingOffer } from "@/lib/scouting-payment-links";

export const dynamic = "force-dynamic";

type CursoPageProps = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
};

export async function generateMetadata({ params, searchParams }: CursoPageProps): Promise<Metadata> {
  const query=await searchParams;
  if (query.preview === "1") {
    return { robots: { index: false, follow: false, noarchive: true } };
  }
  const course = await publishedCourse((await params).slug);
  return course ? shareMetadata(course, query.utm_content) : {};
}

export default async function CursoPage({ params, searchParams }: CursoPageProps) {
  const { slug } = await params;
  const paramsWeb = await searchParams;
  const sourceRef = scoutingRef(paramsWeb.utm_source,paramsWeb.utm_campaign);
  const previsualizacion = paramsWeb.preview === "1";

  // Never query a draft until server-side admin authorization succeeds.
  const adminDb = previsualizacion ? (await requireAdmin()).admin : createAdminClient();
  const consulta = adminDb
    .from("cursos")
    .select("*, modulos(id, titulo, orden, fecha_apertura, fecha_cierre_venta, precio, stripe_price_id, portada_url, lecciones_curso(id, titulo, duracion, es_preview, orden))")
    .eq("slug", slug);
  const { data: curso } = await (previsualizacion ? consulta : consulta.eq("activo", true)).single();

  if (!curso) notFound();

  // Usuario (puede ser anónimo)
  let user = null;
  let tieneAcceso = false;
  if (!previsualizacion) {
    try {
      const supabase = await createClient();
      const { data: { user: u } } = await supabase.auth.getUser();
      user = u;
      if (user) {
        const { data } = await supabase.rpc("tiene_acceso", { p_curso_id: curso.id });
        tieneAcceso = !!data;
      }
    } catch { /* anónimo */ }
  }

  const modulos = (curso.modulos ?? []).sort((a: { orden: number }, b: { orden: number }) => a.orden - b.orden);
  const totalLecciones = modulos.reduce(
    (acc: number, m: { lecciones_curso: unknown[] }) => acc + (m.lecciones_curso?.length ?? 0), 0
  );

  // Venta activa: (manual o fecha_apertura pasada) Y fecha_cierre no pasada
  const enVentaAuto = curso.fecha_apertura ? new Date(curso.fecha_apertura) <= new Date() : false;
  const cierrePasado = curso.fecha_cierre ? new Date(curso.fecha_cierre) <= new Date() : false;
  const access=previsualizacion?{allowed:true,priority:false}:await openingAccess(slug);
  const enVentaReal = access.allowed && (curso.en_venta || enVentaAuto) && !cierrePasado;
  // Simulate the commercial layout without actually opening sales.
  const enVenta = previsualizacion || enVentaReal;

  // Precios: usar campos específicos si existen, si no caer a precio base
  const esScouting = curso.id === SCOUTING_ID || slug === SCOUTING_SLUG;
  let full=false;
  if(!esScouting&&enVentaReal&&"capacity" in access&&access.capacity&&!tieneAcceso){
    const {seatCounts}=await import("@/lib/course-capacity");
    const {default:Stripe}=await import("stripe");
    const counts=await seatCounts(new Stripe(process.env.STRIPE_SECRET_KEY!),slug);
    full=counts.total>=(access.priority?access.priorityCapacity!:access.capacity);
  }
  const currentOffer = esScouting && !previsualizacion && enVentaReal && !tieneAcceso ? await scoutingOffer(access.priority,"invitation" in access?access.invitation:undefined) : null;
  const giftOffer=esScouting&&paramsWeb.utm_content===GIFT_CONTENT&&!previsualizacion&&enVentaReal&&!access.priority&&newGiftSalesEnabled()?(currentOffer??await scoutingOffer(false)):null;
  const showGift=giftOffer?.estado==="disponible"&&giftOffer.precio===12000;
  const ofertaScouting=access.priority&&currentOffer?.estado==="disponible"&&currentOffer.precio!==9999?{estado:"agotado" as const}:currentOffer;
  const remaining=ofertaScouting?.estado==="disponible"?ofertaScouting.remaining:undefined;
  const promotion=remaining?(remaining===1?"Queda 1 plaza":"Quedan "+remaining+" plazas")+" de las 10 primeras a 99,99 €. Hasta el 31 de diciembre a las 23:59 (hora de Madrid) o hasta agotarlas. Después, 120 €.":null;
  const webPrecio = ofertaScouting?.estado === "disponible" ? ofertaScouting.precio : (curso.web_precio ?? curso.precio);
  const webPrecioOrig = curso.web_precio_original ?? null;
  const skoolPrecio = curso.skool_precio ?? null;
  const skoolPrecioOrig = curso.skool_precio_original ?? null;
  const skoolUrl = curso.skool_url ?? null;
  const skoolMoneda = curso.skool_moneda ?? "€";
  const formatSkoolPrecio = (centavos: number) =>
    skoolMoneda === "€" ? `${formatPrecio(centavos)}€` : `${skoolMoneda}${formatPrecio(centavos)}`;
  const tieneSkool = !esScouting && !!(skoolPrecio && skoolUrl);
  const esGratuito = !esScouting && webPrecio === 0;
  const landing = resolveLanding(curso);
  const L = landing.labels;
  let klarna = ofertaScouting?.estado === "disponible" && ofertaScouting.klarna;
  if (!esScouting && !previsualizacion && !tieneAcceso && !full && enVentaReal &&
      !skoolUrl && curso.stripe_price_id && webPrecio > 0) {
    try {
      const {default: Stripe} = await import("stripe");
      const {limitedMethods, dynamicKlarna} = await import("@/lib/course-payment-methods");
      const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);
      const price = await stripe.prices.retrieve(curso.stripe_price_id, {}, {timeout:4000,maxNetworkRetries:0});
      klarna = price.active && price.unit_amount === webPrecio && price.currency === "eur" && price.type === "one_time" &&
        ("capacity" in access && access.capacity ? limitedMethods(price).includes("klarna") : await dynamicKlarna(stripe));
    } catch {
      klarna = false;
    }
  }
  const pagoDetalle = klarna ? "Puedes pagar con tarjeta o cómodamente a plazos con Klarna."
    : esScouting ? "Pago con tarjeta · Sin suscripción" : L.pagoDetalle;
  const mostrarPrecio = !esGratuito && (previsualizacion || (enVentaReal && (esScouting ? ofertaScouting?.estado === "disponible" : Boolean(curso.stripe_price_id))));
  const hayInscripcion = tieneAcceso || esGratuito || mostrarPrecio || (enVentaReal && (tieneSkool || esScouting));
  const [tituloPrincipal, ...partesSubtitulo] = curso.titulo.split(": ");
  const subtitulo = partesSubtitulo.join(": ");
  const datos = (landing.datos ?? [`${modulos.length} módulos`, `${totalLecciones} lecciones`, ...(curso.duracion_texto ? [curso.duracion_texto] : [])]).filter(x => x.trim());
  const temas: { texto: string; icono: string }[] = curso.lo_que_trabajamos ?? [];
  const tarjetas = (landing.tarjetas ?? temas.map((t: { texto: string; icono: string }) => ({ titulo: t.texto, descripcion: "", etiqueta: "", icono: t.icono }))).filter(t => t.titulo.trim() || t.descripcion.trim());
  const incluye = (landing.incluye ?? [`${modulos.length} módulos · ${totalLecciones} lecciones`, "Acceso permanente", "Vídeos en alta calidad", ...(slug === "laboratorio-2526" ? ["Clase individual de 45 min con Jorge, por videollamada (sin coste)", "Certificado de formación completada: 24 h 09 min"] : [])]).filter(x => x.trim());
  const finalHours = esScouting ? (await adminDb.from("scouting_horario").select("horas").eq("curso_id",6).maybeSingle()).data?.horas : null;
  const etiqueta = esScouting
    ? new Intl.ListFormat("es-ES").format(calendario.map(({ fecha }, i) =>
        new Date(fecha).toLocaleDateString("es-ES", {
          timeZone: "UTC", day: "numeric",
          ...(i === calendario.length - 1 || fecha.slice(0, 7) !== calendario[i + 1].fecha.slice(0, 7)
            ? { month: "long" as const, year: "numeric" as const } : {}),
        })
      ))
    : L.kicker;
  const consultando = esScouting && new Date().getTime() < cierre;
  const preguntas = landing.preguntas.filter(p => p.q.trim() && p.a.trim()).map(p =>
    esScouting && p.q === "¿Cuándo son las sesiones en directo?" ? {...p, a: finalHours
      ? resumen(finalHours).join(" · ") + " (hora de Madrid, enero de 2027)."
      : "Domingo 17, miércoles 20 y domingo 24 de enero de 2027. Jorge decidirá los horarios definitivos teniendo en cuenta las preferencias de los inscritos. Las tres sesiones serán online en directo. Las grabaciones se publicarán después."} : p);
  const promociones = landing.promociones.filter(p => p.nombre.trim() && p.oferta.trim());
  const paraQuien: { texto: string }[] = curso.para_quien ?? [];
  const videosPreview: { id: string; titulo: string }[] = curso.videos_preview ?? [];


  return (
    <>
      <SiteNav />

      {/* HERO */}
      <div style={{ paddingTop: 64, background: "var(--oscuro)", borderBottom: "1px solid var(--borde)" }}>
        <div data-opening={access.allowed?"general":"restricted"} data-course={slug} className="container" style={{ maxWidth: 1140, paddingTop: 30, paddingBottom: 36 }}>
          {!access.allowed&&!tieneAcceso&&<p role="status">Inscripción restringida. Abre tu invitación por correo o <a style={{color:"var(--oro-claro)"}} href={`/skool/${slug}`}>verifica tu membresía de pago en Skool</a>.</p>}
          <a href="/cursos" style={{ color: "var(--texto-suave)", fontSize: 13, textDecoration: "none", display: "inline-block", marginBottom: 24 }}>
            ← Todos los cursos
          </a>
          {previsualizacion && (
            <div role="status" style={{ background: "rgba(201,168,76,0.12)", border: "1px solid var(--oro)", borderRadius: 8, padding: "12px 16px", marginBottom: 24, display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
              <span style={{ fontSize: 13, color: "var(--oro)" }}>
                <strong>Vista previa privada</strong> · {curso.activo ? "Curso activo" : "Borrador"} · Simulación comercial sin pagos
              </span>
              <a href={`/admin/cursos/${curso.id}`} style={{ color: "var(--oro)", fontSize: 13 }}>Volver al editor</a>
            </div>
          )}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 400px), 1fr))", gap: 32, alignItems: "center" }}>
              <div>
                {(etiqueta || L.edicion) && (
                  <div className="course-heading-meta">
                    {etiqueta && <p className="section-label" style={{ margin: 0 }}>{etiqueta}</p>}
                    <CourseEditionLabel edition={L.edicion} />
                  </div>
                )}
                <h1 style={{ fontSize: "clamp(34px, 4vw, 55px)", lineHeight: 1.05, fontWeight: 800, letterSpacing: "-0.035em", color: "var(--blanco)", marginBottom: 18 }}>{tituloPrincipal}{subtitulo && <span style={{ display: "block", color: "var(--oro)", fontSize: "0.66em", marginTop: 8 }}>{subtitulo.charAt(0).toUpperCase()+subtitulo.slice(1)}</span>}</h1>
                {(landing.resumen || curso.descripcion || curso.descripcion_larga) && <p style={{ fontSize: 17, color: "var(--texto)", lineHeight: 1.6, maxWidth: 480, marginBottom: 20 }}>{landing.resumen || curso.descripcion || curso.descripcion_larga}</p>}
                {datos.length > 0 && <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12, marginBottom: 22 }}>
                  {datos.map((item, i) => <span key={i} style={{ border: "1px solid rgba(201,168,76,.35)", borderRadius: 5, padding: "5px 10px", fontSize: 12, color: "var(--oro-claro)" }}>{item}</span>)}
                </div>}
                {mostrarPrecio && !tieneAcceso && (
                  <div style={{ marginBottom: 15 }}>
                    {tieneSkool && !esScouting && <p style={{ fontSize:12,color:"var(--texto-suave)" }}>{pagoDetalle}</p>}
                    {promotion?<p style={{fontSize:15,color:"var(--oro)",lineHeight:1.55}}>{promotion}</p>:(previsualizacion || (esScouting && ofertaScouting?.estado === "disponible" && ofertaScouting.precio === 9999)) && L.ofertaEtiqueta && <p style={{ fontSize: 12, color: "var(--oro)", fontWeight: 700 }}>{L.ofertaEtiqueta}</p>}
                    <div style={{ display: "flex", alignItems: "baseline", gap: 14, flexWrap: "wrap" }}>
                      <span style={{ fontSize: 34, fontWeight: 800, color: "var(--blanco)" }}>{formatPrecio(webPrecio)}€</span>
                      {webPrecioOrig != null && webPrecioOrig > webPrecio && <span style={{ fontSize: 14, color: "var(--texto-suave)" }}>{formatPrecio(webPrecioOrig)}€ {L.precioReferencia}</span>}
                    </div>
                    {(esScouting || klarna) && <p style={{fontSize:14,color:"var(--texto-suave)",marginTop:4}}>{pagoDetalle}</p>}
                  </div>
                )}
                <a href={hayInscripcion ? "#inscripcion" : "#programa"} className="btn-primary" style={{ padding: "12px 22px", fontSize: 13 }}>{tieneAcceso ? L.btnContinuar : hayInscripcion ? L.btnInscripcion : L.btnPrograma} →</a>
              </div>
              {curso.portada_url ? (
                <div style={{ position: "relative", aspectRatio: "16 / 9", borderRadius: 12, overflow: "hidden", border: "1px solid rgba(201,168,76,.27)", boxShadow: "0 14px 40px rgba(0,0,0,.32)" }}>
                  <Image src={curso.portada_url} alt={curso.titulo} fill priority sizes="(max-width: 860px) 100vw, 540px" style={{ objectFit: "contain", background: "#080808" }} />
                </div>
              ) : landing.mostrarInstructor && L.instructorFoto ? (
                <div style={{ position: "relative", aspectRatio: "16 / 9", borderRadius: 12, overflow: "hidden" }}>
                  <img src={L.instructorFoto} alt={L.instructorAlt} style={{ width:"100%", height:"100%", objectFit:"cover" }} />
                </div>
              ) : null}
            </div>
          {L.avisoTitulo && <div style={{marginTop:24,padding:"16px 18px",border:"1px solid rgba(201,168,76,.4)",borderRadius:8,background:"rgba(201,168,76,.06)",maxWidth:720}}><strong style={{color:"var(--oro-claro)"}}>{L.avisoTitulo}</strong>{L.avisoTexto&&<p style={{fontSize:14,color:"var(--texto-suave)",marginTop:4}}>{L.avisoTexto}</p>}</div>}
        </div>
      </div>

      {tarjetas.length > 0 && (
        <div style={{ background: "var(--negro)", borderBottom: "1px solid var(--borde)" }}>
          <div className="container" id="programa" style={{ maxWidth: 1140, paddingTop: 34, paddingBottom: 36, scrollMarginTop: 90 }}>
            <h2 style={{ fontSize: "clamp(24px, 3vw, 34px)", marginBottom: 22 }}>{L.programa}</h2>
            {esScouting && consultando && !finalHours && franjas.map(f=><p key={f.id} style={{marginBottom:8}}>{f.etiqueta}</p>)}
            {esScouting && <p style={{marginBottom:20,lineHeight:1.55}}>
              {finalHours ? "Horarios confirmados · Hora de Madrid." : consultando
                ? "Hora de Madrid. Hasta el 9 de enero incluido podrás elegir en el aula una franja para los tres directos o marcar «Sin preferencia». Jorge confirmará los horarios."
                : "Horarios pendientes de confirmación · Hora de Madrid."}
              {" "}Las tres sesiones serán online en directo. Las grabaciones se publicarán después.
            </p>}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 245px), 1fr))", gap: 14 }}>
              {tarjetas.map((sesion, i) => (
                <article key={i} style={{ background: "var(--card)", border: "1px solid var(--borde)", borderTop: "3px solid var(--oro)", borderRadius: 8, padding: "20px 22px" }}>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 14 }}>
                    <span style={{ color: "var(--oro)", fontSize: 12, fontWeight: 700 }}>{sesion.etiqueta}</span>
                    {["buscar","video","pista"].includes(sesion.icono) ? <svg aria-hidden="true" width="32" height="32" viewBox="0 0 32 32" fill="none" stroke="var(--oro)" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                      {sesion.icono === "buscar" ? <><circle cx="13" cy="13" r="8"/><path d="m19 19 8 8M9 13h8M13 9v8"/></> : sesion.icono === "video" ? <><rect x="3" y="6" width="26" height="20" rx="3"/><path d="m13 11 8 5-8 5zM3 9h26"/></> : <><rect x="3" y="3" width="26" height="26" rx="2"/><path d="M16 3v26M3 11h7v10H3M29 11h-7v10h7"/><circle cx="16" cy="16" r="4"/></>}
                    </svg> : <span aria-hidden="true" style={{ fontSize:24 }}>{sesion.icono}</span>}
                  </div>
                  <h3 style={{ fontSize: sesion.descripcion ? 23 : 18, color: "var(--blanco)", fontWeight: 750, lineHeight: 1.2, marginBottom: 8 }}>{sesion.titulo}</h3>
                    {esScouting && finalHours && finalHours[i] && <p style={{fontSize:14,marginBottom:10,lineHeight:1.55}}>{tramo(finalHours[i])}</p>}
                  {sesion.descripcion && <p style={{ fontSize: 14, color: "var(--texto-suave)", lineHeight: 1.5 }}>{sesion.descripcion}</p>}
                </article>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* CONTENIDO */}
      <section id={tarjetas.length === 0 ? "programa" : undefined} style={{ paddingTop: 36, paddingBottom: 56, scrollMarginTop: 90 }}>
        <div className="container" style={{ maxWidth: 1140 }}>
          <div className="curso-grid" style={{ display: "grid", gridTemplateColumns: "1fr 380px", gap: 64, alignItems: "start" }}>

            {/* IZQUIERDA */}
            <div>
              {landing.mostrarInstructor && (
                <div style={{ marginBottom: 34 }}>
                  <p className="section-label" style={{ marginBottom: 8 }}>{L.instructorEtiqueta}</p>
                  <h2 style={{ fontSize: "clamp(24px, 3vw, 34px)", marginBottom: 16 }}>{L.instructorTitulo}</h2>
                  {curso.portada_url && L.instructorFoto && <div style={{ position: "relative", aspectRatio: "16 / 9", borderRadius: 10, overflow: "hidden", marginBottom: 16, background: "var(--card)" }}>
                    <img src={L.instructorFoto} alt={L.instructorAlt} loading="lazy" style={{width:"100%",height:"100%",objectFit:"cover"}} />
                  </div>}
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 24 }}>
                    {landing.logros.filter(x=>x.trim()).map(item => (
                      <span key={item} style={{ color: "var(--oro-claro)", fontSize: 14, fontWeight: 700 }}>✦ {item}</span>
                    ))}
                  </div>
                  <p style={{ color: "var(--texto-suave)", fontSize: 14, lineHeight: 1.6, marginTop: 10 }}>{L.instructorBio}</p>
                </div>
              )}
              {paraQuien.length > 0 && (
                <details style={{ borderBottom:"1px solid var(--borde)", marginBottom:24, paddingBottom:16 }}>
                  <summary style={{cursor:"pointer",color:"var(--oro)",fontSize:14,fontWeight:700}}>{L.paraQuien}</summary>
                  <ul style={{listStyle:"none",display:"grid",gap:10,marginTop:12}}>{paraQuien.map((item,i)=><li key={i} style={{fontSize:14,color:"var(--texto-suave)"}}>→ {item.texto}</li>)}</ul>
                </details>
              )}
              {curso.descripcion_larga && curso.descripcion_larga !== (landing.resumen || curso.descripcion) && (
                <details style={{ borderBottom:"1px solid var(--borde)", marginBottom:24, paddingBottom:16 }}>
                  <summary style={{cursor:"pointer",color:"var(--oro)",fontSize:14,fontWeight:700}}>{L.masInfo}</summary>
                  <p style={{fontSize:14,color:"var(--texto-suave)",marginTop:12,whiteSpace:"pre-line"}}>{curso.descripcion_larga}</p>
                </details>
              )}
              {/* Vídeos de ejemplo */}
              {videosPreview.length > 0 && (
                <div style={{ marginBottom: 48 }}>
                  <p className="section-label">{L.muestraTitulo}</p>
                  <p style={{ fontSize: 15, color: "var(--texto-suave)", marginBottom: 24, lineHeight: 1.6 }}>
                    {L.muestraTexto}
                  </p>
                  <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
                    {videosPreview.map(({ id, titulo }) => (
                      <div key={id}>
                        <div style={{ position: "relative", paddingBottom: "56.25%", borderRadius: 10, overflow: "hidden", background: "#000" }}>
                          <iframe
                            src={`https://player.vimeo.com/video/${id}?color=c9a84c&byline=0&portrait=0&title=0&dnt=1`}
                            style={{ position: "absolute", top: 0, left: 0, width: "100%", height: "100%" }}
                            allow="autoplay; fullscreen; picture-in-picture"
                            allowFullScreen
                          />
                        </div>
                        <p style={{ fontSize: 13, color: "var(--texto-suave)", marginTop: 10 }}>
                          <span style={{ color: "var(--oro)", marginRight: 6 }}>↳</span>{titulo}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Temario */}
              <div>
                <p className="section-label">{L.temario}</p>
                {slug === "laboratorio-2526" && (
                  <p style={{ fontSize: 14, color: "var(--texto-suave)", marginBottom: 20, lineHeight: 1.6 }}>
                    {L.temarioIntro} <a href={`/cursos/${slug}/temario`} style={{ color: "var(--oro)" }}>{L.temarioLink}</a>
                  </p>
                )}
                <CurriculumAccordion modulos={modulos} slug={slug} previsualizacion={previsualizacion} />
              </div>
            </div>

            {/* DERECHA — Card */}
            <div id="inscripcion" className="curso-sidebar" style={{ position: "sticky", top: 100, scrollMarginTop: 100 }}>
              <div style={{ background: "var(--card)", border: "1px solid var(--borde)", borderRadius: 12, padding: 28, boxShadow: "0 4px 24px rgba(0,0,0,0.3)" }}>
                {L.inscripcion && <h2 style={{ fontSize: 25, marginBottom: 18 }}>{L.inscripcion}</h2>}
                {promotion && <p style={{color:"var(--oro)",marginBottom:12}}>{promotion}</p>}
                {previsualizacion && L.ofertaDetalle && <p style={{ color: "var(--oro)", fontSize: 13, marginBottom: 12 }}>{L.ofertaDetalle}</p>}
                {/* Cuenta atrás — solo cuando la venta está activa y hay fecha de cierre */}
                {enVentaReal && curso.fecha_cierre && !cierrePasado && (
                  <CuentaAtras fechaCierre={curso.fecha_cierre} />
                )}

                {showGift && <div style={{marginBottom:20,padding:16,border:"1px solid var(--oro)",borderRadius:10}}>
                  <p style={{fontWeight:800,color:"var(--oro)",marginBottom:8}}>Regala formación · 120 €</p>
                  <p style={{fontSize:13,lineHeight:1.55,marginBottom:12,color:"var(--texto-suave)"}}>Compra para otro entrenador, personaliza su tarjeta y comparte una experiencia 3D. Una plaza para el destinatario.</p>
                  <form method="post" action={`/api/checkout/scouting-gift?price=12000${sourceRef?"&ref="+sourceRef:""}&utm_content=${GIFT_CONTENT}`}>
                    <button className="btn-primary" type="submit" style={{width:"100%"}}>Comprar para regalar →</button>
                  </form>
                </div>}

                {/* CTA */}
                {tieneAcceso ? (
                  <a href={`/ver/${curso.slug}`} className="btn-primary" style={{ display: "block", textAlign: "center", marginBottom: 20 }}>
                    {L.btnContinuar} →
                  </a>
                ) : esGratuito ? (
                  previsualizacion ? (
                    <button disabled className="btn-primary" style={{ width: "100%", marginBottom: 20, cursor: "not-allowed" }}>{L.btnGratis} →</button>
                  ) : (
                    <a href="/login" className="btn-primary" style={{ display: "block", textAlign: "center", marginBottom: 20 }}>
                      {L.btnGratis} →
                    </a>
                  )
                ) : full ? <p role="status">No quedan plazas disponibles en esta fase.</p> : esScouting && !previsualizacion && enVentaReal && ofertaScouting?.estado !== "disponible" ? (
                  <div style={{marginBottom:20,padding:16,border:"1px solid var(--borde)",borderRadius:8,textAlign:"center",color:"var(--texto-suave)"}} role="status">{ofertaScouting?.estado === "agotado" ? "Plazas agotadas" : "Inscripciones temporalmente no disponibles. Vuelve a consultar más tarde."}</div>
                ) : !enVenta ? (
                  /* Curso no en venta → Próximamente */
                  <div style={{ marginBottom: 20, textAlign: "center", padding: "24px 16px", background: "rgba(201,168,76,0.04)", border: "1px solid rgba(201,168,76,0.15)", borderRadius: 10 }}>
                    <p style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.18em", textTransform: "uppercase", color: "var(--oro)", marginBottom: 8 }}>
                      {L.proximamente}
                    </p>
                    {curso.fecha_apertura_texto ? (
                      <>
                        <p style={{ fontSize: 22, fontWeight: 800, color: "var(--blanco)", marginBottom: 4 }}>
                          {curso.fecha_apertura_texto}
                        </p>
                        <p style={{ fontSize: 13, color: "var(--texto-suave)", lineHeight: 1.5 }}>
                          {L.aperturaDetalle}
                        </p>
                      </>
                    ) : (
                      <p style={{ fontSize: 14, color: "var(--texto-suave)", lineHeight: 1.6 }}>
                        {L.cerradoDetalle}
                      </p>
                    )}
                  </div>
                ) : (
                  <div style={{ marginBottom: 20 }}>
                    {/* Opción Skool — solo si está configurada */}
                    {tieneSkool && (
                      <>
                        <div style={{
                          background: "linear-gradient(135deg, rgba(201,168,76,0.1) 0%, rgba(201,168,76,0.03) 100%)",
                          border: "2px solid rgba(201,168,76,0.5)",
                          borderRadius: 10, padding: "20px",
                          marginBottom: 10, position: "relative",
                        }}>
                          <div style={{ position: "absolute", top: -11, left: 16, background: "var(--oro)", color: "var(--negro)", fontSize: 10, fontWeight: 800, padding: "2px 10px", borderRadius: 4, letterSpacing: "0.1em", textTransform: "uppercase" }}>
                            {L.skoolEtiqueta}
                          </div>
                          <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginBottom: 4 }}>
                            <span style={{ fontSize: 38, fontWeight: 900, color: "var(--oro)", lineHeight: 1 }}>
                              {formatSkoolPrecio(skoolPrecio!)}
                            </span>
                            {skoolPrecioOrig != null && skoolPrecioOrig > (skoolPrecio ?? 0) && (
                              <span style={{ fontSize: 13, color: "var(--texto-suave)", textDecoration: "line-through" }}>
                                {formatSkoolPrecio(skoolPrecioOrig)}
                              </span>
                            )}
                          </div>
                          <p style={{ fontSize: 12, color: "var(--texto-suave)", marginBottom: 14, lineHeight: 1.5 }}>
                            {L.skoolDetalle}
                          </p>
                          {previsualizacion ? (
                            <button disabled className="btn-primary" style={{ width: "100%", textAlign: "center", fontSize: 14, cursor: "not-allowed" }}>{L.btnSkool} →</button>
                          ) : (
                            <a href={skoolUrl!} target="_blank" rel="noopener noreferrer"
                              className="btn-primary" style={{ display: "block", textAlign: "center", fontSize: 14 }}>
                              {L.btnSkool} →
                            </a>
                          )}
                        </div>

                        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
                          <div style={{ flex: 1, height: 1, background: "var(--borde)" }} />
                          <span style={{ fontSize: 11, color: "var(--texto-suave)" }}>o</span>
                          <div style={{ flex: 1, height: 1, background: "var(--borde)" }} />
                        </div>
                      </>
                    )}

                    {slug===LAB_PLAN.slug&&!previsualizacion&&installmentsSalesEnabled()&&webPrecio===LAB_PLAN.total&&
                      <a href="/cursos/laboratorio-2526/pago-en-dos" className="btn-secondary" style={{display:"block",textAlign:"center",marginBottom:10}}>{sandboxEnabled()?"PRUEBA · ":""}Pagar en dos plazos →</a>}
                    {/* Compra directa */}
                    {(previsualizacion || (esScouting ? ofertaScouting?.estado === "disponible" : Boolean(curso.stripe_price_id))) && (
                      <div style={{ background: "var(--card)", border: "1px solid var(--borde)", borderRadius: 10, padding: "16px 20px", marginBottom: 10 }}>
                        <div style={{ marginBottom: 12 }}>
                          <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
                            <span style={{ fontSize: 26, fontWeight: 900, color: "var(--blanco)", lineHeight: 1 }}>
                              {formatPrecio(webPrecio)}€
                            </span>
                            {webPrecioOrig != null && webPrecioOrig > webPrecio && (
                              <span style={{ fontSize: 13, color: "var(--texto-suave)", textDecoration: "line-through" }}>
                                {formatPrecio(webPrecioOrig)}€
                              </span>
                            )}
                          </div>
                          <p style={{ fontSize: esScouting || klarna ? 14 : 11, color: "var(--texto-suave)", marginTop: 3 }}>{pagoDetalle}</p>
                        </div>
                        {previsualizacion ? (
                          <button disabled style={{ display: "block", textAlign: "center", fontSize: 13, fontWeight: 800, padding: "12px", border: "1px solid var(--borde)", borderRadius: 6, color: "var(--negro)", background: "var(--oro)", cursor: "not-allowed", width: "100%" }}>
                            {L.btnComprar}{!esScouting && ` — ${formatPrecio(webPrecio)}€`} →
                          </button>
                        ) : esScouting ? (
                          <CoursePurchaseLink href={`/api/checkout/scouting?price=${webPrecio}${sourceRef ? "&ref="+sourceRef : ""}`}>{L.btnComprar} →</CoursePurchaseLink>
                        ) : (
                          <StripeCheckoutButton
                            priceId={curso.stripe_price_id}
                            metadata={{ slug: curso.slug }}
                            style={{ display: "block", textAlign: "center", fontSize: 13, fontWeight: 800, padding: "12px", border: "1px solid var(--borde)", borderRadius: 6, color: "var(--negro)", background: "var(--oro)", cursor: "pointer", width: "100%" }}
                          >
                            {L.btnComprar} — {formatPrecio(webPrecio)}€ →
                          </StripeCheckoutButton>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* Incluye */}
                <ul style={{ listStyle: "none", display: "flex", flexDirection: "column", gap: 10, borderTop: "1px solid var(--borde)", paddingTop: 20 }}>
                  {incluye.map((item) => (
                    <li key={item} style={{ fontSize: 13, color: "var(--texto-suave)", display: "flex", gap: 8, alignItems: "flex-start" }}>
                      <span style={{ color: "var(--oro)", flexShrink: 0 }}>✓</span> {item}
                    </li>
                  ))}
                </ul>
              </div>
            </div>

          </div>
        </div>
      </section>

      {promociones.length > 0 && (
        <section style={{padding:"28px 0 34px"}}>
          <div className="container" style={{maxWidth:1140}}>
            <h2 style={{fontSize:22,marginBottom:8}}>{L.promosTitulo}</h2>
            <p style={{fontSize:14,color:"var(--texto-suave)",marginBottom:16}}>{L.promosTexto}</p>
            <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%, 260px),1fr))",gap:12}}>
              {promociones.map((promo,i)=><article key={i} style={{padding:"15px 18px",border:"1px solid var(--borde)",borderRadius:8,background:"var(--card)"}}>
                <h3 style={{fontSize:15,fontWeight:700,color:"var(--blanco)"}}>{promo.nombre}</h3>
                <p style={{color:"var(--oro-claro)",fontWeight:700,fontSize:15,marginTop:5}}>{promo.oferta}</p>
                {promo.detalle&&<p style={{fontSize:13,color:"var(--texto-suave)",lineHeight:1.55,marginTop:5}}>{promo.detalle}</p>}
              </article>)}
            </div>
          </div>
        </section>
      )}

      {/* Q&A */}
      <section style={{ paddingTop: 42, paddingBottom: 64, borderTop: "1px solid var(--borde)" }}>
        <div className="container" style={{ maxWidth: 720 }}>
          <p className="section-label" style={{ marginBottom: 8 }}>{L.faqTitulo}</p>
          {L.faqSubtitulo && <h2 style={{ fontSize: "clamp(24px, 3.5vw, 36px)", marginBottom: 28 }}>{L.faqSubtitulo}</h2>}
          {preguntas.map(({q,a}) => (
            <details key={q} style={{ borderBottom: "1px solid var(--borde)", padding: "17px 0" }}>
              <summary style={{ cursor: "pointer", color: "var(--blanco)", fontWeight: 600, fontSize: 15 }}>{q}</summary>
              <p style={{ fontSize: 14, color: "var(--texto-suave)", lineHeight: 1.65, paddingTop: 12 }}>{a}</p>
            </details>
          ))}

          <div style={{ marginTop: 56, padding: "28px 32px", background: "rgba(201,168,76,0.06)", border: "1px solid rgba(201,168,76,0.2)", borderRadius: 12, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 24, flexWrap: "wrap" }}>
            <div>
              <p style={{ fontWeight: 700, marginBottom: 4 }}>{L.contactoTitulo}</p>
              <p style={{ fontSize: 13, color: "var(--texto-suave)" }}>{L.contactoTexto}</p>
            </div>
            <a href="mailto:info@basketouch.com" className="btn-secondary" style={{ fontSize: 14, whiteSpace: "nowrap", textDecoration: "none" }}>
              {L.contactoBoton} →
            </a>
          </div>
        </div>
      </section>

      <Footer />
    </>
  );
}
