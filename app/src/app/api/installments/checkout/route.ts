import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase-server";
import { createAdminClient } from "@/lib/supabase-admin";
import { openingAccess } from "@/lib/course-opening";
import { LAB_PLAN, installmentsSalesEnabled, TERMS_VERSION } from "@/lib/course-installments/model";
import { planStore } from "@/lib/course-installments/store";
import { sandboxStripe, pilotPrices, startCheckout } from "@/lib/course-installments/stripe";

export async function POST(req:NextRequest) {
  if(!installmentsSalesEnabled())return NextResponse.json({error:"No disponible"},{status:404});
  // Same-origin consent post. No URL/amount/customer supplied from the browser.
  if(req.headers.get("origin")!==req.nextUrl.origin)return NextResponse.json({error:"Origen inválido"},{status:403});
  const form=await req.formData().catch(()=>null);
  if(form?.get("consent")!==TERMS_VERSION)return NextResponse.json({error:"Debes aceptar los dos cobros"},{status:400});
  const client=await createClient();
  const {data:{user}}=await client.auth.getUser();
  if(!user?.email||!user.email_confirmed_at)return NextResponse.redirect(new URL("/login?redirect=/cursos/laboratorio-2526/pago-en-dos",req.nextUrl.origin),303);
  try{
    const admin=createAdminClient();
    const {data:course,error}=await admin.from("cursos").select("id,slug,activo,en_venta,fecha_apertura,fecha_cierre,precio,web_precio").eq("id",LAB_PLAN.courseId).maybeSingle();
    if(error||!course||course.slug!==LAB_PLAN.slug||!course.activo||((course.web_precio??course.precio)!==LAB_PLAN.total)||
      (!course.en_venta&&(!course.fecha_apertura||Date.parse(course.fecha_apertura)>Date.now()))||
      (course.fecha_cierre&&Date.parse(course.fecha_cierre)<=Date.now()))return NextResponse.json({error:"Curso no disponible"},{status:409});
    const opening=await openingAccess(course.slug);
    if(!opening.allowed||opening.priority||("capacity" in opening&&opening.capacity))return NextResponse.json({error:"Oferta no disponible"},{status:409});
    const {data:existing,error:purchaseError}=await admin.from("compras").select("id").eq("user_id",user.id).eq("curso_id",course.id).limit(1);
    if(purchaseError||existing?.length)return NextResponse.json({error:"Ya tienes acceso o no se pudo comprobar"},{status:409});
    const store=planStore(),plan=await store.reserve(user.id);
    const url=await startCheckout(sandboxStripe(),store,plan,user.email,req.nextUrl.origin,pilotPrices());
    return NextResponse.redirect(url,303);
  }catch{return NextResponse.json({error:"No se pudo iniciar el pago. Revisa tu plan."},{status:409});}
}
