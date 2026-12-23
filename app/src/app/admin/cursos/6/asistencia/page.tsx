import { seguimiento } from "@/lib/scouting-seguimiento";
import { requireAdmin } from "@/lib/admin-guard";
import { validarCambio } from "@/lib/asistencia-curso";
import { scouting as edicion } from "@/lib/scouting-edicion";
import PanelAsistencia from "../../PanelAsistencia";
import { revalidatePath } from "next/cache";

const ruta = `/admin/cursos/${edicion.cursoId}/asistencia`;
async function inscritos() {
  const { admin } = await requireAdmin();
  const { data } = await admin.from("compras").select("user_id").eq("curso_id", edicion.cursoId).throwOnError();
  return { admin, ids: [...new Set((data ?? []).map(row => String(row.user_id)))] };
}

async function cambiar(form: FormData) {
  "use server";
  const { admin, ids } = await inscritos();
  const cambio = validarCambio(edicion, ids, form);
  if (!cambio) return;
  const {user_id, leccion_id, accion} = cambio;
  const tabla = admin.from("scouting_asistencia");
  if (accion === "marcar") {
    await tabla.upsert({ user_id, leccion_id }).throwOnError();
  } else if (accion === "quitar") {
    await tabla.delete().match({ user_id, leccion_id }).throwOnError();
  }
  revalidatePath(ruta);
}

async function sincronizar(){
  "use server";
  const {admin,ids}=await inscritos();
  if(ids.length) await seguimiento(admin,ids,true);
  revalidatePath(ruta);
}

export default async function Asistencia() {
  const { admin, ids } = await inscritos();
  const { data: alumnos } = ids.length ? await admin.from("usuarios").select("id,nombre,apellido,email").in("id", ids).order("nombre").throwOnError() : { data: [] };
  const control=ids.length ? await seguimiento(admin,ids) : null;
  const filas = (alumnos ?? []).map(a => ({
    ...a,
    nombreCompleto: [a.nombre,a.apellido].filter(Boolean).join(" ") || a.email,
    sesiones: edicion.sesiones.map(({id}) => ({
      id, ...control?.estado(a.id,id)
    }))
  }));
  return <PanelAsistencia edicion={edicion} filas={filas} aviso={!!control?.avisos.length}
    sincronizar={sincronizar} cambiar={cambiar} />;
}
