"use server";
import {requireAdmin} from "@/lib/admin-guard";
import {changeFolder} from "@/lib/bunny-catalog";

export async function saveFolder(action:string,id:string,value:string,previous:string){
  await requireAdmin();
  if(![action,id,value,previous].every(x=>typeof x==="string"))return false;
  try{return await changeFolder(action,id,value,previous)}catch{return false}
}

export async function lessonVideos(){
  const {admin}=await requireAdmin();
  const {catalog}=await import("@/lib/bunny-catalog");
  const {videos,folders,library}=await catalog(admin);
  return videos.filter(v=>v.ready).map(v=>({id:v.id,title:v.title,
    folder:folders.find(f=>f.guid===v.folder)?.name||"Sin carpeta",
    url:"https://iframe.mediadelivery.net/embed/"+library+"/"+v.id+"?autoplay=false"}));
}
