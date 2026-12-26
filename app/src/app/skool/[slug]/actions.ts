"use server";

import {createHmac,randomInt,randomUUID} from "node:crypto";
import {cookies,headers} from "next/headers";
import {redirect} from "next/navigation";
import {after} from "next/server";
import {createAdminClient} from "@/lib/supabase-admin";
import {paidMember} from "@/lib/skool-paid";
import {sendEmail} from "@/lib/send-email";

function digest(value:string) {
  const secret=process.env.JORGE_LORENZO_COACH_CONTACT_EVENTS_SECRET?.trim();
  if(!secret) throw Error("Falta configuración de Comunidad");
  return createHmac("sha256",secret).update("skool-v1:"+value).digest("hex");
}
const cookieOptions={secure:true,httpOnly:true,sameSite:"lax" as const,path:"/"};
const valid=(s:string)=>s.length<=150 && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(s);

export async function requestCode(slug:string,form:FormData) {
  if(!valid(slug)) return;
  const email=String(form.get("email")||"").trim().toLowerCase();
  if(email.length>254||!/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email)) redirect("/skool/"+slug+"?estado=email");
  const h=await headers();
  const ip=(h.get("x-vercel-forwarded-for")||h.get("x-real-ip")||"local").split(",")[0];
  const id=randomUUID(),code=String(randomInt(100000,1000000));
  const db=createAdminClient();
  const {data,error}=await db.rpc("start_skool_check",{p_slug:slug,p_id:id,p_email:email,p_origin:digest(ip),p_proof:digest(id+":"+code)});
  if(error) redirect("/skool/"+slug+"?estado=error");
  const jar=await cookies();
  if(data===true) {
    jar.set("skcheck_"+slug,id,{...cookieOptions,maxAge:600});
    // Respond identically for all addresses. No newsletter registration or marketing delivery.
    after(async()=>{
      try {
        if(!await paidMember(email)) return;
        await sendEmail({to:email,tipo:"acceso_manual",subject:"Código de acceso a la Comunidad · Jorge Lorenzo",
          html:"<p>Tu código para verificar el acceso anticipado es</p><h2>"+code+"</h2><p>Caduca en 10 minutos. No lo compartas. Si no lo has solicitado, ignora este mensaje.</p>",
          idempotencyKey:"skool-"+id});
      } catch {console.error("No se pudo completar la verificación de Comunidad");}
    });
  }
  redirect("/skool/"+slug+"?estado=codigo");
}

export async function verifyCode(slug:string,form:FormData) {
  if(!valid(slug)) return;
  const jar=await cookies(),id=jar.get("skcheck_"+slug)?.value;
  const code=String(form.get("code")||"").trim();
  const retry="/skool/"+slug+"?estado=invalido";
  if(!id||!/^\d{6}$/.test(code)||!/^[a-f0-9-]{36}$/.test(id))redirect(retry);
  const db=createAdminClient();
  const {data:check}=await db.from("skool_checks").select("email").eq("id",id).eq("slug",slug).eq("used",false).maybeSingle();
  if(!check||!await paidMember(check.email).catch(()=>false))redirect(retry);
  const {data:token,error}=await db.rpc("finish_skool_check",{p_id:id,p_slug:slug,p_email:check.email,p_proof:digest(id+":"+code)});
  if(error||!token) redirect(retry);
  jar.delete("skcheck_"+slug);
  jar.set("inv_"+slug,token,{...cookieOptions,maxAge:86400});
  redirect("/cursos/"+slug+"?utm_source=skool&utm_medium=community&utm_campaign=lanzamiento-prioridad-"+slug);
}
