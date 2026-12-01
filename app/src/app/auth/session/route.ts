import { createServerClient } from "@supabase/ssr";
import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase-admin";

/**
 * Persiste la sesión de un acceso por contraseña antes de navegar a una página
 * protegida. Así el servidor ya reconoce al alumno al llegar a /cuenta o /ver.
 */
export async function POST(req: NextRequest) {
  const { accessToken, refreshToken } = await req.json();
  if (!accessToken || !refreshToken) {
    return NextResponse.json({ error: "Sesión incompleta" }, { status: 400 });
  }

  const response = NextResponse.json({ ok: true });
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() { return req.cookies.getAll(); },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    }
  );

  const { error: sessionError } = await supabase.auth.setSession({
    access_token: accessToken,
    refresh_token: refreshToken,
  });
  if (sessionError) {
    return NextResponse.json({ error: "No se ha podido guardar la sesión" }, { status: 401 });
  }

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Sesión no válida" }, { status: 401 });
  }

  // Conservamos la política de sesión única y el registro de entrada, pero lo
  // hacemos en el servidor antes de navegar. Así no se interrumpe al alumno
  // cuando el navegador cambia a una página protegida.
  try {
    const payload = JSON.parse(Buffer.from(accessToken.split(".")[1] ?? "", "base64url").toString("utf-8"));
    const sessionId = payload.session_id as string | undefined;
    if (sessionId) {
      const admin = createAdminClient();
      await admin.rpc("revocar_otras_sesiones", { p_user_id: user.id, p_session_id: sessionId });
      await admin.from("accesos").insert({ user_id: user.id });
    }
  } catch (error) {
    console.error("[auth/session] no se pudo registrar el acceso", error);
  }

  return response;
}
