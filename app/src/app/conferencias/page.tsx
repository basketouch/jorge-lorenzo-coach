import Link from "next/link";
import Image from "next/image";
import Footer from "@/components/Footer";
import css from "./page.module.css";

export const metadata = {
  title: "Conferencias y mentorías | Jorge Lorenzo",
  description: "Liderazgo y gestión de equipos para empresas y universidades. Conferencias, mentorías y asesoramiento tecnológico con Jorge Lorenzo.",
};

const services = [
  ["Conferencias y talleres", "¿Cómo comunicas a alguien que tendrá menos protagonismo? Trabajamos decisiones reales de la selección con tu equipo o tus alumnos, en persona o por videollamada.", "Proponer una charla", "Me gustaría organizar una sesión para…\nCiudad o modalidad online…\nFecha y público previsto…"],
  ["Mentoría para responsables de equipo", "Trae una conversación difícil o una decisión sobre tu equipo. En una sesión online revisamos tus opciones y preparamos el siguiente paso.", "Consultar disponibilidad", "Me gustaría trabajar contigo esta situación…"],
  ["Asesoramiento para empresas", "Acompaño a empresas y equipos directivos en la mejora de sus procesos de trabajo, la gestión del talento y la toma de decisiones. Combino mi experiencia en el deporte de alto rendimiento con el desarrollo de soluciones tecnológicas propias, la automatización y la aplicación estratégica de la inteligencia artificial.", "Cuéntame tu proyecto", "En nuestra empresa dedicamos demasiado tiempo a…"],
];

export default function Conferencias() {
  return <><nav className={css.compact} aria-label="Navegación de conferencias"><Link href="/" className="nav-logo">Jorge <span>Lorenzo</span></Link><a href="#contacto" className="nav-cta">Contacto</a></nav><main className={css.page}>
    <header className={css.hero}>
      <div>
        <p className={css.label}>Jorge Lorenzo</p>
        <h1>Del vestuario<br/><span>a la empresa</span></h1>
        <p>Durante siete temporadas fui ayudante de Sergio Scariolo en la selección española de baloncesto. Ganamos el Mundial de 2019 y el EuroBasket de 2022.</p>
        <a className={`btn-primary ${css.button}`} href="#contacto">Contactar conmigo</a>
      </div>
      <figure><Image priority width={1440} height={959} src="/fotos/clinic-fiba.webp" sizes="(max-width:760px) 100vw, 560px" alt="Jorge Lorenzo en el clínic de FIBA en China" /><figcaption><strong>Clínic FIBA en China</strong> · Más de 600 entrenadores</figcaption></figure>
    </header>
    <div className={css.seleccion} role="group" aria-label="Con la selección española de baloncesto">
      <Image src="/fotos/seleccion-ricky.webp" width={1400} height={790} sizes="(max-width:1180px) 33vw, 364px" alt="Conversación con Ricky Rubio en un entrenamiento" />
      <Image src="/fotos/seleccion-scariolo.webp" width={1400} height={790} sizes="(max-width:1180px) 33vw, 364px" alt="Con Sergio Scariolo tras ganar el EuroBasket de 2022" />
      <Image src="/fotos/seleccion-pau.webp" width={1400} height={790} sizes="(max-width:1180px) 33vw, 364px" alt="Saludo a Pau Gasol en la pista" />
</div>
    <section id="contacto">
      <h2>¿Cómo podemos trabajar juntos?</h2>
      {services.map(([title,copy,action,body])=><article key={title}>
        <h3>{title}</h3><p>{copy}</p>
        <a href={`mailto:info@jorgelorenzo.coach?subject=${encodeURIComponent(title)}&body=${encodeURIComponent("Hola, Jorge.\n\n"+body)}`}>{action} ↗</a>
      </article>)}
    </section>
    <div className={css.eventos}>
      <figure><a href="https://www.laliga.com/noticias/laliga-y-sportboost-a-traves-de-meet-laliga-organizan-la-primera-jornada-de-ia-aplicada-al-deporte" target="_blank" rel="noopener noreferrer"><Image src="/fotos/laliga.webp" width={900} height={600} alt="Público y ponentes en Meet LaLiga" /></a><figcaption><a href="https://www.laliga.com/noticias/laliga-y-sportboost-a-traves-de-meet-laliga-organizan-la-primera-jornada-de-ia-aplicada-al-deporte" target="_blank" rel="noopener noreferrer">Meet LaLiga ↗</a></figcaption></figure>
      <figure><a href="https://x.com/basketouch/status/1461391949362049026/photo/2" target="_blank" rel="noopener noreferrer"><Image src="/fotos/europea.webp" width={900} height={675} alt="Jorge Lorenzo explicando el trabajo de la selección en el aula" /></a><figcaption><a href="https://x.com/basketouch/status/1461391949362049026/photo/2" target="_blank" rel="noopener noreferrer">Universidad Europea ↗</a></figcaption></figure>
      <figure><a href="https://lnkd.in/p/eqBgpsdM" target="_blank" rel="noopener noreferrer"><Image width={1100} height={825} src="/fotos/etsii-upm.webp" alt="Jorge Lorenzo en la charla sobre liderazgo y gestión de equipos en la Escuela Técnica Superior de Ingenieros Industriales de la UPM" /></a><figcaption><a href="https://lnkd.in/p/eqBgpsdM" target="_blank" rel="noopener noreferrer">ETSII · UPM ↗</a></figcaption></figure>
      <figure><a href="https://www.linkedin.com/posts/politaezcnicanebrija-universidadnebrija-sporttech-ugcPost-7462484107369971712-xhzn/?utm_source=share&amp;utm_medium=member_desktop&amp;rcm=ACoAAAO2TicBgxtgaCMe9VT9fjA4DGRghmNqlIs" target="_blank" rel="noopener noreferrer" aria-label="Ver el vídeo de la Universidad Nebrija en LinkedIn"><Image src="/fotos/nebrija.webp" width={1040} height={660} sizes="(max-width:600px) 80vw, (max-width:900px) 50vw, 270px" alt="Jorge Lorenzo ante los alumnos de la Universidad Nebrija en Sport-Tech Labs" /></a><figcaption><a href="https://www.linkedin.com/posts/politaezcnicanebrija-universidadnebrija-sporttech-ugcPost-7462484107369971712-xhzn/?utm_source=share&amp;utm_medium=member_desktop&amp;rcm=ACoAAAO2TicBgxtgaCMe9VT9fjA4DGRghmNqlIs" target="_blank" rel="noopener noreferrer">Universidad Nebrija ↗</a></figcaption></figure>
    </div><section className={css.reflexiones}>
      <h2>Reflexiones de estudiantes de la ETSII de la UPM</h2>
      <div>
        <blockquote>«Lo que más me quedó fue su insistencia en que la confianza no se declara, se gana.»</blockquote>
        <blockquote>«En un equipo de alto rendimiento, el estándar no puede cambiar según el humor del líder o el resultado del último partido.»</blockquote>
      </div>
    </section><aside><p>Fundé <a href="https://basketouch.com/">Basketouch</a>, donde desarrollamos DrawSports y CutSports para entrenadores. He impartido formación en China y en universidades españolas.</p></aside>
  </main><Footer showRefunds={false} /></>;
}
