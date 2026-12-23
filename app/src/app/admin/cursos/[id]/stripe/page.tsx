import { requireAdmin } from "@/lib/admin-guard";
import { configureScoutingCardOnly, inspectScoutingLinks, scoutingDiagnostic, ScoutingDiagnosticError, SCOUTING_ID, SCOUTING_SLUG } from "@/lib/scouting-payment-links";
import { notFound, redirect } from "next/navigation";
import { formatPrecio } from "@/lib/format-price";

export const dynamic = "force-dynamic";
const path = "/admin/cursos/6/stripe";

async function draftOnly() {
  const {admin} = await requireAdmin();
  const {data,error} = await admin.from("cursos").select("activo,en_venta,slug").eq("id",SCOUTING_ID).maybeSingle();
  if (error) throw new ScoutingDiagnosticError("No se pudo consultar la ficha del curso en la base de datos de este entorno.");
  if (!data || data.slug !== SCOUTING_SLUG) throw new ScoutingDiagnosticError("El curso 6 no existe o no corresponde a Scouting en la base de datos de este entorno.");
  if (data.activo || data.en_venta) throw new ScoutingDiagnosticError("El curso no está en borrador o tiene la venta habilitada. No se modificarán los enlaces.");
}

async function configurar() {
  "use server";
  await requireAdmin();
  let result = "correcto";
  try {
    await draftOnly();
    await configureScoutingCardOnly();
  } catch (error) {
    console.error("Ajuste privado de enlaces de scouting",error);
    result = "error";
  }
  redirect(path + "?resultado=" + result);
}

export default async function ScoutingStripePage({params,searchParams}:{params:Promise<{id:string}>;searchParams:Promise<{resultado?:string}>}) {
  await requireAdmin();
  if ((await params).id !== String(SCOUTING_ID)) notFound();
  const result = (await searchParams).resultado;
  let links: Awaited<ReturnType<typeof inspectScoutingLinks>> = [];
  let error: string | null = null;
  try { await draftOnly(); links = await inspectScoutingLinks(); } catch(e) { console.error("Diagnóstico privado de scouting",e); error=scoutingDiagnostic(e); }
  const canUpdate = !error && links.length===2 && links.every(l=>l.paid===0) && links.some(l=>!l.cardOnly);
  return (
    <div style={{maxWidth:820}}>
      <a href="/admin/cursos/6" style={{color:"var(--oro)"}}>← Volver al curso</a>
      <h2 style={{margin:"20px 0 8px"}}>Comprobación Stripe · Scouting</h2>
      <p style={{color:"var(--texto-suave)",marginBottom:20}}>Los datos se consultan directamente en Stripe. Esta pantalla no publica el curso ni activa o desactiva enlaces.</p>
      {result==="correcto" && <p role="status" style={{color:"#5a8"}}>Métodos de pago actualizados y verificados: tarjeta.</p>}
      {result==="error" && <p role="alert" style={{color:"#e99"}}>No se pudo completar el ajuste. Revisa los métodos de cada enlace antes de reintentar.</p>}
      {error && <p role="alert" style={{color:"#e99"}}>{error}</p>}
      {process.env.SCOUTING_HUB_WELCOME_READY !== "1" && <p role="alert" style={{color:"#e99"}}>Venta web bloqueada hasta aprobar y activar la bienvenida en Hub. Tras la prueba aislada, habilitar SCOUTING_HUB_WELCOME_READY=1 en el entorno de producción.</p>}
      {links.map(l=><div key={l.id} style={{padding:20,border:"1px solid var(--borde)",borderRadius:8,margin:"14px 0",background:"var(--card)"}}>
        <h3 style={{color:"var(--oro)",marginBottom:8}}>{formatPrecio(l.price)} € · {l.limit} plazas</h3>
        <p>{l.live?"Stripe real":"Stripe de prueba"} · {l.active?"Enlace activo":"Enlace inactivo"} · {l.paid} pagos confirmados</p>
        <p>Métodos: <strong>{l.methods}</strong></p>
        <p>Factura PDF: {l.invoice?"Activada":"Desactivada"} · Dirección: {l.billing==="required"?"Obligatoria":l.billing}</p>
        <p style={{overflowWrap:"anywhere",fontSize:12,color:"var(--texto-suave)"}}>Redirección: {l.redirect??"Sin redirección"}</p>
      </div>)}
      {canUpdate && <form action={configurar} style={{marginTop:20}}>
        <p style={{marginBottom:12,color:"var(--texto-suave)"}}>Este botón cambia exclusivamente los métodos de pago de los dos enlaces indicados a tarjeta. Mantiene sus estados, precios, cupos y ajustes fiscales. No cambia otros productos ni realiza cobros.</p>
        <button type="submit" className="btn-primary">Configurar solo tarjeta en ambos enlaces</button>
      </form>}
      {!error && links.length===2 && links.every(l=>l.cardOnly) && <p role="status" style={{color:"#5a8"}}>Ambos enlaces están configurados para tarjeta. Pendiente completar la prueba de compra y acceso en modo de pruebas.</p>}
    </div>
  );
}
