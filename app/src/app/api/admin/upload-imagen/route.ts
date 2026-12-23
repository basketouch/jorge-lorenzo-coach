import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-guard";
import { createAdminClient } from "@/lib/supabase-admin";

export async function POST(req: NextRequest) {
  await requireAdmin();

  const formData = await req.formData();
  const file = formData.get("file");
  const bucket = (formData.get("bucket") as string) || "portadas_modulos";

  if (!(file instanceof File)) return NextResponse.json({ error: "Sin archivo" }, { status: 400 });

  // Course covers go into the existing public portadas bucket. Keep the
  // legacy module upload path compatible while validating new course covers.
  const tiposPortada: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
  if (bucket === "portadas") {
    if (!tiposPortada[file.type]) return NextResponse.json({ error: "Usa JPG, PNG o WEBP." }, { status: 400 });
    if (file.size === 0 || file.size > 4 * 1024 * 1024) return NextResponse.json({ error: "La imagen debe pesar menos de 4 MB y no estar vacía." }, { status: 400 });
    const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
    const jpg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    const png = bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a;
    const webp = String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP";
    if (!(file.type === "image/jpeg" && jpg || file.type === "image/png" && png || file.type === "image/webp" && webp)) {
      return NextResponse.json({ error: "El contenido no coincide con un formato de imagen permitido." }, { status: 400 });
    }
  }

  const ext = bucket === "portadas" ? tiposPortada[file.type] : (file.name.split(".").pop()?.toLowerCase() ?? "jpg");
  const nombre = `${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;

  const admin = createAdminClient();
  const { error } = await admin.storage
    .from(bucket)
    .upload(nombre, file, { contentType: file.type, upsert: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const { data: { publicUrl } } = admin.storage.from(bucket).getPublicUrl(nombre);

  return NextResponse.json({ url: publicUrl });
}
