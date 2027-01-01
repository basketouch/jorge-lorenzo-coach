import { initBotId } from "botid/client/core";

if (!process.env.NEXT_PUBLIC_LEAD_WIDGET) {
  initBotId({ protect: [
    { path: "/api/material-aeeb", method: "POST" },
    { path: "/api/preview-lead", method: "POST" },
    { path: "/api/newsletter/subscribe", method: "POST" },
    { path: "/api/black-friday-aviso", method: "POST" },
    { path: "/api/black-friday-lead", method: "POST" },
  ] });
}
