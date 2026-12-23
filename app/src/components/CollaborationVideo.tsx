"use client";

import { useEffect, useRef } from "react";
import { trackWeb } from "@/lib/web-analytics";
import { useConsent } from "@/lib/consent";

type Player = { on: (event: string, callback: (data?: unknown) => void) => void; off?: (event: string, callback: (data?: unknown) => void) => void };
type PlayerLibrary = { Player: new (iframe: HTMLIFrameElement) => Player };
const scriptUrl = "https://assets.mediadelivery.net/playerjs/player-0.1.0.min.js";
let libraryPromise: Promise<PlayerLibrary | null> | undefined;
function loadPlayer() {
  const w = window as unknown as { playerjs?: PlayerLibrary };
  if (w.playerjs) return Promise.resolve(w.playerjs);
  if (!libraryPromise) libraryPromise = new Promise(resolve => {
    const script = document.createElement("script");
    script.src = scriptUrl;
    script.async = true;
    script.onload = () => resolve(w.playerjs ?? null);
    script.onerror = () => { libraryPromise = undefined; resolve(null); };
    document.head.appendChild(script);
  });
  return libraryPromise;
}

export default function CollaborationVideo({ src, title, videoId, loading }: { src: string; title: string; videoId: string; loading: "eager" | "lazy" }) {
  const ref = useRef<HTMLIFrameElement>(null);
  const consent = useConsent();
  useEffect(() => {
    if (consent !== "accepted" || !ref.current) return;
    const iframe = ref.current;
    let cancelled = false;
    const playback_id = crypto.randomUUID();
    let seconds = 0, duration = 0, lastPosition: number | null = null, lastSent = -1;
    let lastSentPct = 0;
    const ranges: [number, number][] = [];
    let player: Player | undefined;
    const callbacks: [string, (data?: unknown) => void][] = [];
    function listen(event: string, cb: (data?: unknown) => void) { player?.on(event, cb); callbacks.push([event, cb]); }
    function save() {
      if (cancelled || seconds <= 0 || !duration) return;
      const watched = ranges.reduce((n, [a,b]) => n + b-a, 0);
      const pct = Math.min(100, Math.floor(100 * watched / duration));
      const rounded = Math.floor(seconds);
      if (rounded === lastSent && pct === lastSentPct) return;
      lastSent = rounded; lastSentPct = pct;
      trackWeb("video_progress", { video_id: videoId, playback_id, seconds: rounded, percent: pct });
    }
    function timeupdate(raw?: unknown) {
      if (cancelled) return;
      let data: { seconds?: number; duration?: number };
      try { data = typeof raw === "string" ? JSON.parse(raw) : raw as typeof data; } catch { return; }
      if (!data || !Number.isFinite(data.seconds) || !Number.isFinite(data.duration) || data.duration! <= 0) return;
      duration = data.duration!;
      const position = Math.max(0, Math.min(duration, data.seconds!));
      if (lastPosition !== null) {
        const delta = position - lastPosition;
        if (delta > 0 && delta <= 3) {
          seconds += delta;
          ranges.push([lastPosition, position]);
          ranges.sort((a,b) => a[0]-b[0]);
          for (let i=1;i<ranges.length;) {
            if (ranges[i][0] <= ranges[i-1][1]) { ranges[i-1][1] = Math.max(ranges[i-1][1],ranges[i][1]); ranges.splice(i,1); } else i++;
          }
          if (lastSent < 0 && seconds >= 1 || seconds - lastSent >= 15) save();
        }
      }
      lastPosition = position;
    }
    function reset() { lastPosition = null; save(); }
    void loadPlayer().then(lib => {
      if (!lib || cancelled) return;
      player = new lib.Player(iframe);
      listen("ready", () => { if (!cancelled) { listen("timeupdate", timeupdate); listen("pause", reset); listen("seeked", reset); listen("ended", reset); } });
    });
    function hidden() { if (document.visibilityState === "hidden") save(); }
    window.addEventListener("pagehide", save);
    document.addEventListener("visibilitychange", hidden);
    return () => {
      save(); cancelled = true;
      window.removeEventListener("pagehide", save); document.removeEventListener("visibilitychange", hidden);
      callbacks.forEach(([event, cb]) => player?.off?.(event, cb));
    };
  }, [consent, videoId]);
  return <iframe ref={ref} src={src} title={title} loading={loading} allow="accelerometer; gyroscope; autoplay; encrypted-media; picture-in-picture;" allowFullScreen />;
}
