"use server";
import {requireAdmin} from "@/lib/admin-guard";
import {changeFolder} from "@/lib/bunny-catalog";

export async function saveFolder(action:string,id:string,value:string,previous:string){
  await requireAdmin();
  if(![action,id,value,previous].every(x=>typeof x==="string"))return false;
  try{return await changeFolder(action,id,value,previous)}catch{return false}
}
