import { createClient } from "@/lib/supabase-server";
import { createAdminClient } from "@/lib/supabase-admin";
import { redirect } from "next/navigation";

export async function requireAdmin() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const admin = createAdminClient();
  const { data: perfil } = await admin
    .from("usuarios")
    .select("is_admin")
    .eq("id", user.id)
    .single();

  // Local owner override: useful while the historic usuarios profile has not
  // yet been created for the account. The id lives only in server env vars.
  const isConfiguredAdmin = Boolean(process.env.ADMIN_USER_ID) && user.id === process.env.ADMIN_USER_ID;
  if (!perfil?.is_admin && !isConfiguredAdmin) redirect("/cuenta");

  return { user, admin };
}
