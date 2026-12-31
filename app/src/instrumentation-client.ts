import { initBotId } from "botid/client/core";

initBotId({ protect: [{ path: "/api/preview-lead", method: "POST" }] });
