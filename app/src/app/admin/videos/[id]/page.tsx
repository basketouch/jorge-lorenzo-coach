import {requireAdmin} from "@/lib/admin-guard";
import {list} from "@/lib/bunny-catalog";
import {isBunnyPlayable,streamConfig,uuid} from "@/lib/bunny-upload";
import {notFound} from "next/navigation";

export default async function Review({params}:{params:Promise<{id:string}>}){
  await requireAdmin();
  const {id}=await params;
  if(!uuid.test(id))notFound();
  type Clip=Parameters<typeof isBunnyPlayable>[0]&{guid:string;title:string};
  const video=(await list<Clip>("videos")).find(v=>v.guid===id);
  if(!video||!isBunnyPlayable(video))notFound();
  return <section style={{maxWidth:960,margin:"auto"}}>
    <a href="/admin/videos">← Biblioteca</a>
    <h1 style={{fontSize:26,marginBlock:20}}>Vista privada · {video.title}</h1>
    <iframe title={video.title} allowFullScreen style={{width:"100%",aspectRatio:"16 / 9",border:0}}
      src={"https://iframe.mediadelivery.net/embed/"+streamConfig().library+"/"+id+"?autoplay=false"}/>
    <p>Solo para administración. Esta vista no publica el vídeo.</p>
  </section>;
}
