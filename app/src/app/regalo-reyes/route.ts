import {createHash} from "node:crypto";
import {demoHtml} from "./demo-html";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export function GET(){
  const hashes=(tag:"script"|"style")=>Array.from(demoHtml.matchAll(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`,"g")),
    m=>"'sha256-"+createHash("sha256").update(m[1]).digest("base64")+"'").join(" ");
  return new Response(demoHtml,{headers:{
    "Content-Type":"text/html; charset=utf-8",
    "Cache-Control":"no-store, max-age=0",
    "Referrer-Policy":"no-referrer",
    "X-Robots-Tag":"noindex, nofollow",
    "X-Content-Type-Options":"nosniff",
    "Content-Security-Policy":`default-src 'none'; script-src ${hashes("script")}; style-src ${hashes("style")}; img-src 'self' data:; connect-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`
  }});
}
