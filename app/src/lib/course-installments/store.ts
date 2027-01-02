import { createAdminClient } from "@/lib/supabase-admin";
import { LAB_PLAN, TERMS_VERSION, installmentsSchemaReady, type Plan } from "./model";

export type Store = {
  get(id: string): Promise<Plan | null>;
  byUser(user: string): Promise<Plan | null>;
  by(field: "checkout_id"|"first_intent_id"|"invoice_id"|"second_intent_id", value: string): Promise<Plan|null>;
  reserve(user: string): Promise<Plan>;
  hasOrdinaryPurchase?(user:string):Promise<boolean>;
  patch(id: string, updates: Partial<Plan>, expected?: Partial<Plan>): Promise<Plan | null>;
};
export function planStore(): Store {
  const db = createAdminClient();
  const table = () => db.from("course_installment_plans");
  async function by(field: string, value: string) {
    const { data,error } = await table().select("*").eq(field,value).maybeSingle();
    if(error) throw new Error("No se pudo consultar el plan");
    return data as Plan|null;
  }
  return {
    get:id=>by("id",id), byUser:user=>by("user_id",user),
    by,
    async hasOrdinaryPurchase(user) {
      const {data,error}=await db.from("compras").select("id").eq("user_id",user).eq("curso_id",LAB_PLAN.courseId).limit(1);
      if(error)throw new Error("No se pudo verificar compra independiente");
      return !!data?.length;
    },
    async reserve(user) {
      // Ignore conflicts, then return the canonical reservation; simultaneous clicks share one plan.
      const {error} = await table().upsert({user_id:user,course_id:LAB_PLAN.courseId,terms_version:TERMS_VERSION},
        {onConflict:"user_id,course_id",ignoreDuplicates:true});
      if(error) throw new Error("No se pudo reservar el plan");
      const plan=await by("user_id",user);
      if(!plan) throw new Error("Reserva no verificada");
      return plan;
    },
    async patch(id,updates,expected={}) {
      let q=table().update(updates).eq("id",id);
      for(const [key,value] of Object.entries(expected)) q=value===null?q.is(key,null):q.eq(key,value);
      const {data,error}=await q.select("*").maybeSingle();
      if(error) throw new Error("No se pudo registrar el plan");
      return data as Plan|null;
    },
  };
}

/** Full-payment benefits only; existing independent purchases remain valid. */
export async function fullLabEntitlement(userId:string, courseId:number):Promise<boolean> {
  if(courseId!==LAB_PLAN.courseId)return true;
  const admin=createAdminClient();
  const {data:ordinary,error}=await admin.from("compras").select("id").eq("user_id",userId).eq("curso_id",courseId).limit(1);
  if(error)throw new Error("No se pudo verificar la compra completa");
  if(ordinary?.length)return true;
  if(!installmentsSchemaReady())return false;
  const plan=await planStore().byUser(userId);
  return !!plan&&plan.stage==="settled"&&!!plan.second_paid_at&&!plan.review_reason;
}
