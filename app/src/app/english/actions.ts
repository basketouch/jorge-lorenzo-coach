"use server";

import { createAdminClient } from "@/lib/supabase-admin";
import { createHash } from "node:crypto";
import { isEnglishOwner } from "@/lib/english-teacher";
import { createClient } from "@/lib/supabase-server";

const fields = "concept_id, level, streak, attempts, correct_count, next_review, last_seen";

export async function saveEcProgress(conceptId: string, correct: boolean) {
  if (typeof conceptId !== "string" || !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(conceptId) ||
      typeof correct !== "boolean") throw new Error("Respuesta no válida");

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Inicia sesión");

  // La acción también se puede invocar fuera de la pantalla de práctica.

  const { data: access } = await createAdminClient().from("bdl_user_access")
    .select("access_level").eq("user_id", user.id).single();
  if (access?.access_level !== "member") throw new Error("Práctica para miembros");

  const { data: card } = await supabase.from("ec_concepts")
    .select("user_id, type").eq("id", conceptId).eq("status", "approved")
    .or(`user_id.is.null,user_id.eq.${user.id}`).maybeSingle();
  if (!card || !(card.user_id === null ? card.type === "term" :
      isEnglishOwner(user.id) && card.user_id === user.id && card.type === "phrase")) throw new Error("Ficha no disponible");

  const { data: previous, error: readError } = await supabase.from("ec_progress")
    .select(fields).eq("user_id", user.id).eq("concept_id", conceptId).maybeSingle();
  if (readError) throw new Error("No se pudo leer el progreso");

  // Mismos intervalos para ambas colecciones. Los contadores se calculan aquí.
  const now = new Date();
  const level = Math.min(4, Math.max(0, (previous?.level ?? 0) + (correct ? 1 : -1)));
  const delay = correct ? [1, 2, 4, 8, 16][level] * 86400000 : 300000;
  const values = {
    level,
    streak: correct ? (previous?.streak ?? 0) + 1 : 0,
    attempts: (previous?.attempts ?? 0) + 1,
    correct_count: (previous?.correct_count ?? 0) + Number(correct),
    next_review: new Date(now.getTime() + delay).toISOString(),
    last_seen: now.toISOString(),
    updated_at: now.toISOString(),
  };
  // No pisar otra respuesta guardada por una pestaña o dispositivo en paralelo.
  const query = previous
    ? supabase.from("ec_progress").update(values).eq("user_id", user.id)
      .eq("concept_id", conceptId).eq("attempts", previous.attempts)
    : supabase.from("ec_progress").insert({ ...values, user_id: user.id, concept_id: conceptId });
  const { data, error } = await query.select(fields).single();
  if (error || !data) throw new Error("No se pudo guardar la respuesta");
  return data;
}

function normalizePhrase(text: string) {
  return text.normalize("NFKC").toLowerCase().replace(/[’']/gu, "")
    .replace(/[\p{P}\s]+/gu, " ").trim();
}

export async function addEnglishPhrase(form: FormData) {
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user || !isEnglishOwner(user.id)) throw new Error("Acceso no disponible");
  function field(name: string) {
    const value = form.get(name);
    return typeof value === "string" ? value.replace(/\s+/gu, " ").trim() : "";
  }
  const en = field("en"), es = field("es"), context = field("context");
  const category = field("category") || "Useful English";
  const key = normalizePhrase(en);
  if (!key || !normalizePhrase(es) || [en, es, context].some(x => x.length > 300) ||
      !["Basketball", "Coaching", "Business/Networking", "Useful English"].includes(category)) {
    return { status: "invalid" as const };
  }
  // Existing phrases (including those saved from the Mac) have random IDs.
  const { data, error: readError } = await supabase.from("ec_concepts").select("en")
    .eq("user_id", user.id).eq("type", "phrase").eq("status", "approved");
  if (readError || !data) throw new Error("No se pudo consultar la biblioteca");
  const existing = data.find(row => normalizePhrase(row.en) === key);
  if (existing) return { status: "duplicate" as const, phrase: existing.en as string };

  // Stable UUIDv8 per owner and expression also prevents racing web submissions.
  const hex = createHash("sha256").update(user.id + "/" + key).digest("hex");
  const id = [hex.slice(0,8), hex.slice(8,12), "8" + hex.slice(13,16),
    "8" + hex.slice(17,20), hex.slice(20,32)].join("-");
  // As in the Mac app, a new phrase is due immediately. Its first answer
  // creates the progress row, so no second write can leave a partial save.
  const { data: saved, error: insertError } = await supabase.from("ec_concepts").insert({
    id, user_id: user.id, type: "phrase", status: "approved", en, es, command: en,
    context: context || null, category, say: "", note: "importance:3",
  }).select("id, type, category, en, es, say, audio_url, context").single();
  if (insertError?.code === "23505") return { status: "duplicate" as const, phrase: en };
  if (insertError || !saved) throw new Error("No se pudo guardar la frase");
  return { status: "saved" as const, phrase: saved };
}
