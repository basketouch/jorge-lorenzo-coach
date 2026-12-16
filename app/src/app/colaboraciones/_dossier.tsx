import Link from "next/link";
import SiteNav from "@/components/SiteNav";
import Footer from "@/components/Footer";
import temario from "@/data/temario-laboratorio-2526.json";
import { PRECIO_ENTIDAD, PRECIO_PUBLICO } from "@/data/entidades";

type Capitulo = { n: number; titulo: string; meta: string; videos: { titulo: string; charla: boolean }[] };
const capitulos = temario as Capitulo[];
const totalVideos = capitulos.reduce((a, c) => a + c.videos.length, 0);

const TEMARIO = "/cursos/laboratorio-2526/temario";
const EMAIL = "info@jorgelorenzo.coach";

const th = { textAlign: "left", padding: "10px 14px", fontSize: 12, letterSpacing: "0.08em", textTransform: "uppercase", color: "var(--oro)", borderBottom: "1px solid var(--borde)" } as const;
const td = { padding: "11px 14px", fontSize: 15, borderBottom: "1px solid var(--borde)", verticalAlign: "top" } as const;

function Tabla({ cabecera, filas }: { cabecera?: string[]; filas: string[][] }) {
  return (
    <div style={{ overflowX: "auto", background: "var(--card)", border: "1px solid var(--borde)", borderRadius: 8, margin: "20px 0" }}>
      <table style={{ width: "100%", borderCollapse: "collapse" }}>
        {cabecera && (
          <thead>
            <tr>{cabecera.map((h) => <th key={h} style={th}>{h}</th>)}</tr>
          </thead>
        )}
        <tbody>
          {filas.map((fila) => (
            <tr key={fila[0]}>
              {fila.map((c, i) => <td key={i} style={{ ...td, fontWeight: i === 0 ? 700 : 400, color: i === 0 ? "var(--texto)" : "var(--texto-suave)" }}>{c}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Seccion({ n, titulo, children }: { n: number; titulo: string; children: React.ReactNode }) {
  return (
    <section style={{ paddingTop: 44, paddingBottom: 8, borderTop: "none" }}>
      <p className="section-label">{n}. {titulo}</p>
      <div style={{ fontSize: 16, lineHeight: 1.75, color: "var(--texto-suave)" }}>{children}</div>
    </section>
  );
}

const P = ({ children }: { children: React.ReactNode }) => <p style={{ marginBottom: 14 }}>{children}</p>;
const Lista = ({ items }: { items: React.ReactNode[] }) => (
  <ul style={{ listStyle: "disc", paddingLeft: 22, display: "grid", gap: 10, margin: "0 0 14px" }}>
    {items.map((it, i) => <li key={i}>{it}</li>)}
  </ul>
);
const B = ({ children }: { children: React.ReactNode }) => <strong style={{ color: "var(--texto)" }}>{children}</strong>;

export default function Dossier({ federacion }: { federacion: boolean }) {
  // Quien colabora: «la federación» o «el colaborador» (asociaciones, clubes y otras entidades).
  const col = federacion
    ? { el: "la federación", El: "La federación", del: "de la federación", al: "a la federación" }
    : { el: "el colaborador", El: "El colaborador", del: "del colaborador", al: "al colaborador" };
  const cabeceraCapitulos = ["N.º", "Capítulo", "Charla", "Vídeos y duración"];
  const filasCapitulos = capitulos.map((c) => [String(c.n), c.titulo, c.videos.filter((v) => v.charla).map((v) => `🎓 ${v.titulo}`).join(" · "), c.meta]);

  const datosCurso = [
    ["Autor", "Jorge Lorenzo"],
    ["Formato", "Formación online en vídeo"],
    ["Contenido", `${totalVideos} vídeos en ${capitulos.length} capítulos`],
    ["Duración total de vídeo", "23 h 24 min (15 h 05 min de clases y 8 h 19 min de charlas)"],
    ["Clase individual", "45 min por videollamada con Jorge Lorenzo, incluida en el curso y sin coste"],
    ["Duración total del curso", "24 h 09 min (vídeo y clase individual)"],
    ["Certificado", "De formación completada, a nombre del alumno, cuando ha visto todos los vídeos; verificable con QR"],
    ...(federacion ? [["Evaluación", "El curso no incluye evaluación"]] : [["Precio público", PRECIO_PUBLICO]]),
  ];

  const condiciones = [
    ["Precio público del curso", PRECIO_PUBLICO, "—"],
    [`Precio para los miembros ${col.del}`, PRECIO_ENTIDAD, "—"],
    ["Comisión por cada venta", "25 €", col.El],
  ];

  let n = 0;
  return (
    <>
      <SiteNav />
      <div style={{ paddingTop: 64, background: "var(--oscuro)", borderBottom: "1px solid var(--borde)" }}>
        <div className="container" style={{ maxWidth: 860, paddingTop: 60, paddingBottom: 48 }}>
          <p className="section-label">{federacion ? "Dossier para federaciones" : "Dossier para colaboradores"}</p>
          <h1 style={{ fontSize: "clamp(30px, 5vw, 46px)", marginBottom: 14 }}>El Laboratorio del Entrenador · Temporada 25/26</h1>
          <p style={{ fontSize: 18, color: "var(--texto-suave)", lineHeight: 1.6 }}>
            {federacion
              ? "Propuesta de colaboración con federaciones que expiden formación para entrenadores."
              : "Propuesta de colaboración con federaciones, asociaciones y clubes."}
          </p>
        </div>
      </div>

      <div className="container" style={{ maxWidth: 860, paddingBottom: 100 }}>
        <Seccion n={++n} titulo={`Qué se lleva ${col.el}`}>
          <Lista
            items={[
              <><B>Un ingreso por cada venta:</B> 25 € por cada miembro que compre con su código, sin inversión ni coste. Si prefiere no cobrarlo, lo comunica y los miembros mantienen igualmente su precio.</>,
              <><B>Un beneficio real para sus miembros:</B> 50 € menos ({PRECIO_ENTIDAD} en lugar de {PRECIO_PUBLICO}) en una formación de 24 h 09 min (23 h 24 min de vídeo y una clase individual) de Jorge Lorenzo, entrenador asistente de la Selección Española de 2017 a 2025, con certificado de formación completada.</>,
              ...(federacion
                ? [<><B>Formación complementaria para sus entrenadores:</B> la federación puede valorar si reconoce las horas del curso. La decisión es siempre suya.</>]
                : []),
              <><B>Sin trabajo para {col.el}:</B> Jorge Lorenzo se ocupa de las compras, los accesos y el soporte. Solo queda comunicar la propuesta a los miembros.</>,
              <><B>Sin riesgo:</B> la colaboración no es exclusiva y llega hasta el 31 de agosto de 2027.</>,
            ]}
          />
        </Seccion>

        <Seccion n={++n} titulo="El curso">
          <P>El Laboratorio del Entrenador es una formación online en vídeo de Jorge Lorenzo dirigida a entrenadores de baloncesto. Recoge el trabajo de una temporada completa: estilos de juego, defensa, técnica individual, sistemas de ataque, planificación de entrenamientos y scouting.</P>
          <Tabla cabecera={["Dato", "Valor"]} filas={datosCurso} />
          {!federacion && (
            <P>
              El <a href={TEMARIO} style={{ color: "var(--oro)" }}>temario detallado</a>, público en la web, ofrece el resumen y los objetivos de aprendizaje de cada vídeo. El catálogo académico completo, con la estructura de cada vídeo, se entrega a los colaboradores que lo solicitan.
            </P>
          )}
        </Seccion>

        {federacion ? (
          <Seccion n={++n} titulo="Estructura académica">
            <P>
              Cada vídeo cuenta con un resumen, unos objetivos de aprendizaje y una competencia principal, y cada capítulo con sus objetivos propios. Esta información está recogida en el catálogo académico completo, que se entrega a la federación para su valoración. El <a href={TEMARIO} style={{ color: "var(--oro)" }}>temario detallado público</a> ofrece un resumen de ella.
            </P>
            <Tabla cabecera={cabeceraCapitulos} filas={filasCapitulos} />
          </Seccion>
        ) : (
          <Seccion n={++n} titulo="Contenido por capítulos">
            <Tabla cabecera={cabeceraCapitulos} filas={filasCapitulos} />
          </Seccion>
        )}

        {federacion && (
          <Seccion n={++n} titulo="Reconocimiento de horas">
            <P>La federación decide si reconoce las horas del curso, con qué valor y bajo qué condiciones, conforme a su normativa de formación. Jorge Lorenzo no establece ni garantiza ningún reconocimiento.</P>
            <Lista
              items={[
                <><B>Qué se facilita:</B> el catálogo académico, con el programa, los objetivos de aprendizaje y la duración de cada vídeo.</>,
                <><B>Requisitos adicionales:</B> si la federación exige algo más, como un control de asistencia o una prueba, lo define y lo gestiona ella; se acuerda por escrito antes de comunicarlo a los miembros.</>,
                <><B>Comunicación:</B> el reconocimiento solo se menciona cuando la federación ha aprobado el texto por escrito.</>,
                <><B>Precio:</B> el reconocimiento no modifica el precio para los miembros ni la comisión.</>,
              ]}
            />
          </Seccion>
        )}

        <Seccion n={++n} titulo="Cómo funciona la colaboración">
          <P>
            {col.El} ofrece el curso a sus miembros con un código y un enlace propios. Los miembros acceden a un precio reducido y {col.el} recibe una comisión por cada venta realizada a través de su código o enlace.
          </P>
          <Tabla cabecera={["Concepto", "Importe", "Quién lo recibe"]} filas={condiciones} />
          <P>
            {federacion ? "La comisión se liquida trimestralmente. Las condiciones concretas se acuerdan con cada federación y se recogen en un acuerdo escrito." : "Las condiciones concretas de cada colaboración se acuerdan con cada colaborador y se recogen en un acuerdo escrito."}
          </P>
        </Seccion>

        <Seccion n={++n} titulo={`Qué recibe ${col.el}`}>
          <Lista
            items={
              federacion
                ? [
                    <><B>Código propio:</B> identifica las compras de sus miembros.</>,
                    <><B>Página propia:</B> con su logo, su presentación, las condiciones y dos lecciones completas de muestra.</>,
                    <><B>Catálogo académico completo:</B> para la valoración del curso.</>,
                    <><B>Contacto directo:</B> con Jorge Lorenzo, para resolver dudas y acordar las condiciones.</>,
                  ]
                : [
                    <><B>Código propio:</B> identifica las compras de sus miembros.</>,
                    <><B>Página propia:</B> con su logo, su presentación, las condiciones y dos lecciones completas de muestra.</>,
                    <><B>Catálogo académico:</B> contenidos, horas de vídeo y objetivos de aprendizaje de cada vídeo, para que {col.el} conozca el curso en detalle.</>,
                    <><B>Contacto directo:</B> con Jorge Lorenzo, para resolver dudas y acordar las condiciones.</>,
                  ]
            }
          />
        </Seccion>

        <Seccion n={++n} titulo="Cómo empezar">
          <ol style={{ paddingLeft: 22, display: "grid", gap: 10, margin: "0 0 20px" }}>
            {(federacion
              ? [
                  "Una reunión con la persona responsable de formación de la federación, para ver el catálogo y el reconocimiento de horas.",
                  "Se acuerdan las condiciones y se firma el acuerdo.",
                  "Se crean el código y la página propios de la federación.",
                  "La federación comunica la propuesta a sus miembros en tres envíos a lo largo de la temporada (10 de febrero, 17 de marzo y 2 de junio de 2027). Jorge Lorenzo prepara los textos.",
                ]
              : [
                  "Una conversación con Jorge Lorenzo para ver el curso y resolver las dudas.",
                  "Se acuerdan las condiciones de la colaboración y se firma el acuerdo.",
                  "Se crean el código y la página propios del colaborador.",
                  "El colaborador comunica la propuesta a sus miembros en tres envíos a lo largo de la temporada (10 de febrero, 17 de marzo y 2 de junio de 2027). Jorge Lorenzo prepara los textos.",
                ]
            ).map((paso) => <li key={paso}>{paso}</li>)}
          </ol>
          <p style={{ fontSize: 14 }}>
            Jorge Lorenzo · <Link href="/" style={{ color: "var(--oro)" }}>jorgelorenzo.coach</Link> · <a href={`mailto:${EMAIL}`} style={{ color: "var(--oro)" }}>{EMAIL}</a>
          </p>
        </Seccion>
      </div>
      <Footer />
    </>
  );
}
