export async function videoAction(action:string,params:Record<string,unknown>) {
  const response=await fetch("/api/admin/bunny/upload",{method:"POST",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({action,...params}),redirect:"error"});
  const data=await response.json();
  if (!response.ok) throw Error(data.error || "No se pudo acceder a Bunny.");
  return data;
}
