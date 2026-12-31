import sharp from "sharp";
import {previewCourse, shareMetadata} from "@/lib/course-share";
import {courseCard, cardDefaults} from "@/lib/course-card";
import {initial,parseSettings} from "@/lib/social-settings";
import {createAdminClient} from "@/lib/supabase-admin";

export const dynamic="force-dynamic";
type Context={params:Promise<{id:string}>};
const json=(body:unknown,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
async function handle(req:Request,{params}:Context){
  const id=Number((await params).id);
  const course=Number.isSafeInteger(id)&&id>0?await previewCourse(id):null;
  if(!course)return json("Curso no encontrado",404);
  const saved=course.social;
  if(req.method==="GET"){
    if(!new URL(req.url).searchParams.has("config"))return courseCard(course,true);
    const defaults=cardDefaults(course);
    return json({settings:saved?.settings||initial,revision:saved?.revision||"",hasPhoto:!!saved?.photo,
      linkTitle:shareMetadata({...course,social:null}).openGraph?.title,defaults:{title:defaults.lines.join(" "),subtitle:defaults.subtitle,footer:defaults.footer,
        description:shareMetadata(course).description}});
  }
  if(req.headers.get("origin")!==new URL(req.url).origin)return json("Origen incorrecto",403);
  const body=await req.formData();
  const conflict=()=>json("La tarjeta ha cambiado. Recarga la página antes de editar.",409);
  if(body.get("revision")!==(saved?.revision||""))return conflict();
  const reset=body.get("reset")==="1";
  let settings,photo=body.get("remove")==="1"?null:saved?.photo||null;
  try{
    settings=reset?initial:parseSettings(String(body.get("settings")));
    const file=body.get("file");
    if(!reset&&file instanceof File){
      if(file.size>4194304)throw Error();
      const img=sharp(Buffer.from(await file.arrayBuffer()),{limitInputPixels:40000000});
      if(!["png","jpeg","webp"].includes((await img.metadata()).format||""))throw Error();
      photo=(await img.rotate().resize(1500,1500,{fit:"inside",withoutEnlargement:true})
        .jpeg({quality:86}).toBuffer()).toString("base64");
    }
  }catch{return json("Revisa los textos y la imagen. Admite JPG, PNG o WebP de hasta 4 MB y 40 MP.",400)}
  const revision=crypto.randomUUID();
  const social=reset?null:{settings,photo,revision};
  const image=await courseCard({...course,social},true);
  if(req.method==="POST")return image;
  const table=createAdminClient().from("course_social_cards");
  if(saved||social){
    const query=!social?table.delete():saved?table.update(social):table.insert({course_id:id,...social});
    const result=await (saved?query.eq("course_id",id).eq("revision",saved.revision):query).select("revision");
    if(result.error&&result.error.code!=="23505")return json("No se pudo guardar la tarjeta",500);
    if(!result.data?.length)return conflict();
  }
  return json({settings,revision:social?.revision||"",hasPhoto:!!social?.photo});
}
export {handle as GET,handle as POST,handle as PUT};
