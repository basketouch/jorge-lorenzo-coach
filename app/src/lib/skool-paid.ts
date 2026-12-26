export async function paidMember(email:string) {
  const secret=process.env.JORGE_LORENZO_COACH_CONTACT_EVENTS_SECRET?.trim();
  if(!secret) throw Error("Sin conexión a Hub");
  const res=await fetch("https://hub.basketouch.com/api/communications/skool-member",{
    method:"POST",headers:{Authorization:"Bearer "+secret,"Content-Type":"application/json"},
    body:JSON.stringify({email}),cache:"no-store",signal:AbortSignal.timeout(8000)
  });
  if(!res.ok) throw Error("Hub no disponible");
  return (await res.json()).paid===true;
}
