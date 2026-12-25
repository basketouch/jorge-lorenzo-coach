import {uploadFolder} from "@/lib/bunny-catalog";
import {requireAdmin} from "@/lib/admin-guard";
import {beginUpload,checkVideo,uuid} from "@/lib/bunny-upload";

export async function POST(request:Request) {
  if (request.headers.get("origin")!==new URL(request.url).origin ||
      request.headers.get("content-type")?.split(";")[0]!=="application/json")
    return Response.json({error:"Petición no válida."},{status:403});
  const {user,admin}=await requireAdmin();
  const body=await request.json().catch(()=>null);
  try {
    if (body?.action==="create" && ["library","lesson","scouting-example"].includes(body.purpose)
      && typeof body.title==="string" && body.title.trim() && body.title.length<=150) {
      let folder=body.collectionId;
      if(body.courseId!==undefined){
        if(!/^[1-9][0-9]*$/.test(body.courseId)||folder||body.purpose==="scouting-example")
          return Response.json({error:"Destino de curso no válido."},{status:400});
        try{folder=await uploadFolder(admin,Number(body.courseId))}
        catch{return Response.json({error:"No se pudo confirmar la carpeta del curso. Sincroniza la biblioteca e inténtalo de nuevo."},{status:409})}
      }
      return Response.json(await beginUpload(body.title.trim(),body.purpose,user.id,folder),{headers:{"Cache-Control":"no-store"}});
    }
    if (["status","publish"].includes(body?.action) && typeof body.id==="string" && uuid.test(body.id)) {
      const result=await checkVideo(body.id);
      if (body.action==="publish") {
        if (!result.ready || result.purpose!=="scouting-example")
          return Response.json({error:"El vídeo de campaña aún no está listo."},{status:409});
        const {data:course}=await admin.from("cursos").select("activo").eq("id",6).single().throwOnError();
        if (!course.activo) return Response.json({error:"La ficha del curso sigue inactiva. Puedes usar la vista privada."},{status:409});
        await admin.from("bunny_uploads").update({published_at:new Date().toISOString()})
          .eq("video_id",result.id).eq("purpose","scouting-example").throwOnError();
      }
      return Response.json(result);
    }
    return Response.json({error:"Comprueba el título y el destino."},{status:400});
  } catch {
    return Response.json({error:"No se pudo completar la operación con Bunny. Vuelve a intentarlo."},{status:502});
  }
}
