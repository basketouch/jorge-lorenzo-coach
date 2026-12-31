import { giftRecipientHtml } from "@/lib/gift-recipient-html";
import { privateGiftDocument } from "@/lib/gift-private-document";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export function GET() {
  return privateGiftDocument(giftRecipientHtml);
}
