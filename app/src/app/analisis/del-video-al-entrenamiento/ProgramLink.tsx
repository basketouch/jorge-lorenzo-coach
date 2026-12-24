"use client";

import { trackWeb } from "@/lib/web-analytics";

export default function ProgramLink({ href }: { href: string }) {
  return <a className="ja-link" href={href} onClick={() => trackWeb("cta_clicked", { cta_name: "course_program" })}>
    Ver el programa del curso <span aria-hidden="true">→</span>
  </a>;
}
