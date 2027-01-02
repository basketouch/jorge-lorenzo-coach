import { createAdminClient } from "@/lib/supabase-admin";
import { createClient } from "@/lib/supabase-server";
import Footer from "@/components/Footer";
import CursosGrid from "./CursosGrid";
import SiteNav from "@/components/SiteNav";
import { openingAccess } from "@/lib/course-opening";
import { SCOUTING_SLUG, scoutingOffer } from "@/lib/scouting-payment-links";

export const metadata = { title: "Cursos — Jorge Lorenzo" };

export default async function CursosPage() {
  const admin = createAdminClient();
  const supabase = await createClient();
  const ahora = new Date().toISOString();

  let user = null;
  try { const { data } = await supabase.auth.getUser(); user = data.user; } catch {}

  const [{ data: cursos }, { data: modulosEnVenta }] = await Promise.all([
    admin.from("cursos").select("*").eq("activo", true).order("created_at"),
    admin.from("modulos")
      .select("id, titulo, portada_url, precio, fecha_apertura, fecha_cierre_venta, stripe_price_id, cursos!inner(slug, activo)")
      .eq("cursos.activo", true)
      .lte("fecha_apertura", ahora)
      .or(`fecha_cierre_venta.is.null,fecha_cierre_venta.gte.${ahora}`),
  ]);

  // Scouting's public rate comes from its verified current offer, not the
  // historical price stored in the course row. Never expose a stale price
  // (or a private invitation rate) when the public offer is unavailable.
  const catalogCourses = await Promise.all((cursos ?? []).map(async (curso) => {
    if (curso.slug !== SCOUTING_SLUG) return curso;
    let catalogPrice: number | null = null;
    const enVenta = curso.en_venta || (curso.fecha_apertura && Date.parse(curso.fecha_apertura) <= Date.parse(ahora));
    const cerrado = curso.fecha_cierre && Date.parse(curso.fecha_cierre) <= Date.parse(ahora);
    if (enVenta && !cerrado) {
      try {
        const access = await openingAccess(SCOUTING_SLUG);
        if (access.allowed && !access.priority) {
          const offer = await scoutingOffer(false);
          if (offer.estado === "disponible") catalogPrice = offer.precio;
        }
      } catch {
        // The detail page remains the source of truth if Stripe is unavailable.
      }
    }
    return { ...curso, catalogPrice };
  }));

  let drillLabAccess: "anonymous" | "free" | "member" = "anonymous";
  let drillViewsUsed = 0;
  if (user) {
    drillLabAccess = "free";
    const [{ data: access }, { count }] = await Promise.all([
      admin.from("bdl_user_access").select("access_level").eq("user_id", user.id).single(),
      admin.from("bdl_user_drill_views").select("*", { count: "exact", head: true }).eq("user_id", user.id),
    ]);
    if (access?.access_level === "member") drillLabAccess = "member";
    drillViewsUsed = count ?? 0;
  }

  return (
    <>
      <SiteNav />

      <section style={{ paddingTop: 140 }}>
        <div className="container">
          <p className="section-label">Formación</p>
          <h2>Cursos de Jorge Lorenzo.</h2>
          <p className="lead">Formación en profundidad sobre técnica, táctica y gestión de equipo.</p>

          <CursosGrid
            cursos={catalogCourses}
            modulosEnVenta={(modulosEnVenta ?? []) as any}
            drillLabAccess={drillLabAccess}
            drillViewsUsed={drillViewsUsed}
          />
        </div>
      </section>

      <Footer />
    </>
  );
}
