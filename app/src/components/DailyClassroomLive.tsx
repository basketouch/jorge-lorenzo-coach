"use client";

import DailyIframe, { type DailyCall, type DailyParticipant } from "@daily-co/daily-js";
import { localVideoMirrorTransform } from "@/lib/daily-local-video";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

type Meeting = { roomUrl: string; token: string; userName: string; isOwner: boolean };
type ChatMessage = { id: string; author: string; text: string };

/**
 * Daily Prebuilt handles the call itself. The surrounding shell is ours, so
 * the classroom keeps its own identity without reimplementing WebRTC.
 */
export default function DailyClassroomLive({
  meetingEndpoint,
  closeEndpoint,
  backHref = "/",
  roomLabel = "Aula virtual",
}: {
  meetingEndpoint: string;
  closeEndpoint?: string;
  backHref?: string;
  roomLabel?: string;
}) {
  const host = useRef<HTMLDivElement>(null);
  const call = useRef<DailyCall | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [participants, setParticipants] = useState<Record<string, DailyParticipant>>({});
  const [chat, setChat] = useState<ChatMessage[]>([]);
  const [chatText, setChatText] = useState("");
  const [chatCollapsed, setChatCollapsed] = useState(false);
  const [isOwner, setIsOwner] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recordingPending, setRecordingPending] = useState(false);
  const [recordingError, setRecordingError] = useState<string | null>(null);
  const [closingRoom, setClosingRoom] = useState(false);
  const [closeError, setCloseError] = useState<string | null>(null);
  const localMirrorTransform = useRef<string | null>(null);
  const syncParticipants = useCallback(() => setParticipants(call.current?.participants() || {}), []);

  useEffect(() => {
    let disposed = false;
    const join = async () => {
      try {
        const response = await fetch(meetingEndpoint, { cache: "no-store" });
        const meeting = await response.json() as Meeting & { error?: string };
        if (!response.ok) throw new Error(meeting.error || "No se ha podido abrir el aula.");
        if (disposed || !host.current) return;
        setIsOwner(meeting.isOwner);

        const daily = DailyIframe.createFrame(host.current, {
          showLeaveButton: false,
          showFullscreenButton: true,
          showParticipantsBar: true,
          showUserNameChangeUI: false,
          startAudioOff: true,
          startVideoOff: true,
          theme: { colors: {
            accent: "#d5b254", accentText: "#161616", background: "#191919", backgroundAccent: "#27241d",
            baseText: "#f7f3ea", border: "#3d3930", mainAreaBg: "#111111", mainAreaBgAccent: "#24211b",
            mainAreaText: "#ffffff", supportiveText: "#b9b4aa",
          } },
          cssText: `
            /* Daily keeps stop/share actions outside of its theme tokens. */
            #topbar-screen-share-stop,
            #screenshare-controls,
            #video-controls,
            #audio-controls,
            #video-controls > *,
            #audio-controls > * {
              background: #d5b254 !important;
              color: #171717 !important;
              border-color: #e6c96c !important;
            }
            #topbar-screen-share-stop *,
            #screenshare-controls *,
            #video-controls *,
            #audio-controls * {
              color: #171717 !important;
              fill: #171717 !important;
              stroke: #171717 !important;
            }
          `,
          iframeStyle: { width: "100%", height: "100%", border: "0", borderRadius: "14px" },
        });
        call.current = daily;
        const syncLocalVideoMirror = async () => {
          const local = daily.participants().local;
          if (!local) return;
          let deviceLabel = local.tracks.video.track?.label;
          try {
            // Prebuilt emits the selected device separately from the media track.
            // This is the reliable source after someone changes camera in its UI.
            const { camera } = await daily.getInputDevices();
            if ("label" in camera && camera.label) deviceLabel = camera.label;
          } catch {
            // The track label remains a useful fallback while Daily initializes.
          }
          const transform = localVideoMirrorTransform(deviceLabel);
          if (localMirrorTransform.current === transform) return;
          localMirrorTransform.current = transform;
          // updateParticipant styles only the rendered Daily Prebuilt tile. It
          // cannot modify the camera track sent to other participants.
          daily.updateParticipant(local.session_id, { styles: { cam: { div: { transform } } } });
        };
        const refresh = () => {
          syncParticipants();
          void syncLocalVideoMirror();
        };
        daily.on("joined-meeting", refresh);
        daily.on("participant-joined", refresh);
        daily.on("participant-updated", refresh);
        daily.on("participant-left", refresh);
        daily.on("input-settings-updated", refresh);
        daily.on("selected-devices-updated", refresh);
        daily.on("track-started", refresh);
        daily.on("left-meeting", () => window.location.assign(backHref));
        daily.on("recording-started", () => {
          setRecording(true);
          setRecordingPending(false);
          setRecordingError(null);
        });
        daily.on("recording-stopped", () => {
          setRecording(false);
          setRecordingPending(false);
        });
        daily.on("recording-error", (event) => {
          const detail = event as { errorMsg?: string };
          setRecordingPending(false);
          setRecordingError(detail.errorMsg || "Daily no ha podido iniciar la grabación.");
        });
        daily.on("app-message", (event) => {
          const message = event.data as Partial<ChatMessage> & { type?: string };
          if (message.type !== "classroom-chat" || !message.author || !message.text) return;
          const author = message.author;
          const text = message.text;
          setChat((current) => [...current, { id: message.id || `${event.fromId}-${Date.now()}`, author, text }].slice(-100));
        });
        await daily.join({ url: meeting.roomUrl, token: meeting.token, userName: meeting.userName });
        if (!disposed) refresh();
      } catch (cause) {
        if (!disposed) setError(cause instanceof Error ? cause.message : "No se ha podido abrir el aula.");
      }
    };
    void join();
    return () => {
      disposed = true;
      const daily = call.current;
      call.current = null;
      if (daily) void daily.destroy();
    };
  }, [backHref, meetingEndpoint, syncParticipants]);

  const people = useMemo(() => Object.values(participants), [participants]);
  const sendChat = (event: React.FormEvent) => {
    event.preventDefault();
    const text = chatText.trim();
    const author = participants.local?.user_name || "Alumno";
    if (!text || !call.current) return;
    const message = { id: crypto.randomUUID(), type: "classroom-chat", author, text };
    call.current.sendAppMessage(message, "*");
    setChat((current) => [...current, message]);
    setChatText("");
  };
  const leaveClassroom = () => { void call.current?.leave(); };
  const closeRoom = async () => {
    if (!closeEndpoint || closingRoom) return;
    if (!window.confirm("¿Finalizar esta sala? Se cerrará el acceso con este enlace y quedará guardada en el histórico.")) return;
    setClosingRoom(true);
    setCloseError(null);
    try {
      const response = await fetch(closeEndpoint, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ estado: "finalizada" }),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error || "No se ha podido finalizar la sala.");
      if (call.current) void call.current.leave();
      else window.location.assign(backHref);
    } catch (cause) {
      setCloseError(cause instanceof Error ? cause.message : "No se ha podido finalizar la sala.");
      setClosingRoom(false);
    }
  };
  const toggleRecording = () => {
    if (!call.current || recordingPending) return;
    setRecordingError(null);
    setRecordingPending(true);
    if (recording) call.current.stopRecording();
    else call.current.startRecording();
  };

  if (error) return <main style={{ minHeight: "100dvh", display: "grid", placeItems: "center", padding: 24, background: "#111", color: "#f7f3ea", fontFamily: "Arial, sans-serif" }}><div style={{ maxWidth: 460, textAlign: "center" }}><p style={{ color: "#d5b254", fontWeight: 800 }}>{roomLabel}</p><p>{error}</p></div></main>;

  return (
    <main style={{ minHeight: "100dvh", display: "grid", gridTemplateRows: "68px minmax(0, 1fr)", background: "#111", color: "#f7f3ea", fontFamily: "Arial, sans-serif" }}>
      <header style={{ position: "relative", display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 28px", borderBottom: "1px solid #303030", background: "#161616" }}>
        <strong style={{ letterSpacing: 1.4, fontSize: 17 }}>JORGE <span style={{ color: "#d5b254" }}>LORENZO</span></strong>
        <span style={{ position: "absolute", left: "50%", transform: "translateX(-50%)", maxWidth: "36vw", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: "#b9b4aa", fontSize: 13, fontWeight: 700 }}>{roomLabel}</span>
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <span style={{ color: "#69df9a", fontSize: 13, fontWeight: 700, letterSpacing: 1.2 }}>● EN DIRECTO</span>
          {isOwner && <button onClick={toggleRecording} disabled={recordingPending} title={recordingError || undefined} style={{ border: "1px solid #d5b254", borderRadius: 7, padding: "8px 12px", background: recording ? "#d5b254" : "#3d3420", color: recording ? "#171717" : "#fff", fontWeight: 800, cursor: recordingPending ? "wait" : "pointer", opacity: recordingPending ? 0.7 : 1 }}>
            {recordingPending ? "Preparando…" : recording ? "● Grabando" : "Grabar clase"}
          </button>}
          {isOwner && closeEndpoint && <button onClick={() => void closeRoom()} disabled={closingRoom} title={closeError || undefined} style={{ border: "1px solid rgba(213,178,84,.72)", borderRadius: 7, padding: "8px 12px", background: "transparent", color: "#e1bd52", fontWeight: 800, cursor: closingRoom ? "wait" : "pointer", opacity: closingRoom ? 0.7 : 1 }}>
            {closingRoom ? "Finalizando…" : "Finalizar sala"}
          </button>}
          <button onClick={leaveClassroom} style={{ border: "1px solid #d5b254", borderRadius: 7, padding: "8px 12px", background: "#3d3420", color: "#fff", fontWeight: 800, cursor: "pointer" }}>Salir</button>
        </div>
      </header>
      <section style={{ minHeight: 0, display: "grid", gridTemplateColumns: chatCollapsed ? "minmax(0, 1fr) 54px" : "minmax(0, 1fr) minmax(260px, 310px)", gap: 18, padding: 18, transition: "grid-template-columns 180ms ease" }}>
        <div ref={host} style={{ minHeight: 0, background: "#111", borderRadius: 14, overflow: "hidden" }} />
        <aside style={{ minHeight: 0, display: "grid", gridTemplateRows: chatCollapsed ? "1fr" : "auto auto auto minmax(0, 1fr) auto", padding: chatCollapsed ? 6 : 18, border: "1px solid #38342b", borderRadius: 14, background: "#191919", overflow: "hidden" }}>
          {chatCollapsed ? <button onClick={() => setChatCollapsed(false)} aria-label="Abrir panel del aula" style={{ border: 0, borderRadius: 9, background: "#28241d", color: "#e1bd52", cursor: "pointer", fontWeight: 800, writingMode: "vertical-rl", letterSpacing: 1.2 }}>AULA</button> : <>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", paddingBottom: 14, borderBottom: "1px solid #36332e" }}>
              <div><p style={eyebrow}>AULA EN DIRECTO</p><strong style={{ display: "block", marginTop: 5, fontSize: 18 }}>{people.length} {people.length === 1 ? "persona" : "personas"}</strong></div>
              <button onClick={() => setChatCollapsed(true)} aria-label="Contraer panel del aula" title="Contraer panel" style={{ width: 34, height: 34, border: "1px solid #4a463c", borderRadius: 8, background: "#242424", color: "#f7f3ea", fontSize: 20, cursor: "pointer" }}>›</button>
            </div>
            <div style={{ display: "flex", gap: 8, overflowX: "auto", padding: "14px 0", borderBottom: "1px solid #36332e" }}>
              {people.map((person) => <div key={person.session_id} title={person.user_name} style={{ minWidth: 35, height: 35, display: "grid", placeItems: "center", borderRadius: "50%", background: "#3a301a", color: "#e1bd52", fontWeight: 800 }}>{person.user_name?.slice(0, 1).toUpperCase() || "?"}</div>)}
            </div>
            <p style={{ ...eyebrow, paddingTop: 16 }}>CHAT</p>
            <div style={{ minHeight: 0, overflowY: "auto", paddingTop: 10 }}>
              {chat.length === 0 ? <p style={{ color: "#a7a39b", fontSize: 14, lineHeight: 1.5 }}>Aún no hay mensajes. Escribe al grupo cuando quieras.</p> : chat.map((message) => <p key={message.id} style={{ margin: "0 0 12px", fontSize: 14, lineHeight: 1.4 }}><strong style={{ color: "#e1bd52" }}>{message.author}</strong><br />{message.text}</p>)}
            </div>
            <form onSubmit={sendChat} style={{ display: "flex", gap: 8, paddingTop: 14, borderTop: "1px solid #36332e" }}>
              <input value={chatText} onChange={(event) => setChatText(event.target.value)} placeholder="Escribe un mensaje" maxLength={500} style={{ minWidth: 0, flex: 1, padding: "10px", borderRadius: 8, border: "1px solid #4a463c", background: "#111", color: "#fff" }} />
              <button type="submit" style={{ padding: "10px 12px", border: "1px solid #d5b254", borderRadius: 8, background: "#3d3420", color: "#fff", fontWeight: 800 }}>Enviar</button>
            </form>
          </>}
        </aside>
      </section>
    </main>
  );
}

const eyebrow = { margin: 0, color: "#d5b254", fontSize: 13, fontWeight: 800, letterSpacing: 1.1 } as const;
