import { createClient } from "@/lib/supabase-server";
import { giftBuyerHtml } from "@/lib/gift-buyer-html";
import { privateGiftDocument } from "@/lib/gift-private-document";
import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    const login = new URL("/login", req.url);
    login.searchParams.set("redirect", "/cuenta/regalos");
    const response = NextResponse.redirect(login);
    response.headers.set("Cache-Control", "private, no-store");
    response.headers.set("Referrer-Policy", "no-referrer");
    return response;
  }
  return privateGiftDocument(giftBuyerHtml);
}
