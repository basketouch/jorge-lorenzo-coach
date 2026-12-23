import { createClient } from "@/lib/supabase-server";
import { createAdminClient } from "@/lib/supabase-admin";

// Solo una sesión autenticada y un rol comprobado en servidor pueden marcar pruebas internas.
export async function isInternalTest() {
  try {
    const client = await createClient();
    const { data: { user } } = await client.auth.getUser();
    if (!user) return false;
    if (process.env.ADMIN_USER_ID && user.id === process.env.ADMIN_USER_ID) return true;
    const { data } = await createAdminClient().from("usuarios").select("is_admin").eq("id", user.id).maybeSingle();
    return data?.is_admin === true;
  } catch { return false; }
}
