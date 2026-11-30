"use client";

import { useEffect } from "react";
import { trackMetaWhenReady } from "@/lib/meta-pixel";

/**
 * Envía la compra al Píxel de Meta desde la página de agradecimiento, una sola vez por pago
 * (se recuerda en sessionStorage la sesión de Stripe ya enviada).
 */
export default function MetaPurchaseThanks({ sessionId, value, currency }: { sessionId: string; value: number | null; currency: string }) {
  useEffect(() => {
    const key = `jl_meta_purchase_${sessionId}`;
    try {
      if (window.sessionStorage.getItem(key)) return;
      window.sessionStorage.setItem(key, "1");
    } catch {
      /* sin sessionStorage: se envía igualmente */
    }
    trackMetaWhenReady("Purchase", value ? { value, currency } : { currency });
  }, [sessionId, value, currency]);
  return null;
}
