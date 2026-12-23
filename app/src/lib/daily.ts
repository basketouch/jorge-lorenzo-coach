type DailyRoom = { url: string; privacy: string };

const DAILY_API = "https://api.daily.co/v1";

function apiHeaders() {
  const apiKey = process.env.DAILY_API_KEY;
  if (!apiKey) throw new Error("Missing DAILY_API_KEY");

  return {
    Authorization: `Bearer ${apiKey}`,
    "Content-Type": "application/json",
  };
}

async function dailyFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${DAILY_API}${path}`, {
    ...init,
    headers: { ...apiHeaders(), ...init?.headers },
    cache: "no-store",
  });

  if (!response.ok) throw new Error(`Daily API ${response.status}`);
  return response.json() as Promise<T>;
}

export function dailyRoomName(leccionId: number) {
  return `aula-${leccionId}`;
}

export async function ensureDailyRoom(leccionId: number) {
  return ensureNamedDailyRoom(dailyRoomName(leccionId));
}

/** Creates or refreshes a private Daily room. Used by both course classrooms
 * and password-protected rooms shared by link. */
export async function ensureNamedDailyRoom(name: string) {

  try {
    const room = await dailyFetch<DailyRoom>(`/rooms/${name}`);
    if (room.privacy !== "private") throw new Error("Daily room is not private");
    // This room may have been created before recordings were enabled. Keep its
    // existing settings and enable Daily cloud recordings for manual use.
    const updated = await dailyFetch<DailyRoom>(`/rooms/${name}`, {
      method: "POST",
      body: JSON.stringify({ properties: { enable_recording: "cloud", enable_knocking: false } }),
    });
    if (updated.privacy !== "private") throw new Error("Daily room is not private");
    return updated;
  } catch (error) {
    if (!(error instanceof Error) || error.message !== "Daily API 404") throw error;
  }

  try {
    const created = await dailyFetch<DailyRoom>("/rooms", {
      method: "POST",
      body: JSON.stringify({
        name,
        privacy: "private",
        properties: {
          enable_prejoin_ui: false,
          enable_chat: false,
          enable_screenshare: true,
          enable_people_ui: false,
          enable_recording: "cloud",
          enable_knocking: false,
          max_participants: 40,
        },
      }),
    });
    if (created.privacy !== "private") throw new Error("Daily room is not private");
    return created;
  } catch (error) {
    // Several students may join simultaneously before the room exists. Recover
    // only if another request created the intended private room.
    if (!(error instanceof Error) || !["Daily API 400", "Daily API 409"].includes(error.message)) throw error;
    const existing = await dailyFetch<DailyRoom>(`/rooms/${name}`);
    if (existing.privacy !== "private") throw new Error("Daily room is not private");
    return existing;
  }
}

export async function createDailyMeetingToken({
  roomName,
  userId,
  userName,
  isOwner,
  expiresAt,
}: {
  roomName: string;
  userId: string;
  userName: string;
  isOwner: boolean;
  expiresAt: Date;
}) {
  const response = await dailyFetch<{ token: string }>("/meeting-tokens", {
    method: "POST",
    body: JSON.stringify({
      properties: {
        room_name: roomName,
        user_id: userId,
        user_name: userName,
        is_owner: isOwner,
        // Our outer classroom header owns the single manual record control.
        enable_recording_ui: false,
        exp: Math.floor(expiresAt.getTime() / 1000),
      },
    }),
  });

  return response.token;
}

type Conexion = {user_id?:string; join_time:number; duration:number};
type Reunion = {id:string;room:string;start_time:number;duration:number;ongoing:boolean};

export function segundosEnSala(registros:Conexion[], user:string, inicio:number, fin:number) {
  let total=0, hasta=inicio;
  for (const r of registros.filter(r=>r.user_id===user).sort((a,b)=>a.join_time-b.join_time)) {
    if (!Number.isFinite(r.join_time) || !(r.duration>0)) continue;
    const final=Math.min(fin,r.join_time+r.duration);
    total+=Math.max(0,final-Math.max(hasta,r.join_time));
    hasta=Math.max(hasta,final);
  }
  return Math.floor(total);
}

export async function leerDaily(id:number,inicio:number,fin:number) {
  const room=dailyRoomName(id);
  const registros:Conexion[]=[];
  const opts={signal:AbortSignal.timeout(6000)};
  const listado=await dailyFetch<{data:Reunion[];total_count:number}>(
    `/meetings?room=${room}&timeframe_start=${inicio-86400}&timeframe_end=${fin+1}&limit=100&no_participants=true`,opts);
  if(listado.total_count>listado.data.length) throw Error("Listado Daily incompleto");
  for (const m of listado.data) {
    if(m.room!==room || m.start_time>=fin) continue;
    if(m.ongoing) throw Error("Directo en curso");
    if(m.start_time+m.duration<=inicio) continue;
    let cursor="";
    for(let i=0;i<20;i++){
      const page:{data:(Conexion & {participant_id:string})[]}=await dailyFetch(
        "/meetings/"+encodeURIComponent(m.id)+"/participants?limit=100"+cursor,opts);
      registros.push(...page.data);
      if(page.data.length<100) break;
      if(i===19) throw Error("Participantes incompletos");
      cursor="&joined_before="+encodeURIComponent(page.data[page.data.length-1].participant_id);
    }
  }
  return registros;
}
