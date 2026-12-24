import Link from "next/link";
import Image from "next/image";
import { entidades } from "@/data/entidades";
import { emptySummary, eur, loadMetrics } from "./metrics";
import styles from "./colaboradores.module.css";

export const dynamic = "force-dynamic";

export default async function AdminColaboradores() {
  const { porEntidad, web, webError, error } = await loadMetrics();
  const lista = entidades.filter(e => e.slug !== "ejemplo");

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div>
          <h1>Colaboradores</h1>
          <p>Selecciona una entidad para consultar sus métricas y campañas.</p>
        </div>
        <span className={styles.period}>Desde el 1 dic 2026</span>
      </header>
      {webError && <p className={styles.warning}>Analítica web no disponible.</p>}
      {error && <p className={styles.warning}>Datos de Stripe incompletos: {error}</p>}
      <div className={styles.directory}>
        {lista.map(e => {
          const r = porEntidad[e.slug] ?? emptySummary();
          const w = web.find(x => x.entity === e.slug && x.campaign === null);
          return (
            <Link key={e.slug} href={`/admin/colaboradores/${e.slug}`} prefetch={false} className={styles.entityCard} aria-label={`Ver métricas de ${e.nombre}`}>
              <div className={styles.cardHead}>
                <div className={styles.logo}>{e.logo ? <Image src={e.logo} alt="" width={48} height={48} style={{ objectFit: "contain" }} /> : (e.nombreCorto ?? e.nombre).slice(0, 2).toUpperCase()}</div>
                <div className={styles.cardName}><strong>{e.nombreCorto ?? e.nombre}</strong><span>{e.tipo ?? "Colaborador"}</span></div>
                <span className={styles.arrow} aria-hidden="true">→</span>
              </div>
              <div className={styles.cardMetrics}>
                <div><span>Navegadores</span><strong>{webError ? "—" : w?.visitors ?? 0}</strong></div>
                <div><span>Compras</span><strong>{error ? "—" : r.compras}</strong></div>
                <div><span>Ingresos</span><strong>{error ? "—" : eur(r.ingresosCent)}</strong></div>
              </div>
              <span className={styles.cardAction}>Ver métricas</span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
