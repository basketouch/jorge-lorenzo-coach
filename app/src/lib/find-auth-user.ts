import type { SupabaseClient, User } from "@supabase/supabase-js";

/**
 * Busca una cuenta de acceso por email, sin distinguir mayúsculas.
 * `listUsers()` devuelve solo 50 cuentas por página: sin recorrer todas las páginas, quien no esté en
 * la primera parece no existir. Lanza el error si la consulta falla, para no crear duplicados por error.
 */
export async function findAuthUserByEmail(admin: SupabaseClient, email: string): Promise<User | null> {
  const objetivo = email.trim().toLowerCase();
  const porPagina = 1000;
  for (let pagina = 1; pagina <= 50; pagina++) {
    const { data, error } = await admin.auth.admin.listUsers({ page: pagina, perPage: porPagina });
    if (error) throw error;
    const encontrado = data.users.find((u) => u.email?.toLowerCase() === objetivo);
    if (encontrado) return encontrado;
    if (data.users.length < porPagina) return null;
  }
  return null;
}
