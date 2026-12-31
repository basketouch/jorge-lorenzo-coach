"use client";

import Script from "next/script";
import { useEffect, useRef, useState } from "react";

type Api = {
  render: (node: HTMLElement, options: Record<string, unknown>) => string;
  remove: (id: string) => void;
};

const key = process.env.NEXT_PUBLIC_LEAD_WIDGET;

export function useLeadCheck(action: "preview" | "newsletter" | "bf_aviso", active = true) {
  const [token, setToken] = useState("");
  const [attempt, setAttempt] = useState(0);
  const enabled = Boolean(key && active);
  useEffect(() => { if (!active) setToken(""); }, [active]);
  return {
    token: enabled ? token : undefined,
    pending: enabled && !token,
    widget: enabled ? <Widget key={attempt} action={action} onToken={setToken}/> : null,
    reset: () => { if (enabled) { setToken(""); setAttempt(n => n + 1); } },
  };
}

function Widget({ action, onToken }: { action: string; onToken: (token: string) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const api = (window as Window & { turnstile?: Api }).turnstile;
    if (!ready || !ref.current || !api) return;
    let active = true;
    const id = api.render(ref.current, {
      sitekey: key, action, appearance: "interaction-only", size: "flexible",
      callback: (token: string) => { if (active) { setFailed(false); onToken(token); } },
      "expired-callback": () => { if (active) onToken(""); },
      "error-callback": () => { if (active) { setFailed(true); onToken(""); } },
    });
    return () => { active = false; api.remove(id); };
  }, [ready, action, onToken]);
  return <>
    <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
      onReady={() => setReady(true)} onError={() => setFailed(true)}/>
    <div ref={ref}/>
    {failed && <small role="alert">No se pudo verificar el alta. Recarga la página para reintentarlo.</small>}
  </>;
}
