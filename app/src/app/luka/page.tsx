import "./luka.css";

const title = "Luka Dončić con 13 años | Jorge Lorenzo Coach";
const description = "Analiza a Luka con 13 años, prueba un dos contra dos y conoce la comunidad de entrenadores de Jorge Lorenzo.";
const images = ["https://www.jorgelorenzo.coach/luka/portada.jpg"];
export const metadata = {
  title, description,
  openGraph: {title, description, images},
  twitter: {card: "summary_large_image", title, description, images},
};

export default function LukaPage() {
  return (


<main className="jl-luka">
<header><a className="brand" href="https://www.jorgelorenzo.coach/">Jorge <span>Lorenzo</span></a><a href="#comunidad">Comunidad ↓</a></header>
<section className="luka-hero">
<div><small>Antes de ser estrellas　 /　 01</small>
<h1>Luka Dončić<br/><span>con 13 años</span></h1>
<p>En 2013 subí estas jugadas de la Minicopa. Hoy te propongo verlas como entrenador. Para el vídeo antes del último bote. ¿Pasas o sigues?</p>
<a className="gold" href="#comunidad">Conocer la comunidad ↓</a>
<div className="fine"><a href="#scouting">Ver una muestra de scouting ↓</a></div></div>
<div><iframe className="jl-player" title="Luka Dončić en la Minicopa 2013 · Vídeo original" src="https://www.youtube-nocookie.com/embed/mIHUirZkjhI?playsinline=1" referrerPolicy="strict-origin-when-cross-origin" allow="encrypted-media; picture-in-picture; fullscreen" allowFullScreen></iframe>
<div className="caption"><a href="https://www.youtube.com/watch?v=mIHUirZkjhI" target="_blank" rel="noopener noreferrer">Abrir en YouTube ↗</a><span>Vitoria · 2013 · 08:01</span></div></div>
</section>
<section className="lesson"><div><small>Lectura de juego</small><h2>Tres pausas para<br/> mirar la defensa</h2><p>Elige una posesión y prueba estas preguntas con tu equipo antes de ver el desenlace.</p></div>
<div>
<details><summary><span>01</span> Antes de recibir</summary><p>Congela el pase en el aire. ¿Desde dónde llega el defensor? Elige por qué lado saldrías y vuelve a mirar la recepción.</p></details>
<details><summary><span>02</span> Al cambiar de ritmo</summary><p>Sigue los pies del defensor durante dos botes. ¿Cuándo cambia la distancia entre los dos? Repite la acción mirando ahora al atacante.</p></details>
<details><summary><span>03</span> Cuando llega la ayuda</summary><p>Localiza al defensor de la esquina. ¿Se compromete o solo amaga? Decide si pasarías antes de ver qué hace Luka. ¿Qué señal has utilizado?</p></details>
</div></section>
<section className="jl-preview" id="scouting">
<div><small>El Laboratorio del Entrenador · 2025/26</small>
<h2>Puntos clave del scouting</h2>
<p>Después de mirar a Luka, cambia el foco. Si mañana te enfrentaras a su equipo, ¿qué dos detalles enseñarías a tus jugadores? En esta muestra del Laboratorio te cuento cómo preparo el scouting.</p>
<a href="#comunidad">Conocer la comunidad ↓</a></div>
<div><iframe className="jl-player" title="Puntos clave del scouting · Muestra del Laboratorio del Entrenador" loading="lazy" src="https://player.vimeo.com/video/1190934536?color=c9a84c&amp;byline=0&amp;portrait=0&amp;title=0&amp;dnt=1" allow="fullscreen; picture-in-picture" allowFullScreen></iframe>
<div className="caption"><a href="https://www.jorgelorenzo.coach/cursos/laboratorio-2526">Ver el Laboratorio ↗</a></div></div>
</section>
<section className="jl-club" id="comunidad">
<div><small>Comunidad de entrenadores</small>
<h2>¿Cómo lo entrenarías con tu equipo?</h2>
<p>Imagina que tus jugadores sueltan el balón en cuanto el defensor amaga con ayudar. ¿Qué cambiarías en la tarea para que aprendan a esperar?</p>
<p>Trae esa pregunta a la comunidad. Cuéntanos a qué categoría entrenas y qué has probado. Allí podrás contrastar tus ideas con otros entrenadores y plantearme tus dudas.</p>
<a className="gold" href="https://www.jorgelorenzo.coach/#niveles">Ver planes de la comunidad ↗</a></div>
<div className="jl-week"><small>Una semana en la comunidad</small>
<dl><dt>Martes</dt><dd>Un ejercicio explicado para llevar a pista.</dd>
<dt>Jueves</dt><dd>Un sistema ofensivo o defensivo para estudiar con tu equipo.</dd>
<dt>Sábado</dt><dd>Una jugada para la salida de un tiempo muerto.</dd></dl>
<a href="https://www.jorgelorenzo.coach/comunidad">Explorar ejemplos de contenido ↗</a></div>
</section>
<section className="drill" id="ejercicio"><div><small>Del vídeo a la pista　 /　 8 min</small><h2>¿Pasas o sigues?</h2>
<p>Juega un dos contra dos. Dale medio paso de ventaja al atacante y deja que el defensor de la esquina decida si ayuda. Al terminar, pregunta a ambos qué han visto.</p>
<a href="/luka/ficha.pdf" download="Jorge-Lorenzo-Luka-2x2.pdf">Descargar ficha gratuita · PDF ↓</a></div>
<div className="times"><div><strong>0–2′</strong> Juego libre</div><div><strong>2–6′</strong> Rotaciones y preguntas</div><div><strong>6–8′</strong> Salida en igualdad</div></div></section>
<section className="jl-signature"><h2>Jorge Lorenzo</h2><p>Como entrenador ayudante de la selección española viví el Mundial de 2019 y el Eurobasket de 2022 desde el banquillo. En la comunidad comparto lo que aprendí en esas competiciones y cómo llevarlo a tu pista.</p>
<a href="https://www.jorgelorenzo.coach/newsletter">¿Prefieres leerme por correo? Suscríbete a la newsletter ↗</a></section>
<footer><a href="https://www.jorgelorenzo.coach/">jorgelorenzo.coach</a><a href="https://www.jorgelorenzo.coach/privacidad">Privacidad</a></footer>
</main>);
}
