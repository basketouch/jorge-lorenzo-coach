import styles from "./page.module.css";

export default function BlackFridayLeadVideo({ libraryId, videoId }: { libraryId: string; videoId: string }) {
  return (
    <section className={styles.videoSample}>
      <div>
        <p className={styles.sectionLabel}>MUESTRA DE EJERCICIOS</p>
        <h3>Ejemplos que puedes llevar a pista.</h3>
        <p>Una selección de ejercicios del Laboratorio, para que veas cómo es el material por dentro.</p>
      </div>
      <div className={styles.videoFrame}>
        <iframe
          src={`https://iframe.mediadelivery.net/embed/${libraryId}/${videoId}?autoplay=false&preload=true&responsive=true&primaryColor=c9a84c&muted=false&loop=false&captions=false`}
          title="Ejemplos de ejercicios del Laboratorio"
          allow="accelerometer; gyroscope; autoplay; encrypted-media; picture-in-picture;"
          allowFullScreen
        />
      </div>
    </section>
  );
}
