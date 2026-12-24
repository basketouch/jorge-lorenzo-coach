import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import { entidades } from "@/data/entidades";
import { collaborationVideos } from "@/lib/collaboration-analytics";
import { emptySummary, eur, formatTime, loadMetrics } from "../metrics";
import styles from "../colaboradores.module.css";

export const dynamic = "force-dynamic";

function Metric({ label, value, note }: { label: string; value: string | number; note?: string }) {
  return <div className={styles.metric}><span>{label}</span><strong>{value}</strong>{note && <small>{note}</small>}</div>;
}

export default async function CollaboratorDetail({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const e = entidades.find(x => x.slug === slug && x.slug !== "ejemplo");
  if (!e) notFound();
  const { porEntidad, canjes, web, videos, error, webError } = await loadMetrics(slug);
  const r = porEntidad[slug] ?? emptySummary();
  const w = web.find(x => x.entity === slug && x.campaign === null);
  const byCampaign = web.filter(x => x.entity === slug && x.campaign !== null);
  const campaigns = [...new Set([...Object.keys(r.porEnvio), ...byCampaign.map(x => x.campaign!)])].sort();
  const totals = videos.filter(x => x.entity === slug && x.campaign === null);
  const catalog = collaborationVideos(slug);
  const videoIds = [...new Set([...catalog.map(v => v.id), ...totals.map(v => v.video_id)])];
  return (
    <div className={styles.page}>
      <Link href="/admin/colaboradores" className={styles.back}>← Todos los colaboradores</Link>
      <header className={styles.detailHeader}>
        <div className={styles.identity}>
          <div className={styles.logoLarge}>{e.logo ? <Image src={e.logo} width={64} height={64} alt="" style={{ objectFit: "contain" }} /> : (e.nombreCorto ?? e.nombre).slice(0, 2).toUpperCase()}</div>
          <div><h1>{e.nombreCorto ?? e.nombre}</h1>{e.nombreCorto && e.nombreCorto !== e.nombre && <p>{e.nombre}</p>}<p>{e.tipo}{e.codigo ? ` · Código: ${e.codigo}` : ""}</p></div>
        </div>
        <div className={styles.actions}>
          <Link className={styles.button} href={`/colaboraciones/${slug}`} target="_blank" rel="noopener noreferrer">Ver página ↗</Link>
          <a className={styles.primaryButton} href={`/api/admin/export-entidad?entidad=${slug}&todos=1`}>Exportar alumnos CSV ↓</a>
        </div>
      </header>
      <div className={styles.period}>Desde el 1 dic 2026</div>
      {webError && <p className={styles.warning}>Analítica web no disponible.</p>}
      {error && <p className={styles.warning}>Datos de Stripe incompletos: {error}</p>}
      <section className={styles.section}>
        <h2>Actividad web</h2>
        <div className={styles.metricGrid}>
          <Metric label="Navegadores únicos" value={webError ? "—" : w?.visitors ?? 0} note="Con consentimiento" />
          <Metric label="Visitas" value={webError ? "—" : w?.views ?? 0} />
          <Metric label="Navegadores con vídeo" value={webError ? "—" : w?.viewers ?? 0} />
          <Metric label="Clics de compra" value={webError ? "—" : w?.clicks ?? 0} note={webError ? undefined : `${w?.clickers ?? 0} navegadores distintos`} />
        </div>
      </section>
      <section className={styles.section}>
        <h2>Resultados comerciales</h2>
        <div className={styles.metricGrid}>
          <Metric label="Sesiones de pago" value={error ? "—" : r.sesionesPago} note={r.pruebas > 0 ? `${r.pruebas} pruebas excluidas` : "Páginas de pago creadas"} />
          <Metric label="Compras pagadas" value={error ? "—" : r.compras} />
          <Metric label="Ingresos" value={error ? "—" : eur(r.ingresosCent)} />
          <Metric label="Canjes del código" value={e.codigo && !error ? canjes[slug] ?? "—" : "—"} note={e.codigo ?? "Sin código"} />
        </div>
      </section>
      <section className={styles.section}>
        <h2>Campañas y envíos</h2>
        {campaigns.length ? <div className={styles.tableWrap}><table className={styles.table}>
          <thead><tr>{["Campaña","Visitas","Navegadores","Clics","Con vídeo","Sesiones de pago","Compras"].map(h => <th key={h} scope="col">{h}</th>)}</tr></thead>
          <tbody>{campaigns.map(c => {
            const a = byCampaign.find(x => x.campaign === c);
            const s = r.porEnvio[c];
            return <tr key={c}><th scope="row">{c}</th><td>{webError ? "—" : a?.views ?? 0}</td><td>{webError ? "—" : a?.visitors ?? 0}</td><td>{webError ? "—" : a?.clicks ?? 0}{!webError && !!a?.clickers && <small>{a.clickers} navegadores</small>}</td><td>{webError ? "—" : a?.viewers ?? 0}</td><td>{error ? "—" : s?.sesionesPago ?? 0}</td><td>{error ? "—" : s?.compras ?? 0}</td></tr>;
          })}</tbody>
        </table></div> : <p className={styles.empty}>{webError || error ? "No se han podido consultar todas las campañas." : "Aún no hay actividad por campaña."}</p>}
        <p className={styles.note}>Un mismo navegador puede aparecer en varias campañas; los únicos totales no se obtienen sumando las filas.</p>
      </section>
      <section className={styles.section}>
        <h2>Vídeos</h2>
        <div className={styles.videoGrid}>{videoIds.map(id => {
          const v = totals.find(x => x.video_id === id);
          const title = catalog.find(x => x.id === id)?.title ?? "Vídeo";
          const origins = videos.filter(x => x.entity === slug && x.video_id === id && x.campaign !== null);
          return <article className={styles.videoCard} key={id}>
            <h3>{title}</h3>
            {webError ? <p className={styles.note}>Analítica no disponible.</p> : !v ? <p className={styles.note}>Sin reproducciones registradas.</p> : <>
              <div className={styles.videoMetrics}>
                <Metric label="Navegadores" value={v.viewers} /><Metric label="Reproducciones" value={v.plays} /><Metric label="Tiempo acumulado" value={formatTime(v.seconds)} /><Metric label="Visionado medio" value={`${v.percent}%`} />
              </div>
              <div className={styles.progress} role="progressbar" aria-label="Visionado medio" aria-valuenow={v.percent} aria-valuemin={0} aria-valuemax={100}><div style={{ width: `${v.percent}%` }} /></div>
              <div className={styles.milestones}>{[[25,v.p25],[50,v.p50],[75,v.p75],[100,v.p100]].map(([p,n]) => <div key={p}><span>{p}%</span><strong>{n}</strong></div>)}</div>
              <p className={styles.note}>Navegadores que alcanzaron cada porcentaje</p>
              {!!origins.length && <details className={styles.videoOrigins}><summary>Por campaña</summary>{origins.map(o => <div key={o.campaign}>{o.campaign}: {o.viewers} navegadores · {formatTime(o.seconds)} · {o.percent}% medio</div>)}</details>}
            </>}
          </article>;
        })}</div>
      </section>
      <details className={styles.method}><summary>Cómo se calculan las métricas</summary><p>La analítica web mide navegadores con consentimiento, no personas identificadas. Las pruebas nuevas de administradores identificados se excluyen, pero no las históricas. Las sesiones de pago de Stripe son páginas creadas, no intentos de cargo ni visitantes únicos. Se conservan las compras pagadas de administradores. Los visionados solo se registran desde la activación del seguimiento; no se pueden reconstruir los anteriores.</p></details>
    </div>
  );
}
