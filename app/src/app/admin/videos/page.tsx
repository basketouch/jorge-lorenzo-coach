import {requireAdmin} from "@/lib/admin-guard";
import {catalog} from "@/lib/bunny-catalog";
import Library from "./Library";
import BunnyUpload from "./BunnyUpload";

export default async function Videos(){
  const {admin}=await requireAdmin();
  const data=await catalog(admin).catch(()=>null);
  return <div style={{maxWidth:1140,margin:"auto"}}>
    {data?<Library data={data}/>:<>
      <h1>Vídeos</h1>
      <p role="alert">No se pudo cargar el catálogo completo. Las carpetas siguen intactas.</p>
      <a href="/admin/videos">Volver a consultar Bunny</a>
      <BunnyUpload/>
    </>}
  </div>;
}
