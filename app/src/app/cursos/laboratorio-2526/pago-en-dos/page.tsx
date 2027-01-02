import {notFound,redirect} from "next/navigation";
import Link from "next/link";
import {createClient} from "@/lib/supabase-server";
import {LAB_PLAN,TERMS_VERSION,sandboxEnabled,installmentsSchemaReady,installmentsProcessingEnabled,installmentsSalesEnabled,paymentSummary,accessAllowed} from "@/lib/course-installments/model";
import {invoiceDocument,recoveryLink,sandboxStripe} from "@/lib/course-installments/stripe";
import {planStore} from "@/lib/course-installments/store";

export const dynamic="force-dynamic";
export const metadata={title:"Pago en dos plazos · Laboratorio",robots:{index:false,follow:false}};
const eur=(n:number)=>new Intl.NumberFormat("es-ES",{style:"currency",currency:"EUR"}).format(n/100);
export default async function TwoPayments(){
  if(!installmentsSchemaReady())notFound();
  const client=await createClient();
  const {data:{user}}=await client.auth.getUser();
  if(!user?.email_confirmed_at)redirect("/login?redirect=/cursos/laboratorio-2526/pago-en-dos");
  const plan=await planStore().byUser(user.id);
  if(!plan&&!installmentsSalesEnabled())notFound();
  const summary=plan?paymentSummary(plan):null;
  const document=plan&&installmentsProcessingEnabled()?await invoiceDocument(sandboxStripe(),plan).catch(()=>null):null;
  const recovery=plan&&installmentsProcessingEnabled()&&plan.stage==="payment_failed"?await recoveryLink(sandboxStripe(),plan).catch(()=>null):null;
  return <main className="container" style={{maxWidth:620,padding:"90px 20px 50px"}}>
    {sandboxEnabled()&&<p className="section-label">Entorno de pruebas · No hay cobros reales</p>}
    <h1>Laboratorio 25/26</h1>
    <h2>Pago en dos plazos</h2>
    <p style={{fontSize:35,fontWeight:800}}>{eur(LAB_PLAN.total)}</p>
    <p>Primer cobro: {eur(LAB_PLAN.first)} ahora.</p>
    <p>Segundo y último cobro: {eur(LAB_PLAN.second)} a los 30 días.</p>
    <p>IVA incluido cuando corresponda. Sin intereses, sin costes adicionales y sin renovación automática.</p>
    {plan&&summary&&<section style={{padding:18,margin:"20px 0",border:"1px solid var(--borde)",borderRadius:10}}>
      <p>Recibido: {eur(summary.receivedMinor)} · Pendiente: {eur(summary.outstandingMinor)}</p>
      {plan.due_at&&<p>Fecha prevista del segundo cobro: {new Date(plan.due_at).toLocaleDateString("es-ES",{timeZone:"Europe/Madrid"})}</p>}
      {plan.review_reason?<p role="status">Pago en revisión. Contacta con soporte.</p>:
       plan.second_paid_at?<p>Pago completo. Acceso permanente.</p>:
       plan.stage==="billing_review"?<p role="status">No hemos podido emitir el segundo cobro. Lo estamos revisando. Mantienes el acceso al curso y no debes realizar otro pago.</p>:
       plan.stage==="payment_failed"?<p>Segundo pago pendiente. Stripe puede solicitar que confirmes o actualices tu método de pago.</p>:
       plan.first_paid_at?<p>Primer pago confirmado. El segundo se programa automáticamente.</p>:<p>Pendiente de confirmar el primer cobro.</p>}
      {document&&<p><a href={document.url} target="_blank" rel="noopener noreferrer">Descargar factura {document.number??""} →</a></p>}
      {recovery&&<a href={recovery} className="btn-secondary">Completar el segundo pago en Stripe →</a>}
      {accessAllowed(plan)&&<Link className="btn-primary" href="/ver/laboratorio-2526">Acceder al curso →</Link>}
    </section>}
    {installmentsSalesEnabled()&&(!plan||plan.stage==="reserved")&&<form method="post" action="/api/installments/checkout" style={{marginTop:20}}>
      <label style={{display:"flex",gap:10,alignItems:"start",marginBottom:15}}><input type="checkbox" name="consent" value={TERMS_VERSION} required/>
        <span>Acepto el primer cobro de 125 € y autorizo guardar mi método de pago para un único cobro de 124,99 € a los 30 días. Si no se completa el pago, el acceso temporal se suspenderá tras 7 días de margen.</span>
      </label>
      <button type="submit" className="btn-primary">Pagar 125 €{sandboxEnabled()?" en pruebas":""} →</button>
    </form>}
    <p style={{marginTop:20}}><Link href="/cursos/laboratorio-2526">Volver al Laboratorio</Link></p>
  </main>;
}
