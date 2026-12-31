import Stripe from "stripe";
import { requireAdmin } from "@/lib/admin-guard";
import { paymentInfo } from "@/lib/course-sales";
import styles from "./ventas.module.css";

export const dynamic = "force-dynamic";
const size = 20;
const money = (value:number,currency:string) =>
  new Intl.NumberFormat("es-ES",{style:"currency",currency}).format(value/100);
const date = new Intl.DateTimeFormat("es-ES",{timeZone:"Europe/Madrid",dateStyle:"medium",timeStyle:"short"});

export default async function AdminVentas({searchParams}:{searchParams:Promise<{curso?:string;vista?:string;pagina?:string}>}) {
  const {admin} = await requireAdmin();
  const params = await searchParams;
  const manual = params.vista === "accesos";
  const curso = Number(params.curso) || 0;
  const page = Math.max(1,Math.floor(Number(params.pagina)||1));
  const start = (page-1)*size;
  const url = (access:boolean, n=1) => "/admin/ventas?vista="+(access?"accesos":"ventas")+"&curso="+curso+"&pagina="+n;
  let query = admin.from("compras").select("id,curso_id,user_id,created_at,stripe_session_id",{count:"exact"});
  if (curso) query=query.eq("curso_id",curso);
  // Only live Stripe Checkout sessions can be sales. Admin grants also have synthetic IDs.
  const pattern = String.raw`cs\_live\_%`;
  query=manual ? query.or("stripe_session_id.is.null,stripe_session_id.not.like."+pattern)
    : query.like("stripe_session_id",pattern);
  const [orders,courses]=await Promise.all([
    query.order("created_at",{ascending:false}).order("id").range(start,start+size-1),
    admin.from("cursos").select("id,titulo").order("titulo")
  ]);
  if (orders.error || courses.error) return <div role="alert">No se han podido consultar las ventas. <a href="/admin/ventas">Reintentar</a></div>;
  const rows=orders.data;
  const profiles=rows.length ? await admin.from("usuarios").select("id,nombre,apellido,email")
    .in("id",rows.map(r=>r.user_id)) : {data:[],error:null};
  const users=new Map(profiles.data?.map(u=>[u.id,u]));
  const titles=new Map(courses.data.map(c=>[c.id,c.titulo]));
  const stripe=!manual && process.env.STRIPE_SECRET_KEY ? new Stripe(process.env.STRIPE_SECRET_KEY,{timeout:4500,maxNetworkRetries:0}) : null;
  const payments=await Promise.all(rows.map(async row=>{
    if (!stripe || !row.stripe_session_id?.startsWith("cs_live_")) return null;
    try {
      return paymentInfo(await stripe.checkout.sessions.retrieve(row.stripe_session_id,
        {expand:["payment_intent.latest_charge"]}));
    } catch { return null; }
  }));
  const paid=payments.filter(p=>p!==null);
  const totals=new Map<string,number>();
  for (const p of paid) totals.set(p.currency,(totals.get(p.currency)??0)+p.amount-p.refunded);
  const count=orders.count??rows.length;
  return <section className={styles.panel}>
    <header><div><h2>Ventas de cursos</h2><p>Fechas en hora de Madrid</p></div>
      <a href={url(manual,page)}>Actualizar</a></header>
    <nav>
      <a href={url(false)} aria-current={!manual?"page":undefined}>Ventas</a>
      <a href={url(true)} aria-current={manual?"page":undefined}>Accesos sin venta</a>
    </nav>
    <form method="get">
      <input type="hidden" name="vista" value={manual?"accesos":"ventas"}/>
      <select aria-label="Curso" name="curso" defaultValue={String(curso)}>
        <option value="0">Todos los cursos</option>
        {courses.data.map(c=><option key={c.id} value={c.id}>{c.titulo}</option>)}
      </select>
      <button>Filtrar</button>
      {curso > 0 && <a href={"/admin/ventas/prueba?curso="+curso}>Probar sin reservar plaza</a>}
    </form>
    {manual?<p>{count} {count===1?"acceso sin venta":"accesos sin venta"} · Fuera de la facturación de Stripe.</p>:
      <div className={styles.summary}>
        <div>Ventas verificadas{count>size?" en esta página":""}<strong>{paid.length}</strong></div>
        <div>Cobrado tras reembolsos{count>size?" en esta página":""}
          <strong>{Array.from(totals,([currency,value])=>money(value,currency)).join(" · ")||"—"}</strong>
          <small>Antes de comisiones</small></div>
      </div>}
    {!manual && paid.length!==rows.length && <p role="alert">Operaciones pendientes de verificar en Stripe: {rows.length-paid.length}. El total solo incluye importes confirmados. <a href={url(false,page)}>Reintentar</a></p>}
    {profiles.error && <p role="alert">No se han podido cargar los perfiles de los alumnos.</p>}
    <div className={styles.scroll}>
      <table><thead><tr><th>Fecha</th><th>Alumno</th><th>Curso</th>
        {!manual&&<><th>Importe</th><th>Estado</th><th>Stripe</th></>}</tr></thead>
        <tbody>{rows.map((r,i)=>{
          const u=users.get(r.user_id), p=payments[i];
          return <tr key={r.id}>
            <td>{date.format(new Date(r.created_at))}</td>
            <td>{[u?.nombre,u?.apellido].filter(Boolean).join(" ")||"Sin nombre"}<small>{u?.email}</small></td>
            <td>{titles.get(r.curso_id)??"Curso "+r.curso_id}</td>
            {!manual&&<><td>{p?money(p.amount,p.currency):"—"}
              {!!p?.refunded&&<small>Devuelto {money(p.refunded,p.currency)}</small>}</td>
              <td>{p?.status??"Sin verificar"}</td>
              <td>{p?.intent?<a href={"https://dashboard.stripe.com/payments/"+p.intent} target="_blank" rel="noopener noreferrer">Ver pago ↗</a>:"—"}</td></>}
          </tr>;
        })}</tbody>
      </table>
      {!rows.length&&<p>No hay registros para esta selección.</p>}
    </div>
    {count>size&&<footer>{page>1&&<a href={url(manual,page-1)}>Anterior</a>}
      {start+1}–{start+rows.length} de {count}
      {start+size<count&&<a href={url(manual,page+1)}>Siguiente</a>}</footer>}
  </section>;
}
