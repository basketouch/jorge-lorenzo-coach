import { createClient } from "@/lib/supabase-server";
import { englishTeacherUrl } from "@/lib/english-teacher";

// The installed English PWA caches pages, but excludes /api. Check the current
// session again here so even a previously cached home cannot reveal the URL.
export async function GET(request: Request) {
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  const destination = error ? null : englishTeacherUrl(user?.id);
  return new Response(null, {
    status: 303,
    headers: {
      Location: destination ?? new URL("/english", request.url).href,
      "Cache-Control": "private, no-store",
      "Referrer-Policy": "no-referrer",
    },
  });
}
