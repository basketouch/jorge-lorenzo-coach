import {NextResponse} from "next/server";
import {createAdminClient} from "@/lib/supabase-admin";
export async function GET(req:Request){
  const url=new URL(req.url);
  const token=url.searchParams.get("id")||"";
  if(!/^[a-f0-9-]{36}$/.test(token))return new Response(null,{status:404});
  const {data}=await createAdminClient().from("course_invitations").select("slug").eq("token",token).maybeSingle();
  if(!data)return new Response(null,{status:404});
  const dest=new URL("https://www.jorgelorenzo.coach/cursos/"+data.slug);
  for(const [key,value] of url.searchParams)if(/^utm_[a-z]+$/.test(key))dest.searchParams.set(key,value);
  const res=NextResponse.redirect(dest,303);
  res.cookies.set("inv_"+data.slug,token,{httpOnly:true,secure:true,sameSite:"lax",path:"/",maxAge:86400});
  res.headers.set("Cache-Control","private, no-store");
  res.headers.set("Referrer-Policy","no-referrer");
  return res;
}
