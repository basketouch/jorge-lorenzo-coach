"use client";

import { useState, useEffect, useRef, useMemo, useCallback } from "react";
import "./english.css";
import { useRouter } from "next/navigation";
import { addEnglishPhrase, saveEcProgress } from "./actions";

// ─── Types ───────────────────────────────────────────────────────────────────

interface Concept {
  id: string;
  type: "term" | "phrase" | "drill";
  category: string;
  en: string;
  es: string;
  say: string | null;
  note?: string | null;
  audio_url: string | null;
  context: string | null;
  command?: string | null;
}

interface DrillRow {
  en: string;
  es: string;
}
interface DrillStep {
  en: string;
  es: string;
  audio_url: string | null;
}
interface DrillCue {
  en: string;
  es: string;
  audio_url: string | null;
}
interface Drill {
  id: string;
  en: string;
  es: string;
  meta: string;
  goal_en: string | null;
  goal_es: string | null;
  setup_en: string;
  setup_es: string;
  setup_audio: string | null;
  steps: DrillStep[];
  cues: DrillCue[];
  coach_lang: DrillRow[];
  corrections: DrillRow[];
  coaching: DrillRow[];
  mistakes: DrillRow[];
  progression: DrillRow[];
  order_index: number;
}

interface Progress {
  concept_id: string;
  level: number;
  streak: number;
  attempts: number;
  correct_count: number;
  next_review: string;
  last_seen: string;
}

interface Props {
  showTeacher: boolean;
  personal?: Concept[] | null;
  progressAvailable: boolean;
  userAccessLevel: "free" | "member";
  concepts: Concept[];
  initialProgress: Progress[];
  drills: Drill[];
}

// ─── Icons ───────────────────────────────────────────────────────────────────

function Icon({ name, size = 22, stroke = 2 }: { name: string; size?: number; stroke?: number }) {
  const paths: Record<string, React.ReactNode> = {
    mic: <><rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3"/></>,
    external: <path d="M6 18 18 6M7 6h11v11"/>,
    home: <><path d="M4 11.5 12 5l8 6.5M6 10v9h12v-9" /><path d="M9.5 19v-5h5v5"/></>,
    vocab: <><path d="M5 5.5A1.5 1.5 0 0 1 6.5 4H18v15H6.5A1.5 1.5 0 0 0 5 20.5z"/><path d="M5 20.5A1.5 1.5 0 0 1 6.5 19H18"/></>,
    phrases: <path d="M4 5.5h16v10H9l-4 3.5v-3.5H4z"/>,
    drills: <><rect x="6" y="3.5" width="12" height="17" rx="2"/><path d="M9 3.5h6v2.5H9z"/><path d="M9.5 11.5l2 2 3.5-4"/></>,
    practice: <><circle cx="12" cy="12" r="7.5"/><circle cx="12" cy="12" r="3.5"/></>,
    speaker: <><path d="M4 9.5v5h3.5L13 19V5L7.5 9.5z"/><path d="M16 9c1.2 1 1.2 5 0 6M18.2 7c2.4 2 2.4 8 0 10"/></>,
    play: <path d="M7 4.5v15l13-7.5z"/>,
    pause: <><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></>,
    back: <path d="M15 5l-7 7 7 7"/>,
    chev: <path d="M9 5l7 7-7 7"/>,
    check: <path d="M5 12.5l4.5 4.5L19 7"/>,
    refresh: <><path d="M19 12a7 7 0 1 1-2-4.9"/><path d="M19 4v3.5h-3.5"/></>,
    whistle: <><circle cx="9" cy="14" r="4.5"/><path d="M12.8 11.5 21 8.5l-1 4-7 1.2M9 9.5V6h4"/></>,
  };
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round">
      {paths[name]}
    </svg>
  );
}

// ─── Audio ───────────────────────────────────────────────────────────────────

function useSpeak(concepts: Concept[]) {
  const audioMap = useMemo(() => new Map(concepts.map(c => [c.en, c.audio_url])), [concepts]);
  const currentAudio = useRef<HTMLAudioElement | null>(null);

  return useCallback((text: string, opts: { onend?: () => void; audioUrl?: string } = {}) => {
    if (currentAudio.current) {
      currentAudio.current.pause();
      currentAudio.current = null;
    }

    const url = opts.audioUrl ?? audioMap.get(text);
    if (url) {
      const audio = new Audio(url);
      currentAudio.current = audio;
      audio.onended = () => { currentAudio.current = null; opts.onend?.(); };
      audio.onerror = () => { currentAudio.current = null; opts.onend?.(); };
      audio.play().catch(() => opts.onend?.());
      return;
    }

    // Fallback: speechSynthesis
    if (typeof window === "undefined" || !window.speechSynthesis) { opts.onend?.(); return; }
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    const vs = speechSynthesis.getVoices();
    const v = vs.find(v => /en[-_]US/i.test(v.lang) && /Samantha|Google US|Aaron|Allison/i.test(v.name))
      || vs.find(v => /en[-_]US/i.test(v.lang)) || vs.find(v => /^en/i.test(v.lang)) || null;
    if (v) u.voice = v;
    u.lang = "en-US"; u.rate = 0.9; u.pitch = 1;
    if (opts.onend) u.onend = u.onerror = opts.onend;
    speechSynthesis.speak(u);
  }, [audioMap]);
}

function SpeakBtn({ text, speak, big, audioUrl }: { text: string; speak: (t: string, o?: { onend?: () => void; audioUrl?: string }) => void; big?: boolean; audioUrl?: string }) {
  const [on, setOn] = useState(false);
  const go = (e: React.MouseEvent) => {
    e.stopPropagation();
    setOn(true);
    speak(text, { onend: () => setOn(false), audioUrl });
  };
  return (
    <button className={"bb-speak" + (on ? " is-on" : "") + (big ? " big" : "")} onClick={go} aria-label="Escuchar">
      <Icon name="speaker" size={big ? 24 : 19} />
      {on && <span className="bb-wave"><i/><i/><i/></span>}
    </button>
  );
}

function shuffle<T>(a: T[]): T[] {
  const x = [...a];
  for (let i = x.length - 1; i > 0; i--) {
    const j = (Math.random() * (i + 1)) | 0;
    [x[i], x[j]] = [x[j], x[i]];
  }
  return x;
}

// ─── Screens ─────────────────────────────────────────────────────────────────

function HomeScreen({ go, speak, terms, phrases, showTeacher, libraryCount }: {
  libraryCount?: number;
  showTeacher: boolean;
  go: (tab: string) => void;
  speak: ReturnType<typeof useSpeak>;
  terms: Concept[];
  phrases: Concept[];
}) {
  const phraseOfDay = phrases[2] ?? phrases[0];
  const focusTerms = terms.slice(0, 3);
  return (
    <div className="bb-scroll">
      <header className="bb-top">
        <div className="bb-kicker" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span>Hoy en la pista</span>
          <span style={{ fontWeight: 500, letterSpacing: "0.02em", color: "#6C7382", textTransform: "none", fontSize: 11 }}>by Jorge Lorenzo Coach</span>
        </div>
        <h1 className="bb-h1">Buenos días,<br/>coach.</h1>
      </header>
      <div className="bb-pad">
        {showTeacher && (
          <a className="bb-teacher bb-card" href="/api/english/profesor"
            target="_blank" rel="noopener noreferrer">
            <span className="bb-teacher-icon"><Icon name="mic" size={21}/></span>
            <span>
              <strong>Hablar con mi profesor</strong>
              <small>Abre ChatGPT · 3–5 min</small>
            </span>
            <Icon name="external" size={18}/>
          </a>
        )}
        {libraryCount !== undefined && (
          <button className="bb-library-shortcut" onClick={() => go("mine")}>
            <Icon name="phrases" size={19}/> Mis frases · {libraryCount}
            <span>Biblioteca</span><Icon name="chev" size={17}/>
          </button>
        )}
        {phraseOfDay && (
          <div className="bb-card bb-feature">
            <div className="bb-feature-label">Frase del día</div>
            <div className="bb-feature-en">{phraseOfDay.en}</div>
            <div className="bb-feature-es">{phraseOfDay.es}</div>
            <div className="bb-feature-foot">
              <span className="bb-say">{phraseOfDay.say}</span>
              <SpeakBtn text={phraseOfDay.en} speak={speak} big />
            </div>
          </div>
        )}
        <button className="bb-cta" onClick={() => go("practice")}>
          <span><Icon name="practice" size={20}/> Repaso rápido</span>
          <span className="bb-cta-sub">5 tarjetas · 2 min</span>
        </button>
        <div className="bb-sec-head">
          <span className="t">Foco de hoy</span>
          <span>repite hasta que se quede</span>
        </div>
        <div className="bb-focus-list">
          {focusTerms.map((t) => (
            <div key={t.id} className="bb-row bb-card" role="button" onClick={() => speak(t.en)}>
              <div className="bb-row-main">
                <div className="bb-row-en">{t.en}</div>
                <div className="bb-row-es">{t.es}</div>
              </div>
              <SpeakBtn text={t.en} speak={speak} />
            </div>
          ))}
        </div>
        <div className="bb-quick">
          <button className="bb-quick-btn" onClick={() => go("drills")}>
            <Icon name="drills" size={22}/><span>Explicar un<br/>ejercicio</span>
          </button>
          <button className="bb-quick-btn" onClick={() => go("phrases")}>
            <Icon name="phrases" size={22}/><span>Frases de<br/>instrucción</span>
          </button>
        </div>
      </div>
    </div>
  );
}

function VocabScreen({ speak, concepts }: { speak: ReturnType<typeof useSpeak>; concepts: Concept[] }) {
  const [openCat, setOpenCat] = useState<string | null>(null);

  const cats = useMemo(() => {
    const map = new Map<string, Concept[]>();
    concepts.filter(c => c.type === "term").forEach(c => {
      if (!map.has(c.category)) map.set(c.category, []);
      map.get(c.category)!.push(c);
    });
    return Array.from(map.entries()).map(([cat, terms]) => ({ cat, terms }));
  }, [concepts]);

  const active = cats.find(c => c.cat === openCat);

  if (active) {
    return (
      <div className="bb-scroll">
        <header className="bb-top with-back">
          <button className="bb-back" onClick={() => setOpenCat(null)}><Icon name="back" size={22}/></button>
          <div className="bb-kicker">{active.cat}</div>
          <h1 className="bb-h1 sm">{active.cat}</h1>
        </header>
        <div className="bb-pad">
          {active.terms.map(t => (
            <div key={t.id} className="bb-row bb-card term">
              <div className="bb-row-main">
                <div className="bb-row-en">{t.en}</div>
                <div className="bb-row-es">{t.es}</div>
                {t.say && <div className="bb-say">{t.say}</div>}
                {t.command && <div className="bb-command"><span>→</span> {t.command}</div>}
                {t.note && <div className="bb-note">{t.note}</div>}
              </div>
              <SpeakBtn text={t.en} speak={speak} />
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="bb-scroll">
      <header className="bb-top">
        <div className="bb-kicker">Diccionario</div>
        <h1 className="bb-h1">Vocabulario</h1>
      </header>
      <div className="bb-pad">
        {cats.map(({ cat, terms }) => (
          <button key={cat} className="bb-row bb-card cat" onClick={() => setOpenCat(cat)}>
            <div className="bb-cat-glyph">{terms.length}</div>
            <div className="bb-row-main">
              <div className="bb-row-en">{cat}</div>
              <div className="bb-row-es">{terms.length} términos</div>
            </div>
            <Icon name="chev" size={20}/>
          </button>
        ))}
      </div>
    </div>
  );
}

type CollectionProps = {
  personal?: Concept[] | null;
  mine: boolean;
  onMine: (value: boolean) => void;
};

function Collection({ personal, mine, onMine, base }: CollectionProps & { base: string }) {
  if (personal === null) return <p className="bb-lead" role="alert">No se han podido cargar tus frases. Recarga la página para volver a intentarlo.</p>;
  if (!personal) return null;
  return (
    <div className="bb-seg bb-collection" role="group" aria-label="Colección">
      <button className={!mine ? "on" : ""} aria-pressed={!mine} onClick={() => onMine(false)}>{base}</button>
      <button className={mine ? "on" : ""} aria-pressed={mine} onClick={() => onMine(true)}>Mis frases · {personal.length}</button>
    </div>
  );
}

function searchable(s: string) {
  return s.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/[’']/gu, "")
    .replace(/[\p{P}\s]+/gu, " ").trim();
}

function LibraryTools({ items, progress, query, onQuery, onSaved, practice, reviewCount }: {
  reviewCount: number;
  items: Concept[];
  progress?: Map<string, Progress>;
  query: string;
  onQuery: (value: string) => void;
  onSaved: (item: Concept) => void;
  practice?: () => void;
}) {
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);
  const levels = [0, 0, 0, 0, 0];
  let attempts = 0, correct = 0, due = 0;
  for (const item of items) {
    const row = progress?.get(item.id);
    attempts += row?.attempts ?? 0;
    correct += row?.correct_count ?? 0;
    levels[row?.level ?? 0]++;
    if (!row?.next_review || Date.parse(row.next_review) <= now) due++;
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setNotice("");
    try {
      const result = await addEnglishPhrase(form);
      if (result.status === "invalid") {
        setNotice("Revisa la frase en inglés y su traducción.");
        return;
      }
      if (result.status === "duplicate") {
        setNotice("Ya tienes esta frase. Se conserva tu progreso.");
        onQuery(result.phrase);
      } else {
        onSaved(result.phrase);
        onQuery("");
        setNotice("Frase guardada en tu biblioteca.");
      }
      setAdding(false);
    } catch {
      setNotice("No se pudo confirmar el guardado. Comprueba tu conexión y vuelve a intentarlo.");
    } finally { setBusy(false); }
  }

  return (
    <div className="bb-library">
      {progress ? (
        <details className="bb-card bb-stats">
          <summary>Mi progreso <span>{due} por repasar</span></summary>
          <p>{attempts} intentos · {correct} aciertos{attempts > 0 && ` · ${Math.round(100 * correct / attempts)} %`}</p>
          {["Por aprender", "Primeros pasos", "En práctica", "Con soltura", "Consolidadas"].map((label, i) =>
            <div className="bb-level" key={label}>
              {label}<progress aria-label={label} max={items.length || 1} value={levels[i]} />{levels[i]}
            </div>)}
        </details>
      ) : <p role="status">Progreso no disponible.</p>}
      <div className="bb-library-actions">
        {practice && reviewCount > 0 && (
          <button type="button" className="bb-review" onClick={practice}>
            <Icon name="practice" size={18}/> Repasar {Math.min(3, reviewCount)}
          </button>
        )}
        <button type="button" aria-expanded={adding} disabled={busy}
          onClick={() => { setAdding(!adding); setNotice(""); }}>
          {adding ? "Cancelar" : "+ Añadir frase"}
        </button>
      </div>
      {adding && <form className="bb-card" onSubmit={submit}>
        <label>En inglés<input name="en" lang="en" required maxLength={300} /></label>
        <label>En español<input name="es" required maxLength={300} /></label>
        <label>Categoría<select name="category" defaultValue="Basketball">
          <option value="Basketball">Baloncesto</option>
          <option value="Coaching">Entrenamiento</option>
          <option value="Business/Networking">Negocios y contactos</option>
          <option value="Useful English">Inglés cotidiano</option>
        </select></label>
        <label>Cuándo la usarías (opcional)<input name="context" maxLength={300} /></label>
        <button className="bb-review" type="submit" disabled={busy}>{busy ? "Guardando…" : "Guardar frase"}</button>
      </form>}
      {notice && <p role="status">{notice}</p>}
      <input type="search" aria-label="Buscar en mis frases" placeholder="Buscar en inglés o español"
        value={query} onChange={e => { onQuery(e.target.value); setNotice(""); }} />
    </div>
  );
}

function PhrasesScreen({ speak, concepts, personal, mine, onMine, practice, progress, onSaved }: CollectionProps & {
  progress?: Map<string, Progress>;
  onSaved: (item: Concept) => void;
  speak: ReturnType<typeof useSpeak>;
  concepts: Concept[];
  practice?: (selection?: Concept[]) => void;
}) {
  const [query, setQuery] = useState("");
  const source = mine && personal ? personal : concepts;
  const groups = useMemo(() => {
    const map = new Map<string, Concept[]>();
    const needle = mine ? searchable(query) : "";
    source.filter(c => c.type === "phrase" && (!needle ||
      [c.en, c.es, c.category, c.context].some(v => v && searchable(v).includes(needle)))).forEach(c => {
      if (!map.has(c.category)) map.set(c.category, []);
      map.get(c.category)!.push(c);
    });
    return Array.from(map.entries()).map(([cat, items]) => ({ cat, items }));
  }, [source, query, mine]);
  const matches = mine && query.trim() ? groups.flatMap(group => group.items) : undefined;

  return (
    <div className="bb-scroll">
      <header className="bb-top">
        <div className="bb-kicker">Para dirigir</div>
        <h1 className="bb-h1">Frases</h1>
      </header>
      <div className="bb-pad">
        <Collection personal={personal} mine={mine} onMine={onMine} base="Del curso" />
        {mine && personal && <LibraryTools items={personal} progress={progress} query={query}
          onQuery={setQuery} onSaved={onSaved} reviewCount={matches?.length ?? personal.length}
          practice={practice && (() => practice(matches))} />}
        {mine && personal && !groups.length && <p className="bb-lead">
          {query ? "No hay frases que coincidan." : "Añade tu primera frase para empezar."}
        </p>}
        {groups.map(({ cat, items }) => (
          <section key={cat} className="bb-group">
            <div className="bb-group-head">{cat}</div>
            <div className="bb-card bb-group-card">
              {items.map((p) => (
                <div key={p.id} className="bb-prow" role="button" onClick={() => speak(p.en)}>
                  <div className="bb-row-main">
                    <div className="bb-row-en sm">{p.en}</div>
                    <div className="bb-row-es">{p.es}</div>
                    {p.context && <div className="bb-context">{p.context}</div>}
                    {mine && progress && <div className="bb-level-label">
                      {progress.get(p.id)?.attempts ? `Nivel ${progress.get(p.id)?.level}/4 · ${progress.get(p.id)?.correct_count} de ${progress.get(p.id)?.attempts} aciertos` : "Sin practicar"}
                    </div>}
                  </div>
                  <SpeakBtn text={p.en} speak={speak} />
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

function DrillScript({ drill, speak, back }: { drill: Drill; speak: ReturnType<typeof useSpeak>; back: () => void }) {
  const [playing, setPlaying] = useState(false);
  const [idx, setIdx] = useState(-1);
  const seq = useMemo(() => [
    { en: "Setup. " + drill.setup_en, audio: drill.setup_audio },
    ...drill.steps.map(s => ({ en: s.en, audio: s.audio_url })),
  ], [drill]);

  const stop = useCallback(() => {
    if (typeof window !== "undefined") speechSynthesis?.cancel();
    setPlaying(false); setIdx(-1);
  }, []);

  const playAll = () => {
    if (playing) { stop(); return; }
    setPlaying(true);
    let i = 0;
    const next = () => {
      if (i >= seq.length) { setPlaying(false); setIdx(-1); return; }
      setIdx(i);
      speak(seq[i].en, { onend: () => { i++; setTimeout(next, 420); }, audioUrl: seq[i].audio ?? undefined });
    };
    next();
  };

  useEffect(() => () => { if (typeof window !== "undefined") speechSynthesis?.cancel(); }, []);

  return (
    <div className="bb-scroll">
      <header className="bb-top with-back">
        <button className="bb-back" onClick={() => { stop(); back(); }}><Icon name="back" size={22}/></button>
        <div className="bb-kicker">{drill.meta}</div>
        <h1 className="bb-h1 sm">{drill.en}</h1>
        <div className="bb-h1-sub">{drill.es}</div>
      </header>
      <div className="bb-pad">
        {(drill.goal_en || drill.goal_es) && (
          <div className="bb-goal">
            <div className="bb-goal-label">Objetivo</div>
            {drill.goal_en && <div className="bb-goal-en">{drill.goal_en}</div>}
            {drill.goal_es && <div className="bb-goal-es">{drill.goal_es}</div>}
          </div>
        )}
        <button className={"bb-cta playall" + (playing ? " on" : "")} onClick={playAll}>
          <span><Icon name={playing ? "pause" : "play"} size={18}/> {playing ? "Parar" : "Leer todo en voz alta"}</span>
          <span className="bb-cta-sub">{seq.length} pasos</span>
        </button>
        <div className={"bb-step bb-card setup" + (idx === 0 ? " active" : "")}>
          <div className="bb-step-tag">Montaje</div>
          <div className="bb-row-en sm">{drill.setup_en}</div>
          <div className="bb-row-es">{drill.setup_es}</div>
          <div className="bb-step-speak"><SpeakBtn text={drill.setup_en} speak={speak} audioUrl={drill.setup_audio ?? undefined} /></div>
        </div>
        {drill.steps.map((s, i) => (
          <div key={i} className={"bb-step bb-card" + (idx === i + 1 ? " active" : "")}>
            <div className="bb-step-n">{i + 1}</div>
            <div className="bb-step-body">
              <div className="bb-row-en sm">{s.en}</div>
              <div className="bb-row-es">{s.es}</div>
            </div>
            <div className="bb-step-speak"><SpeakBtn text={s.en} speak={speak} audioUrl={s.audio_url ?? undefined} /></div>
          </div>
        ))}
        <div className="bb-cues">
          <div className="bb-cues-head"><Icon name="whistle" size={18}/> Para corregir en marcha</div>
          {drill.cues.map((c, i) => (
            <button key={i} className="bb-cue" onClick={() => speak(c.en, { audioUrl: c.audio_url ?? undefined })}>
              <span className="bb-cue-en">&quot;{c.en}&quot;</span>
              <span className="bb-cue-es">{c.es}</span>
            </button>
          ))}
        </div>
        {drill.coach_lang?.length > 0 && (
          <div className="bb-drill-section">
            <div className="bb-drill-section-head">Lenguaje de coach</div>
            {drill.coach_lang.map((row, i) => (
              <div key={i} className="bb-drill-row">
                <span className="bb-drill-dot"/>
                <div>
                  <div className="bb-drill-en">{row.en}</div>
                  <div className="bb-drill-es">{row.es}</div>
                </div>
              </div>
            ))}
          </div>
        )}
        {drill.corrections?.length > 0 && (
          <div className="bb-drill-section">
            <div className="bb-drill-section-head">No hagas</div>
            {drill.corrections.map((row, i) => (
              <div key={i} className="bb-drill-row">
                <span className="bb-drill-dot warn"/>
                <div>
                  <div className="bb-drill-en">{row.en}</div>
                  <div className="bb-drill-es">{row.es}</div>
                </div>
              </div>
            ))}
          </div>
        )}
        {drill.coaching?.length > 0 && (
          <div className="bb-drill-section">
            <div className="bb-drill-section-head">Coaching points</div>
            {drill.coaching.map((row, i) => (
              <div key={i} className="bb-drill-row">
                <span className="bb-drill-dot"/>
                <div>
                  <div className="bb-drill-en">{row.en}</div>
                  <div className="bb-drill-es">{row.es}</div>
                </div>
              </div>
            ))}
          </div>
        )}
        {drill.mistakes?.length > 0 && (
          <div className="bb-drill-section">
            <div className="bb-drill-section-head">Errores comunes</div>
            {drill.mistakes.map((row, i) => (
              <div key={i} className="bb-drill-row">
                <span className="bb-drill-dot warn"/>
                <div>
                  <div className="bb-drill-en">{row.en}</div>
                  <div className="bb-drill-es">{row.es}</div>
                </div>
              </div>
            ))}
          </div>
        )}
        {drill.progression?.length > 0 && (
          <div className="bb-drill-section">
            <div className="bb-drill-section-head">Progresión</div>
            {drill.progression.map((row, i) => (
              <div key={i} className="bb-drill-row">
                <span className="bb-drill-num">{i + 1}</span>
                <div>
                  <div className="bb-drill-en">{row.en}</div>
                  <div className="bb-drill-es">{row.es}</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function DrillsScreen({ speak, isMember, drills }: { speak: ReturnType<typeof useSpeak>; isMember: boolean; drills: Drill[] }) {
  const [open, setOpen] = useState<string | null>(null);
  const drill = drills.find(d => d.id === open);

  if (!isMember) {
    return (
      <div className="bb-scroll">
        <header className="bb-top">
          <div className="bb-kicker">Guiones listos</div>
          <h1 className="bb-h1">Ejercicios</h1>
        </header>
        <div className="bb-locked">
          <div className="bb-locked-icon">🔒</div>
          <h3>Acceso para miembros</h3>
          <p>Los guiones de ejercicios completos en inglés son exclusivos de la comunidad.</p>
          <a href="https://www.skool.com/jorge-lorenzo-coach/plans" target="_blank" rel="noopener noreferrer">Unirse a la comunidad</a>
        </div>
      </div>
    );
  }

  if (drill) return <DrillScript drill={drill} speak={speak} back={() => setOpen(null)} />;

  return (
    <div className="bb-scroll">
      <header className="bb-top">
        <div className="bb-kicker">Guiones listos</div>
        <h1 className="bb-h1">Ejercicios</h1>
      </header>
      <div className="bb-pad">
        <p className="bb-lead">Explica un ejercicio entero en inglés, paso a paso. Pulsa <strong>Leer todo</strong> y sígueme.</p>
        {drills.map(d => (
          <button key={d.id} className="bb-row bb-card drill" onClick={() => setOpen(d.id)}>
            <div className="bb-drill-icon"><Icon name="drills" size={22}/></div>
            <div className="bb-row-main">
              <div className="bb-row-en">{d.en}</div>
              <div className="bb-row-es">{d.es}</div>
              <div className="bb-drill-meta">{d.meta}</div>
            </div>
            <Icon name="chev" size={20}/>
          </button>
        ))}
      </div>
    </div>
  );
}

function useAnswer(onProgress: (id: string, p: Progress) => void) {
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const pending = useRef(false);
  async function save(id: string, correct: boolean) {
    if (pending.current) return false;
    pending.current = true;
    setSaving(true);
    setFailed(false);
    try {
      const row = await saveEcProgress(id, correct);
      onProgress(id, row);
      return true;
    } catch {
      setFailed(true);
      return false;
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }
  const alert = failed && <p className="bb-lead" role="alert">No se ha guardado la respuesta. Vuelve a intentarlo.</p>;
  return { save, saving, alert };
}

function FlashMode({ speak, terms: deck, progressMap, onProgress }: {
  speak: ReturnType<typeof useSpeak>;
  terms: Concept[];
  progressMap: Map<string, Progress>;
  onProgress: (id: string, p: Progress) => void;
}) {
  const { save, saving, alert } = useAnswer(onProgress);
  const [i, setI] = useState(0);
  const [flip, setFlip] = useState(false);
  const [fading, setFading] = useState(false);
  const [known, setKnown] = useState(0);

  const card = deck[i % deck.length];
  const progress = progressMap.get(card?.id);
  const next = async (correct: boolean) => {
    if (!card || !flip || fading || !await save(card.id, correct)) return;
    if ((i + 1) % deck.length === 0) setKnown(0);
    else if (correct) setKnown(k => k + 1);
    setFlip(false);
    setFading(true);
    setTimeout(() => { setI(v => v + 1); setFading(false); }, 320);
  };

  if (!card) return null;

  return (
    <div className={"bb-practice" + (card.type === "phrase" ? " bb-long" : "")}>
      <div className="bb-prog"><span style={{ width: `${((i % deck.length) / deck.length) * 100}%` }}/></div>
      <div className="bb-prog-label">{(i % deck.length) + 1} / {deck.length} · {known} acertadas</div>
      <div className={"bb-flash" + (flip ? " flipped" : "")} role={flip ? undefined : "button"} tabIndex={flip ? -1 : 0}
        onKeyDown={e => { if (!flip && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); e.currentTarget.click(); } }}
        onClick={() => { if (!flip && !fading) { setFlip(true); speak(card.en); } }}>
        <div className="bb-flash-inner">
          <div className="bb-flash-face front" inert={flip}>
            {!fading && <>
              <div className="bb-flash-tag">Dilo en inglés</div>
              <div className="bb-flash-es">{card.es}</div>
              <div className="bb-flash-hint">Toca para ver la respuesta</div>
            </>}
          </div>
          <div className="bb-flash-face back" inert={!flip}>
            <div className="bb-flash-tag">{card.category}</div>
            <div className="bb-flash-en">{card.en}</div>
            {card.say && <div className="bb-say big">{card.say}</div>}
            <div style={{ fontSize: "12px", color: "#6C7382", marginTop: "8px" }}>Nivel {progress?.level ?? 0}/4 · Racha de {progress?.streak ?? 0}</div>
            <div className="bb-flash-speak"><SpeakBtn text={card.en} speak={speak} big/></div>
          </div>
        </div>
      </div>
      {alert}
      <div className={"bb-rate" + (flip ? " show" : "")} inert={!flip || saving}>
        <button className="bb-rate-btn again" onClick={() => next(false)}><Icon name="refresh" size={18}/> Otra vez</button>
        <button className="bb-rate-btn got" onClick={() => next(true)}><Icon name="check" size={18}/> La sé</button>
      </div>
    </div>
  );
}

function ListenMode({ speak, terms: deck, onProgress, onNext }: {
  onNext?: () => void;
  speak: ReturnType<typeof useSpeak>;
  terms: Concept[];
  progressMap: Map<string, Progress>;
  onProgress: (id: string, p: Progress) => void;
}) {
  const { save, saving, alert } = useAnswer(onProgress);
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<Concept | null>(null);

  const correct = deck[i % deck.length];
  const options = useMemo(() => {
    if (!correct) return [];
    const different = new Map(deck.filter(d => d.es !== correct.es && d.en !== correct.en).map(d => [d.es, d]));
    const others = shuffle(Array.from(different.values())).slice(0, 2);
    return shuffle([correct, ...others]);
  }, [deck, correct]);

  useEffect(() => {
    if (!correct) return;
    const t = setTimeout(() => speak(correct.en), 280);
    return () => clearTimeout(t);
  }, [i, correct, speak]);

  const pick = async (o: Concept) => {
    if (picked || !correct || saving) return;
    if (await save(correct.id, o.es === correct.es)) setPicked(o);
  };

  const next = () => { setPicked(null); setI(v => v + 1); onNext?.(); };

  if (!correct) return null;

  return (
    <div className="bb-practice">
      <div className="bb-listen-q">
        <div className="bb-flash-tag">¿Qué he dicho?</div>
        <button className="bb-listen-play" onClick={() => speak(correct.en)}>
          <Icon name="speaker" size={30}/> <span>Escuchar de nuevo</span>
        </button>
      </div>
      {alert}
      <div className="bb-opts" inert={saving}>
        {options.map((o) => {
          let cls = "bb-opt";
          if (picked) {
            if (o.es === correct.es) cls += " right";
            else if (o.es === picked.es) cls += " wrong";
            else cls += " dim";
          }
          return <button key={o.id} className={cls} onClick={() => pick(o)}>{o.es}</button>;
        })}
      </div>
      {picked && (
        <div className="bb-listen-foot">
          <div className="bb-listen-ans">{correct.en} {correct.say && <span className="bb-say">{correct.say}</span>}</div>
          <button className="bb-rate-btn got" onClick={next}>Siguiente <Icon name="chev" size={16}/></button>
        </div>
      )}
    </div>
  );
}

// Mantener el orden de la sesión mientras cambia el progreso de cada ficha.
function PracticeDeck({ speak, terms, progressMap, onProgress, mode }: {
  speak: ReturnType<typeof useSpeak>;
  terms: Concept[];
  progressMap: Map<string, Progress>;
  onProgress: (id: string, p: Progress) => void;
  mode: "flash" | "listen";
}) {
  const [deck] = useState(() => {
    if (terms[0].type === "term") return shuffle(terms).slice(0, 20);
    const due = (c: Concept) => Date.parse(progressMap.get(c.id)?.next_review ?? "") || 0;
    const now = Date.now();
    const priority = (c: Concept) => {
      const row = progressMap.get(c.id);
      if (due(c) > now) return 2;
      return row?.attempts && !row.streak ? 0 : 1;
    };
    return shuffle(terms).sort((a, b) => priority(a) - priority(b) || due(a) - due(b)).slice(0, 3);
  });
  const [answered, setAnswered] = useState(0);
  const [round, setRound] = useState(0);
  const advance = () => { if (deck[0].type === "phrase") setAnswered(n => n + 1); };
  if (answered === deck.length) return (
    <div className="bb-card bb-finish" role="status">
      <h2>Repaso completado</h2>
      <p>{answered === 1 ? "Una frase repasada" : `${answered} frases repasadas`}. Progreso guardado.</p>
      <button className="bb-cta" onClick={() => { setAnswered(0); setRound(n => n + 1); }}>Repetir estas tarjetas</button>
    </div>
  );
  const shared = { speak, terms: deck, progressMap, onProgress };
  return mode === "listen"
    ? <ListenMode key={round} {...shared} onNext={advance} />
    : <FlashMode key={round} {...shared} onProgress={(id, row) => { onProgress(id, row); advance(); }} />;
}

function PracticeScreen({ speak, terms, progressMap, onProgress, isMember, personal, mine, onMine, selection }: CollectionProps & {
  selection?: Concept[];
  speak: ReturnType<typeof useSpeak>;
  terms: Concept[];
  progressMap: Map<string, Progress>;
  onProgress: (id: string, p: Progress) => void;
  isMember: boolean;
}) {
  const [mode, setMode] = useState<"flash" | "listen">("flash");

  const cards = mine && personal ? selection ?? personal : terms;
  const canListen = new Set(cards.map(c => c.es)).size > 1 && new Set(cards.map(c => c.en)).size > 1;
  const active = canListen ? mode : "flash";
  if (!isMember) {
    return (
      <div className="bb-scroll">
        <header className="bb-top">
          <div className="bb-kicker">Tu sesión de inglés</div>
          <h1 className="bb-h1">Práctica</h1>
        </header>
        <div className="bb-locked">
          <div className="bb-locked-icon">🔒</div>
          <h3>Acceso para miembros</h3>
          <p>Las tarjetas de práctica con repetición espaciada son exclusivas de la comunidad.</p>
          <a href="https://www.skool.com/jorge-lorenzo-coach/plans" target="_blank" rel="noopener noreferrer">Unirse a la comunidad</a>
        </div>
      </div>
    );
  }

  return (
    <div className="bb-scroll">
      <header className="bb-top">
        <div className="bb-kicker">Tu sesión de inglés</div>
        <h1 className="bb-h1">Práctica</h1>
      </header>
      <div className="bb-pad">
        <Collection personal={personal} mine={mine} onMine={onMine} base="Vocabulario" />
        {mine && selection && <button className="bb-clear-filter" onClick={() => onMine(true)}>
          {selection.length} {selection.length === 1 ? "coincidencia" : "coincidencias"} · Quitar filtro
        </button>}
        {canListen && <div className="bb-seg" role="group" aria-label="Modo de práctica">
          <button className={active === "flash" ? "on" : ""} aria-pressed={active === "flash"} onClick={() => setMode("flash")}>Tarjetas</button>
          <button className={active === "listen" ? "on" : ""} aria-pressed={active === "listen"} onClick={() => setMode("listen")}>Escucha</button>
        </div>}
        {cards.length > 0 ? <PracticeDeck key={String(mine) + active + (selection ? "-filtered" : "")} mode={active} speak={speak} terms={cards}
          progressMap={progressMap} onProgress={onProgress} /> : <p className="bb-lead">No hay tarjetas disponibles.</p>}
      </div>
    </div>
  );
}

// ─── Main app ─────────────────────────────────────────────────────────────────

const TABS = [
  { id: "home", label: "Hoy", icon: "home" },
  { id: "vocab", label: "Vocab", icon: "vocab" },
  { id: "phrases", label: "Frases", icon: "phrases" },
  { id: "drills", label: "Drills", icon: "drills" },
  { id: "practice", label: "Práctica", icon: "practice" },
];

export default function EnglishClient({ showTeacher, personal: original, progressAvailable, userAccessLevel, concepts, initialProgress, drills }: Props) {
  const [mine, setMine] = useState(false);
  const [selection, setSelection] = useState<Concept[]>();
  function chooseCollection(value: boolean) {
    setSelection(undefined);
    setMine(value);
  }
  const router = useRouter();
  const [added, setAdded] = useState<Concept[]>([]);
  const personal = useMemo(() => original && [...added.filter(x => !original.some(y => x.id === y.id)), ...original], [original, added]);
  const hasLibrary = original !== undefined;
  useEffect(() => {
    if (!hasLibrary) return;
    // Pick up phrases saved from ChatGPT or the Mac when returning to the site.
    const refresh = () => { if (!document.hidden) router.refresh(); };
    document.addEventListener("visibilitychange", refresh);
    return () => document.removeEventListener("visibilitychange", refresh);
  }, [router, hasLibrary]);
  const [tab, setTab] = useState("home");
  const [updates, setUpdates] = useState(new Map<string, Progress>());
  const progressMap = useMemo(() => {
    const m = new Map<string, Progress>();
    initialProgress.forEach(p => m.set(p.concept_id, p));
    for (const [id, row] of updates) {
      if ((m.get(id)?.attempts ?? -1) < row.attempts) m.set(id, row);
    }
    return m;
  }, [initialProgress, updates]);

  const speak = useSpeak(mine && personal?.length && (tab === "practice" || tab === "phrases") ? personal : concepts);
  const isMember = userAccessLevel === "member";

  const terms = useMemo(() => concepts.filter(c => c.type === "term"), [concepts]);
  const phrases = useMemo(() => concepts.filter(c => c.type === "phrase"), [concepts]);

  const handleProgress = useCallback((id: string, p: Progress) => {
    setUpdates(m => new Map(m).set(id, p));
  }, []);

  const screen: Record<string, React.ReactNode> = {
    home: <HomeScreen showTeacher={showTeacher} libraryCount={personal?.length} go={target => {
      chooseCollection(target === "mine");
      setTab(target === "mine" ? "phrases" : target);
    }} speak={speak} terms={terms} phrases={phrases} />,
    vocab: <VocabScreen speak={speak} concepts={concepts} />,
    phrases: <PhrasesScreen speak={speak} concepts={concepts} personal={personal} mine={mine} onMine={chooseCollection}
      progress={progressAvailable ? progressMap : undefined}
      onSaved={item => setAdded(list => [item, ...list])}
      practice={isMember ? matches => { setSelection(matches); setTab("practice"); } : undefined} />,
    drills: <DrillsScreen speak={speak} isMember={isMember} drills={drills} />,
    practice: <PracticeScreen selection={selection} personal={personal} mine={mine} onMine={chooseCollection} speak={speak} terms={terms} progressMap={progressMap} onProgress={handleProgress} isMember={isMember} />,
  };

  return (
    <div className="bb-wrap">
      <div className="bb-app">
        <div className="bb-app-body">{screen[tab]}</div>
        <div className="bb-tabs" role="tablist">
          {TABS.map(t => (
            <button key={t.id} className={"bb-tab" + (tab === t.id ? " on" : "")} onClick={() => { if (t.id !== "practice") setSelection(undefined); setTab(t.id); }}>
              <Icon name={t.icon} size={23} stroke={tab === t.id ? 2.4 : 1.9} />
              <span>{t.label}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
