import { configuracion } from "@/lib/edicion-directos";
import { createClient } from "@/lib/supabase-server";
import { createAdminClient } from "@/lib/supabase-admin";
import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import MarcarCompletada from "./MarcarCompletada";
import VideoBunny from "./VideoBunny";
import SidebarModulos from "./SidebarModulos";
import { NavBarPlayer } from "@/components/NavBar";
import PlayerLayout from "./PlayerLayout";
import LiveSessionLobby from "./LiveSessionLobby";

export default async function PlayerLeccion({
  params,
}: {
  params: Promise<{ slug: string; leccionId: string }>;
}) {
  const { slug, leccionId } = await params;
  const supabase = await createClient();

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect(`/login?redirect=/ver/${slug}/${leccionId}`);

  // Se comprueba el derecho de acceso antes de renderizar los datos privados.
  const { data: curso } = await createAdminClient()
    .from("cursos")
    .select("id, titulo, activo, modulos(id, titulo, orden, lecciones_curso(id, titulo, orden, duracion, es_preview))")
    .eq("slug", slug)
    .single();

  if (!curso) notFound();

  // Aplanar primero para identificar la lección antes de verificar acceso
  const todasLecciones = curso.modulos
    ?.sort((a: { orden: number }, b: { orden: number }) => a.orden - b.orden)
    .flatMap((m: { lecciones_curso: { id: number; orden: number }[] }) =>
      m.lecciones_curso.sort((a, b) => a.orden - b.orden)
    ) ?? [];

  const idx = todasLecciones.findIndex((l: { id: number }) => l.id === parseInt(leccionId));
  const leccion = todasLecciones[idx] as unknown as { id: number; titulo: string; duracion?: string; es_preview: boolean } | undefined;
  if (!leccion) notFound();
  const moduloActual = curso.modulos?.find((modulo: { lecciones_curso: { id: number }[] }) =>
    modulo.lecciones_curso.some((lesson: { id: number }) => lesson.id === leccion.id)
  );

  const { data: acceso } = await supabase.rpc("tiene_acceso", { p_curso_id: curso.id });

  // Módulos con acceso individual
  let modulosAccesibles: number[] = [];
  let tieneAccesoModulo = false;

  if (!acceso && !(curso.activo && leccion.es_preview)) {
    const moduloDeLeccion = curso.modulos?.find((m: { lecciones_curso: { id: number }[] }) =>
      m.lecciones_curso.some((l) => l.id === parseInt(leccionId))
    );
    if (moduloDeLeccion) {
      const { data } = await supabase.rpc("tiene_acceso_modulo", { p_modulo_id: moduloDeLeccion.id });
      tieneAccesoModulo = !!data;
    }
    if (!tieneAccesoModulo) redirect(`/cursos/${slug}`);

    // Obtener todos los módulos accesibles individualmente para el sidebar
    const todosModulos = curso.modulos ?? [];
    const checks = await Promise.all(
      todosModulos.map(async (m: { id: number }) => {
        const { data } = await supabase.rpc("tiene_acceso_modulo", { p_modulo_id: m.id });
        return data ? m.id : null;
      })
    );
    modulosAccesibles = checks.filter((id): id is number => id !== null);
  }

  // Solo se consulta el ID de vídeo de la lección autorizada, nunca los
  // identificadores de otras lecciones o módulos.
  const { data: videoLeccion } = await createAdminClient()
    .from("lecciones_curso")
    .select("video_id")
    .eq("id", leccion.id)
    .maybeSingle();
  const videoId = videoLeccion?.video_id;
  const enGrupo=!!(videoId && acceso && (await configuracion(createAdminClient(),curso.id))?.lecciones.includes(leccion.id));
  const sidebarModulos = (curso.modulos ?? []).map((modulo: { id: number; titulo: string; orden: number; lecciones_curso: { id: number; titulo: string; orden: number }[] }) => ({
    id: modulo.id, titulo: modulo.titulo, orden: modulo.orden,
    lecciones_curso: modulo.lecciones_curso.map(lesson => ({
      id: lesson.id, titulo: lesson.titulo, orden: lesson.orden,
    })),
  }));

  const anterior = todasLecciones[idx - 1] as { id: number } | undefined;
  const siguiente = todasLecciones[idx + 1] as { id: number } | undefined;

  const { data: progreso } = await supabase
    .from("progreso")
    .select("completada")
    .eq("user_id", user.id)
    .eq("leccion_id", leccion.id)
    .single();

  // Visionado real (migración supabase_registro_visionado.sql). Consulta aparte: si la migración aún no está
  // aplicada, falla sin afectar a la marca de completada.
  const { data: visionado } = await supabase
    .from("progreso")
    .select("porcentaje_max")
    .eq("user_id", user.id)
    .eq("leccion_id", leccion.id)
    .maybeSingle();

  // Registrar visualización (en background, no bloquea el render)
  void createAdminClient()
    .from("visualizaciones")
    .insert({ user_id: user.id, leccion_id: leccion.id });

  // Progreso de todas las lecciones para el sidebar
  const { data: todoProgreso } = await supabase
    .from("progreso")
    .select("leccion_id, completada")
    .eq("user_id", user.id);

  const completadasIds = new Set(todoProgreso?.filter((p) => p.completada).map((p) => p.leccion_id) ?? []);

  // The feature flag means existing deployments never touch the new table until
  // the migration has been proven in a separate Supabase project.
  let directo: {
    fecha_inicio: string;
    duracion_minutos: number;
    acceso_previo_minutos: number;
    estado: "programada" | "en_directo" | "finalizada" | "cancelada";
  } | null = null;

  if (process.env.DAILY_CLASSROOM_ENABLED === "true") {
    const { data } = await createAdminClient()
      .from("lecciones_directo")
      .select("fecha_inicio, duracion_minutos, acceso_previo_minutos, estado")
      .eq("leccion_id", leccion.id)
      .maybeSingle();
    directo = data;
  }

  const inicioDirecto = directo ? new Date(directo.fecha_inicio).getTime() : NaN;
  const aperturaDirecto = directo ? inicioDirecto - directo.acceso_previo_minutos * 60_000 : NaN;
  const cierreDirecto = directo ? inicioDirecto + directo.duracion_minutos * 60_000 : NaN;
  // Esta página se renderiza en el servidor para cada visita: la disponibilidad
  // del aula debe calcularse con la hora de esa petición.
  // eslint-disable-next-line react-hooks/purity
  const ahora = Date.now();
  const aulaAbierta = !!directo
    && (directo.estado === "programada" || directo.estado === "en_directo")
    && ahora >= aperturaDirecto
    && ahora <= cierreDirecto;
  const directoPendiente = !!directo
    && (directo.estado === "programada" || directo.estado === "en_directo")
    && ahora < aperturaDirecto;
  const playerContent = (
    <>
      {aulaAbierta ? (
        <iframe
          title="Aula virtual en directo"
          src={`/aula/${leccion.id}`}
          style={{ display: "block", width: "100%", height: "100%", border: 0, background: "#111" }}
          allow="camera; microphone; fullscreen; display-capture"
          allowFullScreen
        />
      ) : directoPendiente ? (
        <LiveSessionLobby
          title={leccion.titulo}
          courseTitle={curso.titulo}
          moduleTitle={moduloActual?.titulo ?? "Sesión en directo"}
          startsAt={directo!.fecha_inicio}
          duration={directo!.duracion_minutos}
          earlyAccess={directo!.acceso_previo_minutos}
        />
      ) : videoId ? (
        <VideoBunny
          src={`https://iframe.mediadelivery.net/embed/${process.env.NEXT_PUBLIC_BUNNY_LIBRARY_ID}/${videoId}?autoplay=false&preload=true&responsive=true&primaryColor=c9a84c&muted=false&loop=false&captions=false`}
          leccionId={leccion.id}
          completada={!!progreso?.completada}
          grupo={enGrupo}
          archivo={(curso.id===6 || enGrupo) && acceso ? videoId : undefined}
          porcentajeInicial={curso.id===6 || enGrupo ? 0 : visionado?.porcentaje_max ?? 0}
        />
      ) : directo?.estado === "finalizada" ? (
        <div style={{ aspectRatio: "16/9", background: "var(--card)", display: "flex", alignItems: "center", justifyContent: "center", padding: 24, textAlign: "center" }}>
          <p style={{ color: "var(--texto-suave)" }}>La grabación estará disponible aquí cuando se publique en Bunny.</p>
        </div>
      ) : (
        <div style={{ aspectRatio: "16/9", background: "var(--card)", display: "flex", alignItems: "center", justifyContent: "center" }}>
          <p style={{ color: "var(--texto-suave)" }}>Vídeo próximamente</p>
        </div>
      )}
      <div className="player-info" style={aulaAbierta ? { display: "none" } : undefined}>
        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 16, flexWrap: "wrap", marginBottom: 24 }}>
          <div>
            <h2 style={{ fontSize: "clamp(18px, 3vw, 28px)", marginBottom: 4 }}>{leccion.titulo}</h2>
            {leccion.duracion && <p style={{ fontSize: 13, color: "var(--texto-suave)" }}>{leccion.duracion}</p>}
          </div>
          <MarcarCompletada leccionId={leccion.id} completada={!!progreso?.completada} siguienteId={siguiente?.id} slug={slug} />
        </div>
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
          {anterior && <Link href={`/ver/${slug}/${anterior.id}`} className="btn-secondary" style={{ fontSize: 13 }}>← Anterior</Link>}
          {siguiente && <Link href={`/ver/${slug}/${siguiente.id}`} className="btn-primary" style={{ fontSize: 13 }}>Siguiente →</Link>}
        </div>
      </div>
    </>
  );

  return (
    <PlayerLayout
      header={<NavBarPlayer slug={slug} cursoTitulo={curso.titulo} />}
      sidebar={
        <SidebarModulos
          modulos={sidebarModulos}
          slug={slug}
          leccionActivaId={leccion.id}
          completadasIds={[...completadasIds]}
          cursoTitulo={curso.titulo}
          modulosAccesibles={modulosAccesibles.length > 0 ? modulosAccesibles : undefined}
        />
      }
      player={playerContent}
      isLive={aulaAbierta}
    />
  );
}
