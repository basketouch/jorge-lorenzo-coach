import { createAdminClient } from "@/lib/supabase-admin";
import { createClient } from "@/lib/supabase-server";
import { NextRequest, NextResponse } from "next/server";

const MAX_IMAGE_SIZE = 5 * 1024 * 1024;
const extensions: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

async function adminForRequest() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const admin = createAdminClient();
  const { data: profile } = await admin.from("usuarios").select("is_admin").eq("id", user.id).maybeSingle();
  return profile?.is_admin || (Boolean(process.env.ADMIN_USER_ID) && user.id === process.env.ADMIN_USER_ID) ? admin : null;
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const admin = await adminForRequest();
  if (!admin) return NextResponse.json({ error: "No autorizado." }, { status: 401 });

  try {
    const { id } = await params;
    const form = await request.formData();
    const image = form.get("imagen");
    if (!(image instanceof File)) throw new Error("Selecciona una imagen.");
    if (!extensions[image.type]) throw new Error("Usa una imagen JPG, PNG o WEBP.");
    if (image.size > MAX_IMAGE_SIZE) throw new Error("La imagen no puede superar 5 MB.");

    const { data: service, error: serviceError } = await admin.from("mentoria_servicios").select("id, titulo").eq("id", id).maybeSingle();
    if (serviceError || !service) throw new Error("No se ha encontrado el servicio.");

    const path = `${id}/${crypto.randomUUID()}.${extensions[image.type]}`;
    const { error: uploadError } = await admin.storage.from("mentoria-imagenes").upload(path, new Uint8Array(await image.arrayBuffer()), { contentType: image.type, upsert: false });
    if (uploadError) throw uploadError;
    const { data: publicUrl } = admin.storage.from("mentoria-imagenes").getPublicUrl(path);
    const { data, error } = await admin.from("mentoria_servicios").update({
      imagen_url: publicUrl.publicUrl,
      imagen_alt: `${service.titulo} — imagen de la sesión`,
      updated_at: new Date().toISOString(),
    }).eq("id", id).select().single();
    if (error) throw error;
    return NextResponse.json({ data });
  } catch (cause) {
    return NextResponse.json({ error: cause instanceof Error ? cause.message : "No se ha podido subir la imagen." }, { status: 400 });
  }
}
