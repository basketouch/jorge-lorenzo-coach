import { planStore } from "@/lib/course-installments/store";
import { installmentsSchemaReady, installmentsSalesEnabled, accessAllowed, LAB_PLAN } from "@/lib/course-installments/model";
import ScoutingCut from "../ver/[slug]/ScoutingCut";
import {scoutingCutCode} from "@/lib/scouting-cut-code";
import { SCOUTING_SLUG } from "@/lib/scouting-payment-links";
import { createClient } from "@/lib/supabase-server";
import { createAdminClient } from "@/lib/supabase-admin";
import Footer from "@/components/Footer";
import { redirect } from "next/navigation";
import Link from "next/link";
import EditarPerfil from "./EditarPerfil";
import CambiarContrasena from "./CambiarContrasena";
import AvisosWhatsapp from "./AvisosWhatsapp";
import { getWhatsappStatusFromHub } from "@/lib/whatsapp-consent";
import NavBar from "@/components/NavBar";
import MetaPurchase from "@/components/MetaPurchase";

export const metadata = { title: "Mi cuenta — Jorge Lorenzo" };

export default async function CuentaPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const admin = createAdminClient();
  const [{ data: compras }, { data: perfil }, { data: accesoModulos }] = await Promise.all([
    // La página ya ha verificado la sesión. Consultar desde el servidor evita que
    // una política antigua oculte los cursos que pertenecen al propio alumno.
    admin.from("compras").select("*, cursos(slug, titulo, portada_url)").eq("user_id", user.id),
    supabase.from("usuarios").select("nombre, apellido, is_admin").eq("id", user.id).single(),
    admin.from("accesos_modulo").select("modulo_id, modulos(id, titulo, portada_url, cursos(slug, titulo, portada_url))").eq("user_id", user.id),
  ]);

  const labPilot=installmentsSchemaReady();
  const paymentPlan=labPilot?await planStore().byUser(user.id):null;
  const cutCode=user.email_confirmed_at&&compras?.some(c=>c.curso_id===6)?await scoutingCutCode(user.id):null;
  // Existing gifts remain available after the campaign is switched off. Older
  // environments without the migration degrade gracefully: no link is shown.
  const giftsEnabled = process.env.SCOUTING_GIFT_ENABLED === "1";
  const giftLookup = giftsEnabled ? null : await admin.from("course_gifts")
    .select("id", { count: "exact", head: true }).eq("buyer_user_id", user.id);
  const showGiftLink = giftsEnabled || (!giftLookup?.error && (giftLookup?.count ?? 0) > 0);

  // Móvil y aceptación de WhatsApp que ya tengamos de esta persona (si el Hub no responde, se muestra vacío).
  const whatsapp = await getWhatsappStatusFromHub(user.email!.toLowerCase());

  type Course = { slug: string; titulo: string; portada_url: string | null };
  type Grant = { modulo_id: number; modulos: { id: number; titulo: string; portada_url: string | null; cursos: Course | null } | null };
  const grants = (accesoModulos ?? []) as unknown as Grant[];
  const courses = new Map<string, Course>();
  for (const purchase of compras ?? []) {
    const course = purchase.cursos as unknown as Course | null;
    if (course) courses.set(course.slug, course);
  }
  // Agrupar las sesiones solo en la vista. El aula verifica cada permiso.
  for (const grant of grants) {
    const course = grant.modulos?.cursos;
    if (course?.slug === SCOUTING_SLUG) courses.set(course.slug, course);
  }
  if(labPilot){
    if(paymentPlan&&accessAllowed(paymentPlan)&&!courses.has(LAB_PLAN.slug)){
      const {data:lab,error}=await admin.from("cursos").select("slug,titulo,portada_url").eq("id",LAB_PLAN.courseId).maybeSingle();
      if(error)throw new Error("No se pudo consultar el curso");
      if(lab)courses.set(lab.slug,lab);
    }
  }
  const individuales = grants.filter(g => g.modulos?.cursos?.slug !== SCOUTING_SLUG);

  const nombreDesdeRegistro = [user.user_metadata?.nombre, user.user_metadata?.apellido]
    .filter((value): value is string => typeof value === "string" && value.trim().length > 0)
    .join(" ");
  const nombre = perfil?.nombre ? `${perfil.nombre}${perfil.apellido ? ` ${perfil.apellido}` : ""}` : nombreDesdeRegistro || null;
  const nombreCorto = perfil?.nombre || user.user_metadata?.nombre || null;

  return (
    <>
      <MetaPurchase />
      {(paymentPlan||installmentsSalesEnabled())&&<p style={{padding:12,textAlign:"center"}}><Link href="/cursos/laboratorio-2526/pago-en-dos">Mi pago en dos plazos</Link></p>}
      <NavBar
        links={[
          { label: "Cursos", href: "/cursos" },
          { label: "Drill Lab", href: "/drills" },
          ...(perfil?.is_admin ? [{ label: "Admin", href: "/admin" }] : []),
        ]}
        mostrarSalir
      />

      {/* HERO PRIVADO */}
      <div style={{
        position: "relative", overflow: "hidden",
        background: "var(--oscuro)", borderBottom: "1px solid var(--borde)",
        paddingTop: 64,
      }}>
        {/* Imagen de fondo difuminada */}
        <div style={{
          position: "absolute", inset: 0, zIndex: 0,
          backgroundImage: `url(https://otsbpiukzftacmvmkajy.supabase.co/storage/v1/object/public/portadas/Court.png)`,
          backgroundSize: "cover", backgroundPosition: "center top",
          opacity: 0.12, filter: "blur(2px)",
        }} />
        <div style={{ position: "absolute", inset: 0, background: "linear-gradient(to bottom, rgba(10,10,10,0.3), var(--oscuro))", zIndex: 1 }} />

        <div className="container" style={{ position: "relative", zIndex: 2, paddingTop: 48, paddingBottom: 48 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
            {/* Avatar inicial */}
            <div style={{
              width: 56, height: 56, borderRadius: "50%",
              background: "linear-gradient(135deg, var(--oro), #a07830)",
              display: "flex", alignItems: "center", justifyContent: "center",
              fontSize: 22, fontWeight: 800, color: "var(--negro)", flexShrink: 0,
            }}>
              {nombre ? nombre[0].toUpperCase() : user.email![0].toUpperCase()}
            </div>
            <div>
              <p style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.15em", textTransform: "uppercase", color: "var(--oro)", marginBottom: 4 }}>
                Accede a tus datos
              </p>
              <h2 style={{ fontSize: "clamp(20px, 3vw, 32px)", marginBottom: 2 }}>
                {nombreCorto ? `Hola, ${nombreCorto}.` : "Bienvenido."}
              </h2>
              <p style={{ fontSize: 14, color: "var(--texto-suave)" }}>{user.email}</p>
            </div>
          </div>

          <div style={{ marginTop: 24, display: "flex", flexDirection: "column", gap: 8 }}>
            <EditarPerfil
              userId={user.id}
              nombreInicial={perfil?.nombre ?? ""}
              apellidoInicial={perfil?.apellido ?? ""}
            />
            <CambiarContrasena />
            <AvisosWhatsapp telefonoInicial={whatsapp?.phone ?? ""} aceptaInicial={whatsapp?.consent ?? false} />
          </div>
        </div>
      </div>

      {/* CURSOS */}
      <section style={{ paddingTop: 48, paddingBottom: 80 }}>
        <div className="container">
          {showGiftLink && (
            // Use a full document navigation: the private gift area has no global tracking layout.
            // eslint-disable-next-line @next/next/no-html-link-for-pages
            <a href="/cuenta/regalos" style={{ display: "block", marginBottom: 22, textDecoration: "none", border: "1px solid var(--oro)", borderRadius: 10, padding: 18, color: "var(--oro)", fontWeight: 700 }}>
              Mis regalos de Scouting · Personalizar y compartir →
            </a>
          )}
          <p className="section-label">Mis cursos</p>

          {(courses.size > 0 || individuales.length > 0) ? (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))", gap: 24 }}>
              {/* Cursos completos */}
              {Array.from(courses.values()).map((course) => (
                <Link key={course.slug} href={`/ver/${course.slug}`} style={{ textDecoration: "none" }}>
                  <div style={{
                    background: "var(--card)", border: "1px solid var(--borde)",
                    borderRadius: 12, overflow: "hidden", cursor: "pointer",
                  }}>
                    {course.portada_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={course.portada_url} alt={course.titulo}
                        style={{ width: "100%", aspectRatio: "16/9", objectFit: "cover", display: "block" }} />
                    ) : (
                      <div style={{ width: "100%", aspectRatio: "16/9", background: "linear-gradient(135deg, rgba(201,168,76,0.15), rgba(201,168,76,0.05))", display: "flex", alignItems: "center", justifyContent: "center" }}>
                        <span style={{ fontSize: 40 }}>📚</span>
                      </div>
                    )}
                    <div style={{ padding: "20px 24px" }}>
                      <p style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.1em", textTransform: "uppercase", color: "var(--oro)", marginBottom: 6 }}>{course.slug === SCOUTING_SLUG ? "Aula privada" : "Acceso completo"}</p>
                      <p style={{ fontSize: 17, fontWeight: 700, color: "var(--blanco)", marginBottom: 16 }}>{course.titulo}</p>
                      <div style={{ display: "inline-flex", alignItems: "center", gap: 8, background: "var(--oro)", color: "var(--negro)", padding: "9px 20px", borderRadius: 6, fontSize: 13, fontWeight: 700 }}>
                        Continuar →
                      </div>
                    </div>
                  </div>
                </Link>
              ))}

              {/* Módulos individuales */}
              {individuales.map((am) => {
                const modulo = am.modulos as unknown as { id: number; titulo: string; portada_url?: string } | null;
                if (!modulo) return null;
                return (
                  <Link key={am.modulo_id} href={`/modulos/${am.modulo_id}`} style={{ textDecoration: "none" }}>
                    <div style={{ background: "var(--card)", border: "1px solid var(--borde)", borderRadius: 12, overflow: "hidden", cursor: "pointer" }}>
                      {modulo.portada_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={modulo.portada_url} alt={modulo.titulo}
                          style={{ width: "100%", aspectRatio: "16/9", objectFit: "cover", display: "block" }} />
                      ) : (
                        <div style={{ width: "100%", aspectRatio: "16/9", background: "linear-gradient(135deg, rgba(201,168,76,0.15), rgba(201,168,76,0.05))", display: "flex", alignItems: "center", justifyContent: "center" }}>
                          <span style={{ fontSize: 40 }}>🎬</span>
                        </div>
                      )}
                      <div style={{ padding: "20px 24px" }}>
                        <p style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.1em", textTransform: "uppercase", color: "var(--oro)", marginBottom: 6 }}>Módulo</p>
                        <p style={{ fontSize: 17, fontWeight: 700, color: "var(--blanco)", marginBottom: 16 }}>{modulo.titulo}</p>
                        <div style={{ display: "inline-flex", alignItems: "center", gap: 8, background: "var(--oro)", color: "var(--negro)", padding: "9px 20px", borderRadius: 6, fontSize: 13, fontWeight: 700 }}>
                          Ver módulo →
                        </div>
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          ) : (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))", gap: 24 }}>
              {/* Placeholder — sin cursos */}
              <div style={{ background: "var(--card)", border: "1px solid var(--borde)", borderRadius: 12, padding: "40px 32px", display: "flex", flexDirection: "column", justifyContent: "center", alignItems: "flex-start" }}>
                <p style={{ fontSize: 18, fontWeight: 600, color: "var(--texto)", marginBottom: 8 }}>Sin cursos todavía.</p>
                <p style={{ color: "var(--texto-suave)", marginBottom: 24, fontSize: 14, lineHeight: 1.6 }}>Accede al Laboratorio del Entrenador o únete a la comunidad en Skool.</p>
                <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
                  <Link href="/cursos/laboratorio-2526" className="btn-primary" style={{ fontSize: 13 }}>Ver el Laboratorio</Link>
                  <a href="https://www.skool.com/jorge-lorenzo-coach/plans" target="_blank" rel="noopener noreferrer" className="btn-secondary" style={{ fontSize: 13 }}>Unirse a Skool</a>
                </div>
              </div>
            </div>
          )}
          {cutCode && user.email && <div id="mis-ventajas" style={{marginTop:40,scrollMarginTop:100}}>
            <h2 className="section-label">Mis ventajas</h2>
            <ScoutingCut email={user.email} code={cutCode}/>
          </div>}
        </div>
      </section>

      <Footer />
    </>
  );
}
