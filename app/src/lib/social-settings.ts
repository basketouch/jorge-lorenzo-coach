export const limits={title:65,subtitle:40,footer:44,description:200};
export const initial={title:"",subtitle:"",footer:"",description:"",x:50,y:50,zoom:100};
export type Settings=typeof initial;
export function parseSettings(raw:string){
 const obj=JSON.parse(raw);
 const result={...initial};
 for(const k of Object.keys(limits) as Array<keyof typeof limits>){
  if(typeof obj[k]!=="string"||obj[k].length>limits[k])throw Error();
  result[k]=obj[k].trim().replace(/\s+/g," ");
 }
 for(const k of ["x","y","zoom"] as const){
  if(!Number.isInteger(obj[k])||obj[k]<(k==="zoom"?100:0)||obj[k]>(k==="zoom"?250:100))throw Error();
  result[k]=obj[k];
 }
 return result;
}
