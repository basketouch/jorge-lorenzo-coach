import { NextRequest } from "next/server";
import { newGiftSalesEnabled } from "@/lib/course-gifts";
import { landingRef } from "@/lib/scouting-source";
import { giftLandingDocument } from "./sales-document";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export function GET(req: NextRequest) {
  return giftLandingDocument(newGiftSalesEnabled(), req.nextUrl.searchParams.get("demo") === "1", landingRef(req.nextUrl.search));
}
