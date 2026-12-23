import ClaseIndividualAviso from "@/components/ClaseIndividualAviso";
import Image from "next/image";
import { createAdminClient } from "@/lib/supabase-admin";
import { requireAdmin } from "@/lib/admin-guard";
import type { Metadata } from "next";
import { createClient } from "@/lib/supabase-server";
import Footer from "@/components/Footer";
import { notFound } from "next/navigation";
import CurriculumAccordion from "./CurriculumAccordion";
import FaqAccordion from "./FaqAccordion";
import SiteNav from "@/components/SiteNav";
import CuentaAtras from "./CuentaAtras";
import StripeCheckoutButton from "@/components/StripeCheckoutButton";
import { formatPrecio } from "@/lib/format-price";

export const dynamic = "force-dynamic";

type CursoPageProps = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
};

export async function generateMetadata({ searchParams }: CursoPageProps): Promise<Metadata> {
  return (await searchParams).preview === "1"
    ? { robots: { index: false, follow: false, noarchive: true } }
    : {};
}

export default async function CursoPage({ params, searchParams }: CursoPageProps) {
  const { slug } = await params;
  const previsualizacion = (await searchParams).preview === "1";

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
  const enVentaReal = (curso.en_venta || enVentaAuto) && !cierrePasado;
  // Simulate the commercial layout without actually opening sales.
  const enVenta = previsualizacion || enVentaReal;

  // Precios: usar campos específicos si existen, si no caer a precio base
  const webPrecio = curso.web_precio ?? curso.precio;
  const webPrecioOrig = curso.web_precio_original ?? null;
  const skoolPrecio = curso.skool_precio ?? null;
  const skoolPrecioOrig = curso.skool_precio_original ?? null;
  const skoolUrl = curso.skool_url ?? null;
  const skoolMoneda = curso.skool_moneda ?? "€";
  const formatSkoolPrecio = (centavos: number) =>
    skoolMoneda === "€" ? `${formatPrecio(centavos)}€` : `${skoolMoneda}${formatPrecio(centavos)}`;
  const tieneSkool = !!(skoolPrecio && skoolUrl);
  const esGratuito = webPrecio === 0;
  const esScouting = slug === "scouting-del-analisis-al-plan-de-partido";
  const mostrarPrecio = previsualizacion || (enVentaReal && Boolean(curso.stripe_price_id));
  const sesionesScouting = [
    { titulo: "Qué analizar", descripcion: "Identifica lo que realmente importa del rival: ataque, defensa y jugadores.", etiqueta: "Metodología" },
    { titulo: "Cómo analizar", descripcion: "Organiza el vídeo, etiqueta acciones y detecta patrones con partidos reales.", etiqueta: "Vídeo y análisis" },
    { titulo: "Cómo aplicarlo", descripcion: "Convierte tus conclusiones en decisiones, comunicación y un plan de partido.", etiqueta: "Plan de partido" },
  ];
  const preguntasScouting = [
    { q: "¿Necesito CutSports?", a: "No. Lo utilizaremos para las demostraciones, pero la metodología es aplicable con cualquier herramienta de análisis de vídeo." },
    { q: "¿Y si no puedo asistir en directo?", a: "Tendrás acceso permanente a las grabaciones desde tu cuenta en esta web." },
    { q: "¿Qué material recibiré?", a: "Además de las tres sesiones, documentación de trabajo para aplicar la metodología a otros rivales." },
    { q: "¿A quién va dirigido?", a: "A entrenadores principales, ayudantes y analistas de cualquier categoría que quieran mejorar su preparación de partidos." },
  ];

  const paraQuien: { texto: string }[] = curso.para_quien ?? [];
  const trabajamos: { icono: string; texto: string }[] = curso.lo_que_trabajamos ?? [];
  const videosPreview: { id: string; titulo: string }[] = curso.videos_preview ?? [];


  return (
    <>
      <SiteNav />

      {/* HERO */}
      <div style={{ paddingTop: 64, background: "var(--oscuro)", borderBottom: "1px solid var(--borde)" }}>
        <div className="container" style={{ maxWidth: 1140, paddingTop: esScouting ? 30 : 60, paddingBottom: esScouting ? 36 : 60 }}>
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
          {esScouting ? (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 400px), 1fr))", gap: 32, alignItems: "center" }}>
              <div>
                <p className="section-label" style={{ marginBottom: 12 }}>Formación práctica · Nivel 1</p>
                <h1 style={{ fontSize: "clamp(34px, 4vw, 55px)", lineHeight: 1.05, fontWeight: 800, letterSpacing: "-0.035em", color: "var(--blanco)", marginBottom: 18 }}>Scouting de baloncesto<span style={{ display: "block", color: "var(--oro)", fontSize: "0.66em", marginTop: 8 }}>Del análisis al plan de partido</span></h1>
                <p style={{ fontSize: 17, color: "var(--texto)", lineHeight: 1.6, maxWidth: 480, marginBottom: 20 }}>Prepárate para competir mejor. Aprende a transformar el análisis del rival en decisiones útiles para tu equipo.</p>
                <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12, marginBottom: 22 }}>
                  {["3 sesiones online en directo", "6 horas", "30 plazas máximo"].map(item => (
                    <span key={item} style={{ border: "1px solid rgba(201,168,76,.35)", borderRadius: 5, padding: "5px 10px", fontSize: 12, color: "var(--oro-claro)" }}>{item}</span>
                  ))}
                </div>
                {mostrarPrecio && !tieneAcceso && (
                  <div style={{ marginBottom: 15 }}>
                    {previsualizacion && <p style={{ fontSize: 12, color: "var(--oro)", fontWeight: 700 }}>PREVENTA · PRIMERAS 10 PLAZAS</p>}
                    <div style={{ display: "flex", alignItems: "baseline", gap: 14, flexWrap: "wrap" }}>
                      <span style={{ fontSize: 34, fontWeight: 800, color: "var(--blanco)" }}>{formatPrecio(webPrecio)}€</span>
                      {webPrecioOrig && webPrecioOrig > webPrecio && <span style={{ fontSize: 14, color: "var(--texto-suave)" }}>{formatPrecio(webPrecioOrig)}€ precio ordinario</span>}
                    </div>
                  </div>
                )}
                <a href={mostrarPrecio || tieneAcceso ? "#inscripcion" : "#programa"} className="btn-primary" style={{ padding: "12px 22px", fontSize: 13 }}>{tieneAcceso ? "Continuar curso" : mostrarPrecio ? "Ver inscripción" : "Ver programa"} →</a>
              </div>
              {curso.portada_url ? (
                <div style={{ position: "relative", aspectRatio: "16 / 9", borderRadius: 12, overflow: "hidden", border: "1px solid rgba(201,168,76,.27)", boxShadow: "0 14px 40px rgba(0,0,0,.32)" }}>
                  <Image src={curso.portada_url} alt={curso.titulo} fill priority sizes="(max-width: 860px) 100vw, 540px" style={{ objectFit: "contain", background: "#080808" }} />
                </div>
              ) : (
                <div style={{ position: "relative", aspectRatio: "16 / 9", borderRadius: 12, overflow: "hidden" }}>
                  <Image src="/fotos/Mundial Oro 19.jpg" alt="Jorge Lorenzo con el trofeo del Mundial 2019" fill sizes="(max-width: 860px) 100vw, 540px" style={{ objectFit: "cover" }} />
                </div>
              )}
            </div>
          ) : (<>
          <p className="section-label">Curso</p>
          <h2 style={{ fontSize: "clamp(28px, 5vw, 52px)", maxWidth: 700, marginBottom: 20 }}>{curso.titulo}</h2>
          {(curso.descripcion_larga || curso.descripcion) && (
            <p style={{ fontSize: 17, color: "var(--texto-suave)", maxWidth: 620, lineHeight: 1.7, marginBottom: 32 }}>
              {curso.descripcion_larga || curso.descripcion}
            </p>
          )}
          {/* Stats */}
          <div style={{ display: "flex", gap: 32, flexWrap: "wrap" }}>
            {[
              { valor: modulos.length, etiqueta: "módulos" },
              { valor: totalLecciones, etiqueta: "lecciones" },
              ...(curso.duracion_texto ? [{ valor: curso.duracion_texto, etiqueta: "de contenido" }] : []),
            ].map(({ valor, etiqueta }) => (
              <div key={etiqueta}>
                <span style={{ fontSize: 28, fontWeight: 800, color: "var(--oro)" }}>{valor}</span>
                <span style={{ fontSize: 14, color: "var(--texto-suave)", marginLeft: 6 }}>{etiqueta}</span>
              </div>
            ))}
          </div>
          {curso.slug === "laboratorio-2526" && <ClaseIndividualAviso style={{ marginTop: 28, maxWidth: 620 }} />}
          </>)}
        </div>
      </div>

      {esScouting && (
        <div style={{ background: "var(--negro)", borderBottom: "1px solid var(--borde)" }}>
          <div className="container" id="programa" style={{ maxWidth: 1140, paddingTop: 34, paddingBottom: 36, scrollMarginTop: 90 }}>
            <h2 style={{ fontSize: "clamp(24px, 3vw, 34px)", marginBottom: 22 }}>Tres sesiones. Un proceso completo.</h2>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 245px), 1fr))", gap: 14 }}>
              {sesionesScouting.map((sesion, i) => (
                <article key={sesion.titulo} style={{ background: "var(--card)", border: "1px solid var(--borde)", borderTop: "3px solid var(--oro)", borderRadius: 8, padding: "20px 22px" }}>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 14 }}>
                    <span style={{ color: "var(--oro)", fontSize: 12, fontWeight: 700 }}>SESIÓN {i+1} · 2 H</span>
                    <svg aria-hidden="true" width="32" height="32" viewBox="0 0 32 32" fill="none" stroke="var(--oro)" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                      {i === 0 ? <><circle cx="13" cy="13" r="8"/><path d="m19 19 8 8M9 13h8M13 9v8"/></> : i === 1 ? <><rect x="3" y="6" width="26" height="20" rx="3"/><path d="m13 11 8 5-8 5zM3 9h26"/></> : <><rect x="3" y="3" width="26" height="26" rx="2"/><path d="M16 3v26M3 11h7v10H3M29 11h-7v10h7"/><circle cx="16" cy="16" r="4"/></>}
                    </svg>
                  </div>
                  <h3 style={{ fontSize: 23, color: "var(--blanco)", fontWeight: 750, lineHeight: 1.2, marginBottom: 8 }}>{sesion.titulo}</h3>
                  <p style={{ fontSize: 14, color: "var(--texto-suave)", lineHeight: 1.5 }}>{sesion.descripcion}</p>
                </article>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* CONTENIDO */}
      <section style={{ paddingTop: esScouting ? 36 : 60, paddingBottom: esScouting ? 56 : 120 }}>
        <div className="container" style={{ maxWidth: 1140 }}>
          <div className="curso-grid" style={{ display: "grid", gridTemplateColumns: "1fr 380px", gap: 64, alignItems: "start" }}>

            {/* IZQUIERDA */}
            <div>
              {esScouting && (
                <div style={{ marginBottom: 34 }}>
                  <p className="section-label" style={{ marginBottom: 8 }}>Con Jorge Lorenzo</p>
                  <h2 style={{ fontSize: "clamp(24px, 3vw, 34px)", marginBottom: 16 }}>Experiencia de élite, aplicable a tu equipo.</h2>
                  <div style={{ position: "relative", aspectRatio: "16 / 9", borderRadius: 10, overflow: "hidden", marginBottom: 16, background: "var(--card)" }}>
                    <Image src="/fotos/Mundial Oro 19.jpg" alt="Jorge Lorenzo, campeón del mundo con la Selección Española en 2019" fill sizes="(max-width: 860px) 100vw, 650px" style={{ objectFit: "cover", objectPosition: "center" }} />
                  </div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 24 }}>
                    {["Campeón del Mundo · 2019", "Campeón de Europa · 2022"].map(item => (
                      <span key={item} style={{ color: "var(--oro-claro)", fontSize: 14, fontWeight: 700 }}>✦ {item}</span>
                    ))}
                  </div>
                  <p style={{ color: "var(--texto-suave)", fontSize: 14, lineHeight: 1.6, marginTop: 10 }}>Entrenador asistente de la Selección Española absoluta durante ambas conquistas.</p>
                </div>
              )}
              {/* Para quién es */}
              {!esScouting && paraQuien.length > 0 && (
                <div style={{ marginBottom: 48 }}>
                  <p className="section-label">¿Para quién es?</p>
                  <ul style={{ listStyle: "none", display: "flex", flexDirection: "column", gap: 12 }}>
                    {paraQuien.map((item, i) => (
                      <li key={i} style={{ display: "flex", gap: 12, alignItems: "flex-start", fontSize: 15, color: "var(--texto-suave)", lineHeight: 1.6 }}>
                        <span style={{ color: "var(--oro)", fontWeight: 700, flexShrink: 0 }}>→</span>
                        {item.texto}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Lo que trabajamos */}
              {!esScouting && trabajamos.length > 0 && (
                <div style={{ marginBottom: 48 }}>
                  <p className="section-label">Lo que trabajamos</p>
                  <div className="trabajamos-grid" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                    {trabajamos.map(({ icono, texto }) => (
                      <div key={texto} style={{ background: "var(--card)", border: "1px solid var(--borde)", borderRadius: 8, padding: "14px 16px", display: "flex", gap: 10, alignItems: "center" }}>
                        <span style={{ fontSize: 18 }}>{icono}</span>
                        <span style={{ fontSize: 13, color: "var(--texto-suave)" }}>{texto}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Vídeos de ejemplo */}
              {videosPreview.length > 0 && (
                <div style={{ marginBottom: 48 }}>
                  <p className="section-label">Muestra del contenido</p>
                  <p style={{ fontSize: 15, color: "var(--texto-suave)", marginBottom: 24, lineHeight: 1.6 }}>
                    Lecciones del programa para que veas el nivel y el formato antes de decidir.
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
                <p className="section-label">{esScouting ? "Detalle de las sesiones" : "Temario completo"}</p>
                {slug === "laboratorio-2526" && (
                  <p style={{ fontSize: 14, color: "var(--texto-suave)", marginBottom: 20, lineHeight: 1.6 }}>
                    ¿Quieres más detalle? <a href={`/cursos/${slug}/temario`} style={{ color: "var(--oro)" }}>Ver el temario detallado</a>, con el resumen y los objetivos de cada vídeo.
                  </p>
                )}
                <CurriculumAccordion modulos={modulos} slug={slug} previsualizacion={previsualizacion} />
              </div>
            </div>

            {/* DERECHA — Card */}
            <div id="inscripcion" className="curso-sidebar" style={{ position: "sticky", top: 100, scrollMarginTop: 100 }}>
              <div style={{ background: "var(--card)", border: "1px solid var(--borde)", borderRadius: 12, padding: 28, boxShadow: "0 4px 24px rgba(0,0,0,0.3)" }}>
                {!esScouting && curso.portada_url && (
                  <div style={{ position: "relative", width: "100%", aspectRatio: "16/9", borderRadius: 8, overflow: "hidden", marginBottom: 20 }}>
                    <Image src={curso.portada_url} alt={curso.titulo} fill priority style={{ objectFit: "cover" }} />
                  </div>
                )}

                {esScouting && <h2 style={{ fontSize: 25, marginBottom: 18 }}>Tu plaza en el curso</h2>}
                {esScouting && previsualizacion && <p style={{ color: "var(--oro)", fontSize: 13, marginBottom: 12 }}>Preventa: 10 plazas · Después, 20 plazas a 120€</p>}
                {/* Cuenta atrás — solo cuando la venta está activa y hay fecha de cierre */}
                {enVentaReal && curso.fecha_cierre && !cierrePasado && (
                  <CuentaAtras fechaCierre={curso.fecha_cierre} />
                )}

                {/* CTA */}
                {tieneAcceso ? (
                  <a href={`/ver/${curso.slug}`} className="btn-primary" style={{ display: "block", textAlign: "center", marginBottom: 20 }}>
                    Continuar curso →
                  </a>
                ) : esGratuito ? (
                  previsualizacion ? (
                    <button disabled className="btn-primary" style={{ width: "100%", marginBottom: 20, cursor: "not-allowed" }}>Acceder al curso →</button>
                  ) : (
                    <a href="/login" className="btn-primary" style={{ display: "block", textAlign: "center", marginBottom: 20 }}>
                      Acceder al curso →
                    </a>
                  )
                ) : !enVenta ? (
                  /* Curso no en venta → Próximamente */
                  <div style={{ marginBottom: 20, textAlign: "center", padding: "24px 16px", background: "rgba(201,168,76,0.04)", border: "1px solid rgba(201,168,76,0.15)", borderRadius: 10 }}>
                    <p style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.18em", textTransform: "uppercase", color: "var(--oro)", marginBottom: 8 }}>
                      Próximamente
                    </p>
                    {curso.fecha_apertura_texto ? (
                      <>
                        <p style={{ fontSize: 22, fontWeight: 800, color: "var(--blanco)", marginBottom: 4 }}>
                          {curso.fecha_apertura_texto}
                        </p>
                        <p style={{ fontSize: 13, color: "var(--texto-suave)", lineHeight: 1.5 }}>
                          Nueva apertura · Plazas limitadas
                        </p>
                      </>
                    ) : (
                      <p style={{ fontSize: 14, color: "var(--texto-suave)", lineHeight: 1.6 }}>
                        Este curso no está disponible en este momento.<br />Vuelve pronto.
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
                            Mejor precio
                          </div>
                          <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginBottom: 4 }}>
                            <span style={{ fontSize: 38, fontWeight: 900, color: "var(--oro)", lineHeight: 1 }}>
                              {formatSkoolPrecio(skoolPrecio!)}
                            </span>
                            {skoolPrecioOrig && (
                              <span style={{ fontSize: 13, color: "var(--texto-suave)", textDecoration: "line-through" }}>
                                {formatSkoolPrecio(skoolPrecioOrig)}
                              </span>
                            )}
                          </div>
                          <p style={{ fontSize: 12, color: "var(--texto-suave)", marginBottom: 14, lineHeight: 1.5 }}>
                            Acceso completo · Pago único · Solo para miembros de la comunidad Skool
                          </p>
                          {previsualizacion ? (
                            <button disabled className="btn-primary" style={{ width: "100%", textAlign: "center", fontSize: 14, cursor: "not-allowed" }}>Entrar a la comunidad →</button>
                          ) : (
                            <a href={skoolUrl!} target="_blank" rel="noopener noreferrer"
                              className="btn-primary" style={{ display: "block", textAlign: "center", fontSize: 14 }}>
                              Entrar a la comunidad →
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

                    {/* Compra directa */}
                    {(previsualizacion || curso.stripe_price_id) && (
                      <div style={{ background: "var(--card)", border: "1px solid var(--borde)", borderRadius: 10, padding: "16px 20px", marginBottom: 10 }}>
                        <div style={{ marginBottom: 12 }}>
                          <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
                            <span style={{ fontSize: 26, fontWeight: 900, color: "var(--blanco)", lineHeight: 1 }}>
                              {formatPrecio(webPrecio)}€
                            </span>
                            {webPrecioOrig && (
                              <span style={{ fontSize: 13, color: "var(--texto-suave)", textDecoration: "line-through" }}>
                                {formatPrecio(webPrecioOrig)}€
                              </span>
                            )}
                          </div>
                          <p style={{ fontSize: 11, color: "var(--texto-suave)", marginTop: 3 }}>Acceso directo · Pago único</p>
                        </div>
                        {previsualizacion ? (
                          <button disabled style={{ display: "block", textAlign: "center", fontSize: 13, fontWeight: esScouting ? 800 : 400, padding: "12px", border: "1px solid var(--borde)", borderRadius: 6, color: esScouting ? "var(--negro)" : "var(--texto)", background: esScouting ? "var(--oro)" : "transparent", cursor: "not-allowed", width: "100%" }}>
                            {esScouting ? "Reservar mi plaza" : "Comprar"} — {formatPrecio(webPrecio)}€ →
                          </button>
                        ) : (
                          <StripeCheckoutButton
                            priceId={curso.stripe_price_id}
                            metadata={{ slug: curso.slug }}
                            style={{ display: "block", textAlign: "center", fontSize: 13, fontWeight: esScouting ? 800 : 400, padding: "12px", border: "1px solid var(--borde)", borderRadius: 6, color: esScouting ? "var(--negro)" : "var(--texto)", background: esScouting ? "var(--oro)" : "transparent", cursor: "pointer", width: "100%" }}
                          >
                            {esScouting ? "Reservar mi plaza" : "Comprar"} — {formatPrecio(webPrecio)}€ →
                          </StripeCheckoutButton>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* Incluye */}
                <ul style={{ listStyle: "none", display: "flex", flexDirection: "column", gap: 10, borderTop: "1px solid var(--borde)", paddingTop: 20 }}>
                  {[
                    ...(esScouting ? ["3 clases online de 2 horas", "Grabaciones con acceso permanente", "Documentación de trabajo", "Partidos reales de la Liga U22", "Sin software obligatorio"] : [`${modulos.length} módulos · ${totalLecciones} lecciones`, "Acceso permanente", "Vídeos en alta calidad"]),
                    ...(curso.slug === "laboratorio-2526"
                      ? ["Clase individual de 45 min con Jorge, por videollamada (sin coste)", "Certificado de formación completada: 24 h 09 min"]
                      : []),
                  ].map((item) => (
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

      {/* Q&A */}
      <section style={{ paddingTop: esScouting ? 42 : 80, paddingBottom: esScouting ? 64 : 100, borderTop: "1px solid var(--borde)" }}>
        <div className="container" style={{ maxWidth: 720 }}>
          <p className="section-label" style={{ marginBottom: 8 }}>Preguntas frecuentes</p>
          <h2 style={{ fontSize: "clamp(24px, 3.5vw, 36px)", marginBottom: 48 }}>Lo que más nos preguntan.</h2>
          {esScouting ? preguntasScouting.map(({q,a}) => (
            <details key={q} style={{ borderBottom: "1px solid var(--borde)", padding: "17px 0" }}>
              <summary style={{ cursor: "pointer", color: "var(--blanco)", fontWeight: 600, fontSize: 15 }}>{q}</summary>
              <p style={{ fontSize: 14, color: "var(--texto-suave)", lineHeight: 1.65, paddingTop: 12 }}>{a}</p>
            </details>
          )) : <FaqAccordion />}

          <div style={{ marginTop: 56, padding: "28px 32px", background: "rgba(201,168,76,0.06)", border: "1px solid rgba(201,168,76,0.2)", borderRadius: 12, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 24, flexWrap: "wrap" }}>
            <div>
              <p style={{ fontWeight: 700, marginBottom: 4 }}>¿Tienes alguna otra duda?</p>
              <p style={{ fontSize: 13, color: "var(--texto-suave)" }}>Escríbenos directamente y te respondemos.</p>
            </div>
            <a href="mailto:info@basketouch.com" className="btn-secondary" style={{ fontSize: 14, whiteSpace: "nowrap", textDecoration: "none" }}>
              Contactar →
            </a>
          </div>
        </div>
      </section>

      <Footer />
    </>
  );
}
