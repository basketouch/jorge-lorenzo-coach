import { createHash } from "node:crypto";
import { demoHtml } from "./demo-html";
import { salesHtml } from "./sales-html";

// Pass only a validated public attribution ref; no names, emails or bearer tokens.
export function giftLandingDocument(enabled: boolean, explicitDemo: boolean, ref: string): Response {
  const sale = enabled && !explicitDemo;
  const action = "/api/checkout/scouting-gift?price=12000" + (ref ? "&amp;ref=" + encodeURIComponent(ref) : "");
  const html = sale ? salesHtml.replace("__GIFT_CHECKOUT_ACTION__", action) : demoHtml;
  const hashes = (tag: "script" | "style") => Array.from(html.matchAll(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, "g")),
    m => "'sha256-" + createHash("sha256").update(m[1]).digest("base64") + "'").join(" ");
  return new Response(html, { headers: {
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "no-store, max-age=0",
    "Referrer-Policy": sale ? "same-origin" : "no-referrer",
    "X-Robots-Tag": "noindex, nofollow",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": `default-src 'none'; script-src ${sale ? "'none'" : hashes("script")}; style-src ${hashes("style")}; img-src 'self' data:; connect-src 'none'; base-uri 'none'; form-action ${sale ? "'self' https://buy.stripe.com" : "'none'"}; frame-ancestors 'none'`
  } });
}
