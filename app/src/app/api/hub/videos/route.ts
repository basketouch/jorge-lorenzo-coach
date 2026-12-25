import {list} from "@/lib/bunny-catalog";
import {isBunnyPlayable} from "@/lib/bunny-upload";

export const dynamic="force-dynamic";
export async function GET(request:Request){
  const key=process.env.JORGE_LORENZO_COACH_CONTACT_EVENTS_SECRET?.trim();
  if(!key||request.headers.get("authorization")!=="Bearer "+key)return new Response(null,{status:403});
  type Clip=Parameters<typeof isBunnyPlayable>[0]&{guid:string;title:string;collectionId:string};
  const [folders,clips]=await Promise.all([list<{guid:string;name:string}>("collections"),list<Clip>("videos")]);
  return Response.json(clips.filter(isBunnyPlayable).map(v=>({
    id:v.guid,title:v.title,seconds:v.length,folder:folders.find(f=>f.guid===v.collectionId)?.name||"Sin carpeta"
  })),{headers:{"Cache-Control":"private, no-store"}});
}
