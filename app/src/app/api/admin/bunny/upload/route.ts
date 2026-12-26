import {isVideoOwner,queueVideo,validateRequest,videoDestinations} from "@/lib/bunny-hub";
import {uploadFolder} from "@/lib/bunny-catalog";
import {requireAdmin} from "@/lib/admin-guard";
import {beginUpload,checkVideo,uuid} from "@/lib/bunny-upload";

export async function POST(request:Request) {
  if (request.headers.get("origin")!==new URL(request.url).origin ||
      request.headers.get("content-type")?.split(";")[0]!=="application/json")
    return Response.json({error:"Petición no válida."},{status:403});
  const {user,admin}=await requireAdmin();
  const body=await request.json().catch(()=>null);
  if(body?.hub || ["destinations","link","history"].includes(body?.action)){
    if(!isVideoOwner(user))return Response.json({error:"Solo el propietario puede vincular con Hub."},{status:403});
    try{
      if(body.action==="destinations")return Response.json(await videoDestinations(),{headers:{"Cache-Control":"no-store"}});
      if(body.action==="history"&&typeof body.id==="string"&&uuid.test(body.id)){
        const {data}=await admin.from("bunny_hub_requests").select("id,state,created_at")
          .eq("video_id",body.id).order("created_at",{ascending:false}).limit(1).maybeSingle().throwOnError();
        return Response.json({latest:data});
      }
      if(body.action==="link"&&typeof body.id==="string"&&uuid.test(body.id)){
        const job=await validateRequest(body.hub);
        await queueVideo(body.id,job);
        return Response.json({queued:true});
      }
      if(body.action!=="create"||body.purpose==="scouting-example")throw Error();
    }catch{return Response.json({error:"No se pudo confirmar la selección. Revisa Hub y la dirección pública."},{status:409})}
  }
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
      const job=body.hub?await validateRequest(body.hub).catch(()=>null):null;
      if(body.hub&&!job)return Response.json({error:"Revisa los destinos de Hub y la dirección pública antes de subir."},{status:409});
      const upload=await beginUpload(body.title.trim(),job?.analysis?"scouting-example":body.purpose,user.id,folder);
      if(job)await queueVideo(upload.id,job,true);
      return Response.json({...upload,analysis:!!job?.analysis},{headers:{"Cache-Control":"no-store"}});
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
