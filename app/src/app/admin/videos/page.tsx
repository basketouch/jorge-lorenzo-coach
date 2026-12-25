import {requireAdmin} from "@/lib/admin-guard";
import {analysisVideoId} from "@/lib/analysis-video";
import BunnyUpload from "./BunnyUpload";
import Library from "./Library";

export default async function Videos(){
  const {admin}=await requireAdmin();
  const {data}=await admin.from("bunny_uploads").select("title,video_id,purpose,ready_at,published_at,library_id")
    .eq("library_id",process.env.NEXT_PUBLIC_BUNNY_LIBRARY_ID||"").order("created_at",{ascending:false}).limit(50).throwOnError();
  return <div style={{maxWidth:820,margin:"auto"}}>
    <h1>Vídeos</h1>
    <p style={{marginBlock:12}}>Sube un archivo a Bunny o selecciona la campaña de Scouting. Para vincular una grabación a una lección, puedes subirla directamente desde Contenido.</p>
    <BunnyUpload/>
    <h2 style={{marginTop:30}}>Últimas subidas desde la web</h2>
    {!data.length&&<p>Aquí verás los vídeos que subas desde el administrador.</p>}
    <Library videos={data} live={await analysisVideoId()}/>
  </div>;
}
