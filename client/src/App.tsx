import { Component, Fragment, useCallback, useMemo, useRef, useState, useEffect, useId, type ReactNode, type Dispatch, type SetStateAction, type PointerEvent as ReactPointerEvent, type ChangeEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SafeAreaTopScrim } from "@hatch/space-sdk/client";
import { api } from "./api";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { GENERAL_LESSONS, IBGE_LESSONS, FLASHCARDS, SUBJECTS, EXAMS, type SubjectId, type Lesson, type Question, type Flashcard, type ExamDef } from "./data/content";
import { Home, Target, MessageSquare, FileText, Layers, BookOpen, Quote, ChevronRight, ChevronDown, ArrowLeft, ArrowRight, Check, X, RotateCcw, Send, Trash2, Pencil, Eraser, Sparkles, Undo2, Plus, Minus, Play, Pause, Headphones, Rewind, FastForward, Network, Settings2, GraduationCap, Upload, Wand2, Search, ExternalLink } from "lucide-react";
const FIELDS = actionFields<typeof Actions>();

type Tab = "inicio" | "concurso" | "chat" | "simulados" | "frases" | "flashcards" | "materias" | SubjectId;
const TABS: { id: Tab; label: string; Icon: typeof Home }[] = [
  { id: "inicio", label: "Início", Icon: Home },
  { id: "concurso", label: "Concurso", Icon: Target },
  { id: "chat", label: "Chat", Icon: MessageSquare },
  { id: "simulados", label: "Simulado", Icon: FileText },
  { id: "frases", label: "Frases", Icon: Quote },
  { id: "flashcards", label: "Cards", Icon: Layers },
  { id: "materias", label: "Matérias", Icon: BookOpen },
];
const SUBJECT_IDS = SUBJECTS.map(s => s.id) as string[];
const subjName = (id: string) => SUBJECTS.find(s => s.id === id)?.name ?? id;
const subjColor = (id: string) => SUBJECTS.find(s => s.id === id)?.color ?? "#173F5F";
const isSubjectTab = (t: Tab): t is SubjectId => SUBJECT_IDS.includes(t);

function shuffle<T>(arr: T[]): T[] { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const t = a[i]!; a[i] = a[j]!; a[j] = t; } return a; }

// ---------- Pacote prático do concurso (gerado no servidor) ----------
interface PackLessonData { title: string; minutes: number; body: string[]; keyPoints: string[]; questions: Question[]; questionsQuality?: number; }
interface ExamPackData { overview: string; specificTopics: string[]; subjects: string[]; lessons: PackLessonData[]; flashcards: { front: string; back: string }[]; }
function parsePack(json: string): ExamPackData | null {
  try {
    const o = JSON.parse(json) as Record<string, unknown> | null;
    if (!o || typeof o !== "object") return null;
    // O pacote salvo pode vir de uma versão antiga do formato: cada campo é
    // conferido e o que estiver incompatível é descartado ou ganha um
    // padrão seguro, em vez de derrubar a tela da aula ao abrir
    // (body/keyPoints/questions que não são listas de texto quebravam a
    // renderização da aula de Conhecimentos Específicos).
    const strArr = (v: unknown): string[] => (Array.isArray(v) ? v.filter((s): s is string => typeof s === "string") : []);
    const lessons: PackLessonData[] = (Array.isArray(o.lessons) ? o.lessons : [])
      .filter((l): l is Record<string, unknown> => !!l && typeof l === "object")
      .map(l => ({
        title: typeof l.title === "string" && l.title ? l.title : "Aula",
        minutes: typeof l.minutes === "number" && l.minutes > 0 ? l.minutes : 10,
        body: strArr(l.body),
        keyPoints: strArr(l.keyPoints),
        questionsQuality: l.questionsQuality === 1 ? 1 : 0,
        questions: (Array.isArray(l.questions) ? l.questions : [])
          .filter((q): q is Record<string, unknown> => !!q && typeof q === "object")
          .map(q => {
            const options = strArr(q.options);
            const answer = typeof q.answer === "number" && Number.isInteger(q.answer) && q.answer >= 0 && q.answer < options.length ? q.answer : 0;
            return {
              q: typeof q.q === "string" ? q.q : "",
              options,
              answer,
              explain: typeof q.explain === "string" ? q.explain : "",
              topic: typeof q.topic === "string" ? q.topic : "",
            };
          })
          .filter(q => q.q && q.options.length >= 2),
      }))
      .filter(l => l.body.length > 0);
    const flashcards = (Array.isArray(o.flashcards) ? o.flashcards : [])
      .filter((c): c is Record<string, unknown> => !!c && typeof c === "object" && typeof c.front === "string" && typeof c.back === "string")
      .map(c => ({ front: c.front as string, back: c.back as string }));
    return {
      overview: typeof o.overview === "string" ? o.overview : "",
      specificTopics: strArr(o.specificTopics),
      subjects: strArr(o.subjects),
      lessons,
      flashcards,
    };
  } catch { return null; }
}
function parseSubjectsJson(json: string): SubjectId[] {
  try {
    const arr = JSON.parse(json) as unknown;
    if (!Array.isArray(arr)) return [];
    return arr.filter((s): s is SubjectId => typeof s === "string" && SUBJECT_IDS.includes(s));
  } catch { return []; }
}

// Renderizador de Markdown simples para as respostas do tutor: **negrito**,
// *itálico* (ou _itálico_), `código`, títulos # / ## / ###, listas com "-" ou
// numeradas, citações com ">" e parágrafos. Sem biblioteca externa.
function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*\n]+\*|_[^_\n]+_|`[^`]+`)/g);
  return parts.map((part, i) => {
    const key = `${keyPrefix}-${i}`;
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) return <strong key={key}>{part.slice(2, -2)}</strong>;
    if ((part.startsWith("*") && part.endsWith("*") && part.length > 2) || (part.startsWith("_") && part.endsWith("_") && part.length > 2)) return <em key={key}>{part.slice(1, -1)}</em>;
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) return <code key={key} className="bg-[var(--surface2)] rounded px-1 py-0.5 text-[0.9em]">{part.slice(1, -1)}</code>;
    return <Fragment key={key}>{part}</Fragment>;
  });
}

function Markdown({ text }: { text: string }) {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const blocks: ReactNode[] = [];
  let para: string[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;
  const flushPara = () => { if (para.length) { const content = para.join(" "); blocks.push(<p key={`p-${blocks.length}`} className="mb-2 last:mb-0">{renderInline(content, `p-${blocks.length}`)}</p>); para = []; } };
  const flushList = () => { if (list) { const items = list.items; const Tag = list.ordered ? "ol" : "ul"; blocks.push(<Tag key={`l-${blocks.length}`} className={`${list.ordered ? "list-decimal" : "list-disc"} pl-5 mb-2 last:mb-0 space-y-1`}>{items.map((it, i) => <li key={i}>{renderInline(it, `li-${blocks.length}-${i}`)}</li>)}</Tag>); list = null; } };
  lines.forEach(raw => {
    const line = raw.trim();
    const heading = /^(#{1,4})\s+(.*)$/.exec(line);
    const ulItem = /^[-•*]\s+(.*)$/.exec(line);
    const olItem = /^\d{1,3}[.)]\s+(.*)$/.exec(line);
    if (!line) { flushPara(); flushList(); return; }
    if (heading) {
      flushPara(); flushList();
      const level = heading[1]!.length;
      const cls = level <= 1 ? "text-lg font-extrabold mt-3 mb-1.5 first:mt-0" : level === 2 ? "text-base font-extrabold mt-3 mb-1.5 first:mt-0" : "text-[15px] font-bold mt-2.5 mb-1 first:mt-0";
      blocks.push(<p key={`h-${blocks.length}`} className={cls}>{renderInline(heading[2]!, `h-${blocks.length}`)}</p>);
      return;
    }
    if (/^(-{3,}|\*{3,})$/.test(line)) { flushPara(); flushList(); blocks.push(<hr key={`hr-${blocks.length}`} className="my-3 border-[var(--border)]" />); return; }
    if (line.startsWith("> ")) { flushPara(); flushList(); blocks.push(<blockquote key={`bq-${blocks.length}`} className="border-l-4 border-[var(--border)] pl-3 mb-2 last:mb-0 italic">{renderInline(line.slice(2), `bq-${blocks.length}`)}</blockquote>); return; }
    if (ulItem) { flushPara(); if (!list || list.ordered) { flushList(); list = { ordered: false, items: [] }; } list.items.push(ulItem[1]!); return; }
    if (olItem) { flushPara(); if (!list || !list.ordered) { flushList(); list = { ordered: true, items: [] }; } list.items.push(olItem[1]!); return; }
    flushList();
    para.push(line);
  });
  flushPara(); flushList();
  return <div>{blocks}</div>;
}

// Corpo de aula: as aulas antigas guardavam parágrafos longos com muitos
// fatos encadeados (texto "embolado"). A correção principal é nos dados
// (reformatFlashcardLessons reescreve o corpo salvo no formato novo); esta
// quebra é a rede de segurança da exibição para qualquer parágrafo longo
// sem marcação que ainda exista: frases viram blocos de até ~300 caracteres
// e fatos encadeados por "; " numa frase longa viram frases separadas — só
// na exibição, sem tocar no texto salvo. Tudo passa pelo Markdown do
// espaço, para subtítulos (##), negritos e listas aparecerem formatados.
function splitLongParagraph(p: string): string[] {
  if (p.length <= 400 || p.includes("**") || /^\s*(#|[-•*]\s|>\s)/m.test(p)) return [p];
  const marked = p.replace(/([.!?])\s+(?=[A-ZÀ-ÚÂÊÍÓÔÕÚÇ"“(])/g, "$1");
  const sentences = marked.split("").map(s => s.trim()).filter(Boolean);
  const units = sentences.flatMap(s => {
    if (s.length <= 300 || !s.includes("; ")) return [s];
    const parts = s.split(/;\s+/).map(t => t.trim()).filter(Boolean);
    if (parts.length < 2) return [s];
    return parts.map((t, i) => {
      const cap = t.charAt(0).toUpperCase() + t.slice(1);
      return i < parts.length - 1 && !/[.!?]$/.test(cap) ? `${cap}.` : cap;
    });
  });
  if (units.length < 2) return [p];
  const chunks: string[] = [];
  let cur = "";
  for (const u of units) {
    if (cur && cur.length + u.length + 1 > 300) { chunks.push(cur); cur = u; }
    else cur = cur ? `${cur} ${u}` : u;
  }
  if (cur) chunks.push(cur);
  return chunks.length > 1 ? chunks : [p];
}

function LessonBody({ body }: { body: string[] }) {
  const text = body.flatMap(splitLongParagraph).join("\n\n");
  return (
    <div className="text-[15px] leading-relaxed">
      <Markdown text={text} />
    </div>
  );
}

// ---------- Aula em voz (voz neural, padrão Podcasts) ----------
// Cada aula escrita tem a sua AULA EM VOZ COMPLETA sobre o tema: roteiro
// didático próprio (explicação falada, exemplos, pegadinhas, macetes),
// narrado no servidor com a mesma voz neural do espaço Podcasts — não a
// voz do aparelho lendo o texto. Na primeira abertura a geração começa em
// segundo plano (estado "gerando…", sem travar a aula); pronta, fica salva
// no servidor e toca na hora nas próximas aberturas. Falha mostra erro com
// "tentar de novo". O selo OUVIDA é salvo no servidor ao terminar.
type VoiceLessonData = Awaited<ReturnType<typeof api.voiceLessonForLesson>>["lesson"];

function fmtAudioTime(secs: number): string {
  if (!Number.isFinite(secs) || secs < 0) return "0:00";
  const m = Math.floor(secs / 60);
  const s = Math.floor(secs % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

function LessonVoice({ lessonKey, subjectLabel, title, body, keyPoints }: {
  lessonKey: string; subjectLabel: string; title: string; body: string[]; keyPoints: string[];
}) {
  const qc = useQueryClient();
  const sourceText = useMemo(
    () => `${body.join("\n\n")}\n\nPontos-chave:\n${keyPoints.map(k => `- ${k}`).join("\n")}`.slice(0, 12000),
    [body, keyPoints]
  );
  const query = useQuery({
    queryKey: ["voice-lesson", lessonKey],
    queryFn: () => api.voiceLessonForLesson({ lessonKey, subject: subjectLabel, title, sourceText }),
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: 1,
    networkMode: "always",
    refetchInterval: (q) => (q.state.data?.lesson.status === "generating" ? 5000 : false),
  });
  const lesson = query.data?.lesson;
  const retry = useMutation({
    mutationFn: async (id: string) => await api.retryVoiceLesson({ id }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["voice-lesson", lessonKey] }),
  });

  if (query.isPending) {
    return (
      <div className="bg-[var(--surface2)] rounded-lg px-3 py-2.5 mt-3" role="status">
        <span className="flex items-center gap-1.5 text-sm font-bold"><Headphones size={14} className="text-[var(--accent)]" aria-hidden /> Aula em voz</span>
        <span className="font-mono-tech text-[11px] text-[var(--dim)] block mt-0.5">Preparando…</span>
      </div>
    );
  }
  if (query.error || !lesson) {
    return (
      <div className="bg-[var(--surface2)] rounded-lg px-3 py-2.5 mt-3">
        <span className="flex items-center gap-1.5 text-sm font-bold"><Headphones size={14} className="text-[var(--accent)]" aria-hidden /> Aula em voz</span>
        <p className="text-sm text-[var(--danger)] mt-1" role="alert">Não consegui carregar a aula em voz agora.</p>
        <button onClick={() => query.refetch()} className="mt-2 bg-[var(--accent)] text-[var(--accent-text)] font-bold rounded-lg px-3.5 py-2 text-sm inline-flex items-center gap-1.5" aria-label="Tentar carregar a aula em voz de novo">
          <RotateCcw size={14} aria-hidden /> Tentar de novo
        </button>
      </div>
    );
  }
  if (lesson.status === "generating") {
    return (
      <div className="bg-[var(--surface2)] rounded-lg px-3 py-2.5 mt-3" role="status">
        <span className="flex items-center gap-1.5 text-sm font-bold"><Headphones size={14} className="text-[var(--accent)]" aria-hidden /> Aula em voz</span>
        <span className="font-mono-tech text-[11px] text-[var(--dim)] block mt-0.5">Gerando a aula em voz em segundo plano… pode continuar estudando; ela aparece aqui quando ficar pronta.</span>
      </div>
    );
  }
  if (lesson.status === "error" || !lesson.audioUrl) {
    return (
      <div className="bg-[var(--surface2)] rounded-lg px-3 py-2.5 mt-3">
        <span className="flex items-center gap-1.5 text-sm font-bold"><Headphones size={14} className="text-[var(--accent)]" aria-hidden /> Aula em voz</span>
        <p className="text-sm text-[var(--danger)] mt-1" role="alert">{lesson.message || "Não consegui gerar a aula em voz agora."}</p>
        <button onClick={() => retry.mutate(lesson.id)} disabled={retry.isPending}
          className="mt-2 bg-[var(--accent)] text-[var(--accent-text)] font-bold rounded-lg px-3.5 py-2 text-sm inline-flex items-center gap-1.5 disabled:opacity-50"
          aria-label="Tentar gerar a aula em voz de novo">
          <RotateCcw size={14} aria-hidden /> {retry.isPending ? "Tentando…" : "Tentar de novo"}
        </button>
        {retry.error && <p className="text-sm text-[var(--danger)] mt-1.5" role="alert">Falha ao tentar de novo. Toque outra vez em alguns segundos.</p>}
      </div>
    );
  }
  return <VoiceLessonPlayer key={lesson.id} lesson={lesson} lessonKey={lessonKey} />;
}

function VoiceLessonPlayer({ lesson, lessonKey }: { lesson: VoiceLessonData; lessonKey: string }) {
  const qc = useQueryClient();
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(lesson.durationSeconds ?? 0);
  const [rate, setRate] = useState(1);
  const [showScript, setShowScript] = useState(false);
  const [audioError, setAudioError] = useState(false);
  const listenedSentRef = useRef(false);

  const markListened = useMutation({
    mutationFn: async () => await api.setVoiceLessonListened({ id: lesson.id, listened: true }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["voice-lesson", lessonKey] }),
  });

  useEffect(() => {
    const audio = audioRef.current;
    return () => { try { audio?.pause(); } catch { /* sair da aula nunca derruba a tela */ } };
  }, []);

  const toggle = () => {
    const audio = audioRef.current;
    if (!audio) return;
    try {
      if (playing) audio.pause();
      else void audio.play().catch(() => setAudioError(true));
    } catch { setAudioError(true); }
  };
  const seekBy = (delta: number) => {
    const audio = audioRef.current;
    if (!audio) return;
    try { audio.currentTime = Math.min(Math.max(0, audio.currentTime + delta), duration || audio.duration || 0); } catch { /* seek é reforço */ }
  };
  const onSeek = (e: ChangeEvent<HTMLInputElement>) => {
    const audio = audioRef.current;
    const value = Number(e.target.value);
    setCurrent(value);
    if (audio) { try { audio.currentTime = value; } catch { /* idem */ } }
  };
  const cycleRate = () => {
    const rates = [1, 1.25, 1.5, 1.75, 2];
    const next = rates[(rates.indexOf(rate) + 1) % rates.length] ?? 1;
    setRate(next);
    const audio = audioRef.current;
    if (audio) { try { audio.playbackRate = next; } catch { /* idem */ } }
  };

  return (
    <div className="bg-[var(--surface2)] rounded-lg px-3 py-2.5 mt-3">
      <audio
        ref={audioRef}
        src={lesson.audioUrl ?? undefined}
        preload="metadata"
        onPlay={() => { setPlaying(true); setAudioError(false); }}
        onPause={() => setPlaying(false)}
        onTimeUpdate={(e) => setCurrent(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => { if (Number.isFinite(e.currentTarget.duration)) setDuration(e.currentTarget.duration); }}
        onEnded={() => {
          setPlaying(false);
          setCurrent(0);
          if (!lesson.listened && !listenedSentRef.current) {
            listenedSentRef.current = true;
            markListened.mutate();
          }
        }}
        onError={() => { setPlaying(false); setAudioError(true); }}
      />
      <div className="flex items-center gap-2">
        <span className="flex-1 min-w-0">
          <span className="flex items-center gap-1.5 text-sm font-bold">
            <Headphones size={14} className="text-[var(--accent)]" aria-hidden /> Aula em voz
            {lesson.listened && (
              <span className="font-mono-tech text-[10px] font-bold uppercase tracking-wider bg-[var(--accent)] text-[var(--accent-text)] rounded px-1.5 py-0.5">Ouvida</span>
            )}
          </span>
          <span className="font-mono-tech text-[10px] text-[var(--dim)] block truncate">{lesson.title}{duration > 0 ? ` · ${fmtAudioTime(duration)}` : ""}</span>
        </span>
        <button onClick={cycleRate} className="font-mono-tech text-xs font-bold border border-[var(--border)] bg-[var(--surface)] rounded-md px-2 py-1.5 shrink-0" aria-label={`Velocidade da aula em voz: ${rate}×. Toque para mudar`}>{rate}×</button>
      </div>
      <div className="flex items-center gap-2 mt-2">
        <button onClick={() => seekBy(-10)} className="w-9 h-9 rounded-full border border-[var(--border)] bg-[var(--surface)] flex items-center justify-center shrink-0" aria-label="Voltar 10 segundos">
          <Rewind size={15} aria-hidden />
        </button>
        <button onClick={toggle} className="w-11 h-11 rounded-full bg-[var(--accent)] text-[var(--accent-text)] flex items-center justify-center shrink-0" aria-label={playing ? "Pausar aula em voz" : "Ouvir a aula em voz"}>
          {playing ? <Pause size={18} aria-hidden /> : <Play size={18} aria-hidden />}
        </button>
        <button onClick={() => seekBy(10)} className="w-9 h-9 rounded-full border border-[var(--border)] bg-[var(--surface)] flex items-center justify-center shrink-0" aria-label="Avançar 10 segundos">
          <FastForward size={15} aria-hidden />
        </button>
        <span className="font-mono-tech text-[11px] text-[var(--dim)] whitespace-nowrap">{fmtAudioTime(current)} / {fmtAudioTime(duration)}</span>
      </div>
      <input
        type="range"
        min={0}
        max={duration > 0 ? Math.floor(duration) : 0}
        step={1}
        value={Math.min(Math.floor(current), duration > 0 ? Math.floor(duration) : 0)}
        onChange={onSeek}
        className="w-full mt-1 accent-[var(--accent)]"
        aria-label="Progresso da aula em voz"
      />
      {audioError && <p className="text-sm text-[var(--danger)] mt-1" role="alert">O áudio não tocou neste aparelho. Toque em ouvir de novo ou reabra a aula.</p>}
      {lesson.script.trim() && (
        <>
          <button onClick={() => setShowScript(v => !v)} aria-expanded={showScript}
            className="mt-1 text-sm font-bold text-[var(--accent)] inline-flex items-center gap-1"
            aria-label={showScript ? "Ocultar transcrição da aula em voz" : "Ver transcrição da aula em voz"}>
            Transcrição <ChevronDown size={15} className={showScript ? "rotate-180" : ""} aria-hidden />
          </button>
          {showScript && (
            <div className="mt-2 space-y-2 text-sm leading-relaxed">
              {lesson.script.split(/\n\s*\n/).map((p, i) => <p key={i}>{p.trim()}</p>)}
            </div>
          )}
        </>
      )}
    </div>
  );
}

// O áudio é acessório: se qualquer coisa nele quebrar no aparelho, some
// só o player (com o aviso) e a aula continua aberta — nunca a tela
// inteira da aula por causa do áudio.
class AudioBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: Error) { console.error("Áudio da aula indisponível:", error); }
  render() {
    if (this.state.failed) {
      return <p className="font-mono-tech text-[11px] text-[var(--dim)] bg-[var(--surface2)] rounded-lg px-3 py-2 mt-3">Áudio indisponível neste aparelho.</p>;
    }
    return this.props.children;
  }
}

// ---------- Mapa mental da aula ----------
// Padrão clássico dos mapas mentais: tema central, ramos coloridos dos dois
// lados ligados por curvas e os pontos de cada ramo como nós filhos. O SVG
// tem largura própria (960px) dentro de uma área com rolagem horizontal —
// mapa é diagrama, e assim os textos ficam legíveis no celular.
type MindMapData = Awaited<ReturnType<typeof api.getMindMap>>;
const MAP_COLORS = ["#E11D48", "#EA580C", "#D97706", "#16A34A", "#0891B2", "#2563EB", "#7C3AED", "#C026D3"];

function wrapLabel(text: string, maxChars: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let cur = "";
  for (const w0 of words) {
    const w = w0.length > maxChars + 6 ? `${w0.slice(0, maxChars + 5)}…` : w0;
    if (cur && cur.length + 1 + w.length > maxChars) { lines.push(cur); cur = w; }
    else cur = cur ? `${cur} ${w}` : w;
  }
  if (cur) lines.push(cur);
  return (lines.length ? lines : [text]).slice(0, 3);
}

function MindMapSvg({ map }: { map: MindMapData }) {
  const W = 1040, CX = 520, CENTER_W = 210, BR_W = 176, CH_W = 188;
  const centerLines = wrapLabel(map.center, 20);
  const centerH = centerLines.length * 21 + 26;
  interface MChild { lines: string[]; h: number }
  interface MBranch { lines: string[]; h: number; color: string; children: MChild[]; blockH: number; childrenH: number }
  const branches: MBranch[] = map.branches.map((b, i) => {
    const lines = wrapLabel(b.title, 18);
    const h = lines.length * 20 + 20;
    const children = b.points.map(p => { const cl = wrapLabel(p, 24); return { lines: cl, h: cl.length * 17 + 14 }; });
    const childrenH = children.length ? children.reduce((s, c) => s + c.h, 0) + 7 * (children.length - 1) : 0;
    return { lines, h, color: MAP_COLORS[i % MAP_COLORS.length]!, children, blockH: Math.max(h, childrenH), childrenH };
  });
  const rightCount = Math.ceil(branches.length / 2);
  const sides: { list: MBranch[]; dir: 1 | -1 }[] = [
    { list: branches.slice(0, rightCount), dir: 1 },
    { list: branches.slice(rightCount), dir: -1 },
  ];
  const sideHeight = (list: MBranch[]) => list.reduce((s, b) => s + b.blockH, 0) + 30 * Math.max(0, list.length - 1);
  const H = Math.max(sideHeight(sides[0]!.list), sideHeight(sides[1]!.list), centerH) + 36;
  const CY = H / 2;
  const svgH = Math.round((H * 960) / W);
  return (
    <div className="overflow-x-auto rounded-lg border border-[var(--border)] bg-[var(--surface)]">
      <svg width={960} height={svgH} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Mapa mental: ${map.center}`} className="block">
        {sides.map((side, si) => {
          let cursor = (H - sideHeight(side.list)) / 2;
          return side.list.map((b, bi) => {
            const blockTop = cursor;
            cursor += b.blockH + 30;
            const brX = side.dir === 1 ? CX + 104 : CX - 104 - BR_W;
            const brY = blockTop + (b.blockH - b.h) / 2;
            const brCY = brY + b.h / 2;
            const chX = side.dir === 1 ? brX + BR_W + 44 : brX - 44 - CH_W;
            let childCursor = blockTop + (b.blockH - b.childrenH) / 2;
            const centerEdgeX = side.dir === 1 ? CX + CENTER_W / 2 : CX - CENTER_W / 2;
            const brEdgeX = side.dir === 1 ? brX : brX + BR_W;
            return (
              <g key={`${si}-${bi}`}>
                <path d={`M ${centerEdgeX} ${CY} C ${centerEdgeX + side.dir * 52} ${CY}, ${brEdgeX - side.dir * 52} ${brCY}, ${brEdgeX} ${brCY}`} fill="none" stroke={b.color} strokeWidth={4} strokeLinecap="round" opacity={0.85} />
                {b.children.map((c, ci) => {
                  const chY = childCursor;
                  childCursor += c.h + 7;
                  const chCY = chY + c.h / 2;
                  const fromX = side.dir === 1 ? brX + BR_W : brX;
                  const toX = side.dir === 1 ? chX : chX + CH_W;
                  return (
                    <g key={ci}>
                      <path d={`M ${fromX} ${brCY} C ${fromX + side.dir * 22} ${brCY}, ${toX - side.dir * 22} ${chCY}, ${toX} ${chCY}`} fill="none" stroke={b.color} strokeWidth={2.5} strokeLinecap="round" opacity={0.55} />
                      <rect x={chX} y={chY} width={CH_W} height={c.h} rx={8} fill={b.color} fillOpacity={0.13} stroke={b.color} strokeOpacity={0.5} />
                      <text textAnchor="middle" fontSize={13} style={{ fill: "var(--text)" }}>
                        {c.lines.map((ln, li) => <tspan key={li} x={chX + CH_W / 2} y={chCY - ((c.lines.length - 1) * 17) / 2 + li * 17} dominantBaseline="central">{ln}</tspan>)}
                      </text>
                    </g>
                  );
                })}
                <rect x={brX} y={brY} width={BR_W} height={b.h} rx={10} fill={b.color} />
                <text textAnchor="middle" fontSize={15} fontWeight={700} fill="#FFFFFF">
                  {b.lines.map((ln, li) => <tspan key={li} x={brX + BR_W / 2} y={brCY - ((b.lines.length - 1) * 20) / 2 + li * 20} dominantBaseline="central">{ln}</tspan>)}
                </text>
              </g>
            );
          });
        })}
        <rect x={CX - CENTER_W / 2} y={CY - centerH / 2} width={CENTER_W} height={centerH} rx={14} style={{ fill: "var(--accent)" }} />
        <text textAnchor="middle" fontSize={16} fontWeight={800} style={{ fill: "var(--accent-text)" }}>
          {centerLines.map((ln, li) => <tspan key={li} x={CX} y={CY - ((centerLines.length - 1) * 21) / 2 + li * 21} dominantBaseline="central">{ln}</tspan>)}
        </text>
      </svg>
    </div>
  );
}

function LessonMindMap({ lessonKey, title, body, keyPoints }: { lessonKey: string; title: string; body: string[]; keyPoints: string[] }) {
  const [open, setOpen] = useState(false);
  const q = useQuery({
    queryKey: ["mindmap", lessonKey, title, body.join("\n").length],
    queryFn: () => api.getMindMap({ lessonKey, title, body, keyPoints }),
    enabled: open,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  return (
    <div className="mt-3">
      <button onClick={() => setOpen(!open)} aria-expanded={open} aria-label={open ? "Fechar mapa mental da aula" : "Abrir mapa mental da aula"} className="w-full border border-[var(--border)] rounded-lg py-2.5 text-sm font-bold inline-flex items-center justify-center gap-1.5">
        <Network size={15} aria-hidden /> Mapa mental {open ? <ChevronDown size={15} aria-hidden /> : <ChevronRight size={15} aria-hidden />}
      </button>
      {open && (
        <div className="mt-2">
          {q.isPending && <p className="text-sm text-[var(--dim)] text-center py-4">Gerando mapa…</p>}
          {q.error && (
            <div className="text-center py-3">
              <p className="text-sm text-[var(--danger)]">Falha ao gerar o mapa.</p>
              <button onClick={() => q.refetch()} className="text-sm font-bold text-[var(--accent)] mt-1" aria-label="Tentar gerar o mapa mental de novo">Tentar de novo</button>
            </div>
          )}
          {q.data && <MindMapSvg map={q.data} />}
        </div>
      )}
    </div>
  );
}

// ---------- Chat da aula ----------
// Chat dentro de cada aula, com o conteúdo dela como contexto do tutor. Ao
// abrir, mostra as opções prontas (mais questões, exemplos, outra explicação,
// resumo, macetes) e o campo livre para qualquer pedido sobre a aula.
const LESSON_CHAT_SUGGESTIONS: { label: string; prompt: string }[] = [
  { label: "Criar mais questões", prompt: "Crie 3 questões novas de múltipla escolha sobre esta aula, com gabarito e explicação." },
  { label: "Dar exemplos", prompt: "Dê exemplos práticos dos principais tópicos desta aula." },
  { label: "Explicar de outra forma", prompt: "Explique o conteúdo desta aula de outra forma, com analogias simples." },
  { label: "Resumir", prompt: "Faça um resumo curto desta aula, só com o essencial." },
  { label: "Macetes", prompt: "Quais macetes e pegadinhas de prova sobre o conteúdo desta aula?" },
];

function LessonChat({ title, body, keyPoints }: { title: string; body: string[]; keyPoints: string[] }) {
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<QChatMsg[]>([]);
  const [text, setText] = useState("");
  const [err, setErr] = useState("");
  const inputId = `lesson-chat-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const ask = useMutation({
    mutationFn: async (payload: Parameters<typeof api.askLesson>[0]) => await api.askLesson(payload),
    onSuccess: r => { setErr(""); setMsgs(m => [...m, { role: "assistant", content: r.reply }]); },
    onError: () => setErr("Falha ao responder."),
  });
  function send(t: string) {
    const trimmed = t.trim();
    if (!trimmed || ask.isPending) return;
    setErr("");
    const history = msgs.slice(-10);
    setMsgs(m => [...m, { role: "user", content: trimmed }]);
    setText("");
    ask.mutate({ title, body, keyPoints, text: trimmed, history });
  }
  return (
    <div className="mt-3">
      <button onClick={() => setOpen(!open)} aria-expanded={open} aria-label={open ? "Fechar chat da aula" : "Abrir chat da aula"} className="w-full border border-[var(--border)] rounded-lg py-2.5 text-sm font-bold inline-flex items-center justify-center gap-1.5">
        <MessageSquare size={15} aria-hidden /> Chat da aula {open ? <ChevronDown size={15} aria-hidden /> : <ChevronRight size={15} aria-hidden />}
      </button>
      {open && (
        <div className="border border-[var(--border)] rounded-lg p-3 mt-2">
          <div className="flex flex-wrap gap-1.5">
            {LESSON_CHAT_SUGGESTIONS.map(s => (
              <button key={s.label} onClick={() => send(s.prompt)} disabled={ask.isPending} className="text-[13px] bg-[var(--surface2)] rounded-full px-3 py-1.5 disabled:opacity-40" aria-label={s.label}>{s.label}</button>
            ))}
          </div>
          {msgs.length > 0 && (
            <div className="space-y-2.5 mt-3">
              {msgs.map((m, i) => (
                <div key={i} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
                  <div className={`max-w-[88%] rounded-xl px-3 py-2 text-sm leading-relaxed ${m.role === "user" ? "bg-[var(--accent)] text-[var(--accent-text)] whitespace-pre-wrap" : "bg-[var(--surface2)]"}`}>{m.role === "user" ? m.content : <Markdown text={m.content} />}</div>
                </div>
              ))}
            </div>
          )}
          {ask.isPending && <p className="text-sm text-[var(--dim)] font-mono-tech mt-2">…</p>}
          {err && <p role="alert" className="text-sm text-[var(--danger)] mt-2">{err}</p>}
          <form className="mt-3" onSubmit={e => { e.preventDefault(); if (!text.trim()) { setErr("Escreva seu pedido."); return; } send(text); }}>
            <label htmlFor={inputId} className="sr-only">Pedido sobre esta aula</label>
            <div className="flex gap-2">
              <input id={inputId} {...FIELDS.askLesson.text} value={text} onChange={e => setText(e.target.value)} placeholder="Peça algo sobre esta aula…" className="flex-1 bg-[var(--surface)] border border-[var(--border)] rounded-lg px-3 py-2 min-w-0 text-sm" />
              <button type="submit" disabled={ask.isPending} className="bg-[var(--accent)] text-[var(--accent-text)] rounded-lg px-3.5 inline-flex items-center disabled:opacity-40" aria-label="Enviar pedido"><Send size={15} aria-hidden /></button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

type SimQ = Question & { subject: SubjectId };
type SimResult = { pct: number; correct: number; evaluation: string };
type QChatMsg = { role: "user" | "assistant"; content: string };
type SketchData = { dataUrl: string; height: number };
// genToken identifica de qual geração em segundo plano este simulado veio:
// é ele que impede a tela de adotar o mesmo simulado pronto duas vezes
// (resetando as respostas) ao sair e voltar.
type SimSession = { quiz: SimQ[]; idx: number; answers: number[]; result: SimResult | null; chats: Record<number, QChatMsg[]>; sketches: Record<number, SketchData>; genToken?: string };
interface SimConfig { count: number; subjects: SubjectId[]; }

const SIM_STORAGE_KEY = "simulado-em-andamento-v2";
const SIM_CFG_KEY = "simulado-config-v1";

function asSimQ(v: unknown): SimQ | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  if (typeof o.q !== "string" || !Array.isArray(o.options) || o.options.length < 2 || !o.options.every(x => typeof x === "string")) return null;
  if (typeof o.answer !== "number" || !Number.isInteger(o.answer) || o.answer < 0 || o.answer >= o.options.length) return null;
  if (typeof o.explain !== "string" || typeof o.topic !== "string") return null;
  if (typeof o.subject !== "string" || !SUBJECT_IDS.includes(o.subject)) return null;
  return { q: o.q, options: o.options as string[], answer: o.answer, explain: o.explain, topic: o.topic, subject: o.subject as SubjectId };
}

function parseSimSession(raw: string, bank: SimQ[]): SimSession | null {
  try {
    const parsed = JSON.parse(raw) as { quiz?: unknown; quizIndices?: unknown; idx?: unknown; answers?: unknown; result?: unknown; chats?: unknown; genToken?: unknown };
    const quiz: SimQ[] = [];
    if (Array.isArray(parsed.quiz) && parsed.quiz.length > 0) {
      for (const item of parsed.quiz) { const q = asSimQ(item); if (!q) return null; quiz.push(q); }
    } else if (Array.isArray(parsed.quizIndices) && parsed.quizIndices.length > 0) {
      for (const i of parsed.quizIndices) {
        if (typeof i !== "number" || !bank[i]) return null;
        quiz.push(bank[i]!);
      }
    } else return null;
    const answers: number[] = [];
    if (Array.isArray(parsed.answers)) parsed.answers.forEach((a, i) => { if (typeof a === "number") answers[i] = a; });
    const idx = typeof parsed.idx === "number" ? Math.min(Math.max(0, parsed.idx), quiz.length - 1) : 0;
    const r = parsed.result as SimResult | null;
    const result = r && typeof r.pct === "number" && typeof r.correct === "number" && typeof r.evaluation === "string" ? r : null;
    const chats: Record<number, QChatMsg[]> = {};
    if (parsed.chats && typeof parsed.chats === "object") {
      Object.entries(parsed.chats as Record<string, unknown>).forEach(([k, v]) => {
        const qi = Number(k);
        if (!Number.isInteger(qi) || qi < 0 || qi >= quiz.length || !Array.isArray(v)) return;
        const msgs: QChatMsg[] = [];
        v.forEach(m => { const mm = m as { role?: unknown; content?: unknown }; if ((mm.role === "user" || mm.role === "assistant") && typeof mm.content === "string") msgs.push({ role: mm.role, content: mm.content }); });
        if (msgs.length) chats[qi] = msgs.slice(-30);
      });
    }
    // Os rascunhos desenhados ficam só em memória (são imagens grandes demais
    // para persistir); ao recarregar a página eles recomeçam vazios.
    return { quiz, idx, answers, result, chats, sketches: {}, genToken: typeof parsed.genToken === "string" && parsed.genToken ? parsed.genToken : undefined };
  } catch { return null; }
}

function loadLocalSimSession(bank: SimQ[]): SimSession | null {
  try {
    const raw = localStorage.getItem(SIM_STORAGE_KEY);
    return raw ? parseSimSession(raw, bank) : null;
  } catch { return null; }
}

function serializeSimSession(session: SimSession): string {
  return JSON.stringify({
    quiz: session.quiz,
    idx: session.idx,
    answers: session.answers.map(a => (typeof a === "number" ? a : null)),
    result: session.result,
    chats: session.chats,
    genToken: session.genToken ?? null,
  });
}

function saveLocalSimSession(session: SimSession | null) {
  try {
    if (!session) { localStorage.removeItem(SIM_STORAGE_KEY); return; }
    localStorage.setItem(SIM_STORAGE_KEY, serializeSimSession(session));
  } catch { /* armazenamento indisponível: o servidor guarda o progresso */ }
}

function loadSimConfig(): SimConfig | null {
  try {
    const raw = localStorage.getItem(SIM_CFG_KEY);
    if (!raw) return null;
    const o = JSON.parse(raw) as { count?: unknown; subjects?: unknown };
    const count = typeof o.count === "number" && Number.isInteger(o.count) && o.count >= 5 && o.count <= 30 ? o.count : 15;
    const subjects = Array.isArray(o.subjects) ? o.subjects.filter((s): s is SubjectId => typeof s === "string" && SUBJECT_IDS.includes(s)) : [];
    return subjects.length ? { count, subjects } : null;
  } catch { return null; }
}
function saveSimConfig(cfg: SimConfig) {
  try { localStorage.setItem(SIM_CFG_KEY, JSON.stringify(cfg)); } catch { /* sem persistência local, sem problema */ }
}

// Onde o aluno está (aba, aula aberta nas Matérias/trilhas e rolagem),
// guardado para atualizar a página DENTRO da aula: sem isso, o refresh
// zerava o estado de navegação e voltava para a tela inicial. Fica no
// localStorage porque é só posição de tela — se o webview limpar o
// armazenamento ao fechar o espaço, ele reabre no Início, como antes.
const NAV_STORAGE_KEY = "navegacao-v1";
interface NavState { tab: Tab; fcGroup: string | null; fcLessonId: string | null; openLessonId: string | null; scrollY: number; savedAt: number; }
// O lugar guardado só vale por algumas horas: atualizar a página ou voltar
// no mesmo dia restaura a aula, mas abrir o espaço depois disso começa no
// Início. Sem validade, um estado guardado apontando para uma aula que não
// carrega prendia o aluno nela a cada abertura do espaço. Estados antigos,
// sem o carimbo de quando foram guardados, são descartados pelo mesmo
// motivo — o espaço abre no Início e o lugar passa a ser guardado de novo.
// O lugar também é guardado no SERVIDOR (ação saveUiNav): a cópia do
// aparelho some quando o WebView limpa o armazenamento ou recarrega a
// página, e era aí que a tela piscava e voltava para o Início no meio das
// questões. A cópia do servidor só é aplicada na abertura, uma única vez,
// quando a do aparelho não existe/expirou e o aluno ainda não navegou —
// nunca no meio do uso, sobrescrevendo a tela atual.
const NAV_MAX_AGE_MS = 12 * 60 * 60 * 1000;
const NAV_TABS: string[] = [...TABS.map(t => t.id), ...SUBJECT_IDS];
function parseNavState(raw: string | null): NavState | null {
  if (!raw) return null;
  try {
    const o = JSON.parse(raw) as Partial<NavState> & { savedAt?: unknown };
    if (typeof o.savedAt !== "number" || Date.now() - o.savedAt > NAV_MAX_AGE_MS) return null;
    return {
      tab: typeof o.tab === "string" && NAV_TABS.includes(o.tab) ? (o.tab as Tab) : "inicio",
      fcGroup: typeof o.fcGroup === "string" && o.fcGroup ? o.fcGroup : null,
      fcLessonId: typeof o.fcLessonId === "string" && o.fcLessonId ? o.fcLessonId : null,
      openLessonId: typeof o.openLessonId === "string" && o.openLessonId ? o.openLessonId : null,
      scrollY: typeof o.scrollY === "number" && o.scrollY > 0 ? o.scrollY : 0,
      savedAt: o.savedAt,
    };
  } catch { return null; }
}
function loadNavState(): NavState {
  const fallback: NavState = { tab: "inicio", fcGroup: null, fcLessonId: null, openLessonId: null, scrollY: 0, savedAt: 0 };
  try {
    return parseNavState(localStorage.getItem(NAV_STORAGE_KEY)) ?? fallback;
  } catch { return fallback; }
}
function saveNavState(nav: NavState) {
  try { localStorage.setItem(NAV_STORAGE_KEY, JSON.stringify(nav)); } catch { /* sem persistência local: o servidor guarda o lugar */ }
}

// Carregamento demorado vira estado visível com saída: se os dados não
// chegam em poucos segundos, a tela mostra "Tentar de novo" e o caminho
// para a tela inicial em vez de ficar em "Carregando…" para sempre — foi
// assim que o espaço prendeu o aluno numa aula restaurada que nunca
// terminava de carregar, sem como sair dela.
function useSlow(pending: boolean, ms: number, resetKey: unknown = 0): boolean {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!pending) { setSlow(false); return; }
    setSlow(false);
    const t = setTimeout(() => setSlow(true), ms);
    return () => clearTimeout(t);
  }, [pending, ms, resetKey]);
  return pending && slow;
}

// Barra superior fixa da aula aberta: voltar e ir para a tela inicial ficam
// visíveis e tocáveis mesmo com a página rolada e durante o carregamento —
// a saída nunca depende de a aula terminar de carregar.
function LessonTopBar({ backLabel, onBack, onExit }: { backLabel: string; onBack: () => void; onExit: () => void }) {
  return (
    <div className="sticky top-0 z-10 -mx-4 px-4 py-2 bg-[var(--bg)]/95 backdrop-blur flex items-center justify-between gap-2">
      <button onClick={onBack} className="text-[var(--accent)] p-1 -ml-1 inline-flex items-center gap-1 text-sm font-semibold" aria-label={`Voltar para ${backLabel}`}><ArrowLeft size={16} aria-hidden /> {backLabel}</button>
      <button onClick={onExit} className="border border-[var(--border)] bg-[var(--surface)] rounded-lg px-3 py-1.5 text-sm font-bold inline-flex items-center gap-1.5" aria-label="Voltar para a tela inicial"><Home size={15} aria-hidden /> Início</button>
    </div>
  );
}

// Painel de falha/demora no carregamento: sempre com tentar de novo E
// voltar para a tela inicial, para nenhuma tela prender o aluno.
function LoadProblem({ message, onRetry, onExit }: { message: string; onRetry: () => void; onExit: () => void }) {
  return (
    <div className="py-8 text-center">
      <p className="text-sm text-[var(--danger)]" role="alert">{message}</p>
      <div className="flex gap-2 justify-center mt-3 flex-wrap">
        <button onClick={onRetry} className="bg-[var(--accent)] text-[var(--accent-text)] font-bold rounded-lg px-4 py-2 text-sm" aria-label="Tentar de novo">Tentar de novo</button>
        <button onClick={onExit} className="border border-[var(--border)] bg-[var(--surface)] font-bold rounded-lg px-4 py-2 text-sm inline-flex items-center gap-1.5" aria-label="Voltar para a tela inicial"><Home size={15} aria-hidden /> Tela inicial</button>
      </div>
    </div>
  );
}

// Rede de segurança da tela: se qualquer parte da aba aberta quebrar ao
// desenhar, aparece um painel com saída para a tela inicial em vez de uma
// tela morta sem como sair. A navegação inferior fica fora da rede e
// continua tocável; trocar de aba/aula remonta a rede (key no uso).
class ScreenBoundary extends Component<{ onExit: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: Error) { console.error("Tela quebrou ao carregar:", error); }
  // Tentar de novo remonta a tela do zero (limpa o erro e desenha os
  // filhos de novo); se quebrar outra vez, este painel volta — nunca um
  // beco sem saída, e a tela inicial está sempre ao lado.
  retry = () => this.setState({ failed: false });
  render() {
    if (this.state.failed) {
      return (
        <div className="py-10 text-center">
          <p className="text-sm text-[var(--danger)]" role="alert">Esta tela encontrou um problema ao carregar.</p>
          <div className="flex gap-2 justify-center mt-3 flex-wrap">
            <button onClick={this.retry} className="bg-[var(--accent)] text-[var(--accent-text)] font-bold rounded-lg px-4 py-2 text-sm" aria-label="Tentar de novo">Tentar de novo</button>
            <button onClick={this.props.onExit} className="border border-[var(--border)] bg-[var(--surface)] font-bold rounded-lg px-4 py-2 text-sm inline-flex items-center gap-1.5" aria-label="Voltar para a tela inicial"><Home size={15} aria-hidden /> Tela inicial</button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

// Distribui `count` questões entre as matérias o mais igualmente possível —
// a mesma regra que o servidor usa para gerar o simulado.
function distribute(count: number, subjects: SubjectId[]): { subject: SubjectId; n: number }[] {
  const base = Math.floor(count / subjects.length);
  const rest = count % subjects.length;
  return subjects.map((s, i) => ({ subject: s, n: base + (i < rest ? 1 : 0) }));
}

type ExamState = { exam_id: string; exam_name: string; custom: number; subjects_json: string; pack_json: string } | null;

export function App() {
  // A navegação mora aqui (não em cada tela) e nasce do estado guardado:
  // atualizar a página dentro de uma aula reabre a mesma aula, na mesma
  // posição de rolagem, em vez de voltar para o Início.
  const [initialNav] = useState(loadNavState);
  const [tab, setTab] = useState<Tab>(initialNav.tab);
  const [fcGroup, setFcGroup] = useState<string | null>(initialNav.fcGroup);
  const [fcLessonId, setFcLessonId] = useState<string | null>(initialNav.fcLessonId);
  const [openLessonId, setOpenLessonId] = useState<string | null>(initialNav.openLessonId);
  const scrollYRef = useRef(initialNav.scrollY);
  const restoreScrollRef = useRef(initialNav.scrollY > 0 ? initialNav.scrollY : 0);
  // Lugar restaurado nesta abertura (do aparelho ou, se ele se perdeu, do
  // servidor): é ele que liga a queda automática anti-armadilha das aulas
  // restauradas. Navegar por conta própria nunca vira "restaurado".
  const [restoredNav, setRestoredNav] = useState<NavState>(initialNav);
  const navRef = useRef({ tab, fcGroup, fcLessonId, openLessonId });
  navRef.current = { tab, fcGroup, fcLessonId, openLessonId };
  // O aluno já navegou nesta sessão? A cópia do servidor do lugar só pode
  // ser aplicada antes disso — depois, a tela atual é dele e nenhuma
  // atualização em segundo plano pode trocá-la.
  const navInteractedRef = useRef(false);
  // A cópia do servidor já foi considerada nesta abertura? Antes disso,
  // gravar o lugar no servidor sobrescreveria a cópia boa (ex.: a tela
  // inicial provisória enquanto o bootstrap não chega).
  const navReconciledRef = useRef(false);
  const navServerTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveUiNavMutate = useMutation({
    mutationFn: async (nav: string) => await api.saveUiNav({ nav }),
    retry: 1,
  }).mutate;
  const scheduleServerNav = useCallback((nav: NavState) => {
    if (!navReconciledRef.current && !navInteractedRef.current) return;
    if (navServerTimer.current) clearTimeout(navServerTimer.current);
    const snapshot = JSON.stringify(nav);
    navServerTimer.current = setTimeout(() => { saveUiNavMutate(snapshot); }, 600);
  }, [saveUiNavMutate]);
  useEffect(() => {
    const nav: NavState = { tab, fcGroup, fcLessonId, openLessonId, scrollY: scrollYRef.current, savedAt: Date.now() };
    saveNavState(nav);
    scheduleServerNav(nav);
  }, [tab, fcGroup, fcLessonId, openLessonId, scheduleServerNav]);
  // Trocar de vista (aba, grupo, aula) começa do topo e zera a rolagem
  // guardada: sem zerar, atualizar a página logo depois de abrir uma aula
  // restaurava a posição profunda da lista anterior e a aula abria no meio
  // (ou além do fim), parecendo que não carregou.
  const resetScroll = useCallback(() => {
    scrollYRef.current = 0;
    restoreScrollRef.current = 0;
    try { window.scrollTo(0, 0); document.documentElement.scrollTop = 0; document.body.scrollTop = 0; } catch { /* rolagem indisponível: a vista nova já nasce no topo da página */ }
  }, []);
  const goTab = useCallback((t: Tab, lessonId?: string) => {
    navInteractedRef.current = true;
    if (lessonId !== undefined) setOpenLessonId(lessonId);
    setTab(t);
    resetScroll();
  }, [resetScroll]);
  // Saída de emergência de qualquer aula: limpa a aula/grupo abertos (e o
  // lugar guardado) e volta para a tela inicial. A restauração do lugar
  // nunca pode prender o aluno — se a aula restaurada falhar ou demorar
  // demais, cai para o Início mantendo o grupo, para ele reabrir pelas
  // Matérias quando quiser.
  const exitToHome = useCallback(() => {
    setFcGroup(null);
    setFcLessonId(null);
    setOpenLessonId(null);
    goTab("inicio");
  }, [goTab]);
  const fallbackFromRestoredLesson = useCallback(() => {
    setFcLessonId(null);
    setOpenLessonId(null);
    goTab("inicio");
  }, [goTab]);
  const setFcGroupNav = useCallback<Dispatch<SetStateAction<string | null>>>(v => { navInteractedRef.current = true; resetScroll(); setFcGroup(v); }, [resetScroll]);
  const setFcLessonIdNav = useCallback<Dispatch<SetStateAction<string | null>>>(v => { navInteractedRef.current = true; resetScroll(); setFcLessonId(v); }, [resetScroll]);
  const setOpenLessonIdNav = useCallback<Dispatch<SetStateAction<string | null>>>(v => { navInteractedRef.current = true; resetScroll(); setOpenLessonId(v); }, [resetScroll]);
  // Acompanha a rolagem para guardar a posição (com respiro, para não
  // gravar a cada pixel) e grava na hora ao sair/atualizar a página.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const save = () => {
      const nav: NavState = { ...navRef.current, scrollY: scrollYRef.current, savedAt: Date.now() };
      saveNavState(nav);
      scheduleServerNav(nav);
    };
    const onScroll = () => {
      if (restoreScrollRef.current > 0) return; // restauração em andamento: não sobrescreve o alvo
      scrollYRef.current = window.scrollY;
      if (timer) return;
      timer = setTimeout(() => { timer = null; save(); }, 250);
    };
    const onHide = () => { if (restoreScrollRef.current <= 0) scrollYRef.current = window.scrollY; save(); };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("pagehide", onHide);
    return () => {
      if (timer) clearTimeout(timer);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pagehide", onHide);
    };
  }, [scheduleServerNav]);
  const qc = useQueryClient();
  // retry curto e networkMode "always": com os padrões, uma busca pausada
  // (aparelho reportando offline no WebView) ou repetindo com espera
  // crescente deixava a tela em "Carregando…" sem nunca dar erro — e como
  // tudo esperava o bootstrap, o espaço inteiro parecia travado na aula
  // restaurada. Agora a busca falha rápido e a tela mostra a saída.
  // Sem refetch ao focar/reconectar: voltar ao app no meio das questões não
  // pode redesenhar a tela. Quem atualiza os dados são as ações do aluno
  // (invalidações explícitas) e os acompanhamentos em segundo plano.
  const boot = useQuery({ queryKey: ["bootstrap"], queryFn: () => api.getBootstrap({}), retry: 1, networkMode: "always", refetchOnWindowFocus: false, refetchOnReconnect: false });
  const data = boot.data;
  const bootSlow = useSlow(boot.isPending && !data, 7000);
  const retryBoot = useCallback(async () => {
    await qc.cancelQueries({ queryKey: ["bootstrap"] });
    boot.refetch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qc]);
  // O espaço abre e navega mesmo sem o bootstrap: as telas nascem com
  // dados vazios e são preenchidas quando ele chega. Nenhuma tela fica
  // atrás de um "Carregando…" sem saída.
  const safeData = data ?? { messages: [], lessons: [], flashcards: [], attempts: [], sim_session: null, exam: null, ui_nav: null };
  const exam: ExamState = data?.exam ?? null;
  // O pacote é memorizado pelo CONTEÚDO salvo, não pelo objeto do bootstrap:
  // cada refetch em segundo plano criava um objeto novo e reconstruía todas
  // as aulas de Específicos (corpo/questões com identidade nova), fazendo a
  // tela da aula piscar no meio da resolução mesmo sem nada ter mudado.
  const packJson = exam?.pack_json ?? "";
  const pack = useMemo(() => (packJson ? parsePack(packJson) : null), [packJson]);
  const subjectsJson = exam?.subjects_json ?? "";
  const examSubjects = useMemo(() => {
    const parsed = subjectsJson ? parseSubjectsJson(subjectsJson) : [];
    return parsed.length ? parsed : SUBJECTS.map(s => s.id);
  }, [subjectsJson]);
  // Lições de Conhecimentos Específicos: as da apostila do IBGE quando esse é
  // o concurso escolhido; as geradas automaticamente para o concurso nos
  // demais casos; nenhuma enquanto nenhum concurso foi escolhido.
  const examId = exam?.exam_id ?? null;
  const espLessons = useMemo<Lesson[]>(() => {
    if (examId === "ibge-recenseador") return IBGE_LESSONS;
    if (examId && pack) return pack.lessons.map((l, i) => ({ id: `pk-${examId}-${i}`, subject: "especificos" as SubjectId, title: l.title, minutes: l.minutes, body: l.body, keyPoints: l.keyPoints, questions: l.questions, questionsQuality: l.questionsQuality }));
    return [];
  }, [examId, pack]);
  const allLessons = useMemo(() => [...GENERAL_LESSONS, ...espLessons], [espLessons]);
  const allQuestions = useMemo<SimQ[]>(() => allLessons.flatMap(l => l.questions.map(q => ({ ...q, subject: l.subject }))), [allLessons]);
  const espCards = useMemo<Flashcard[]>(() => (examId && pack ? pack.flashcards.map((c, i) => ({ id: `pk-${examId}-f${i}`, subject: "especificos" as const, front: c.front, back: c.back })) : []), [examId, pack]);
  const allCards = useMemo(() => {
    // Os cards fc1–fc30 e fc37–fc38 são da apostila do IBGE: só aparecem
    // quando o IBGE é o concurso escolhido.
    const base = FLASHCARDS.filter(c => examId === "ibge-recenseador" || !/^fc([1-9]|1[0-9]|2[0-9]|30|37|38)$/.test(c.id));
    return [...base, ...espCards];
  }, [examId, espCards]);

  // O simulado em andamento vive aqui, não na aba: trocar de aba desmonta o
  // componente Simulados, mas nunca perde o progresso. A cópia que vale é a do
  // SERVIDOR (ação saveSimSession / campo sim_session do bootstrap).
  const [simSession, setSimSession] = useState<SimSession | null>(() => loadLocalSimSession(allQuestions));
  const simSessionRef = useRef(simSession);
  simSessionRef.current = simSession;
  const serverSync = useMutation({
    mutationFn: async (session: string | null) => await api.saveSimSession({ session }),
    retry: 1,
  });
  const serverSyncMutate = serverSync.mutate;
  const syncTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reconciledRef = useRef(false);
  useEffect(() => {
    saveLocalSimSession(simSession);
    if (!reconciledRef.current) return; // antes de reconciliar, nunca sobrescreve o servidor
    if (syncTimer.current) clearTimeout(syncTimer.current);
    const snapshot = simSession ? serializeSimSession(simSession) : null;
    syncTimer.current = setTimeout(() => { serverSyncMutate(snapshot); }, 350);
  }, [simSession, serverSyncMutate]);
  // Reconciliação única ao carregar: se o servidor tem uma sessão salva, ela
  // manda (é a que sobrevive a sair do espaço).
  useEffect(() => {
    if (!data || reconciledRef.current) return;
    reconciledRef.current = true;
    const serverSession = data.sim_session ? parseSimSession(data.sim_session, allQuestions) : null;
    if (serverSession) {
      if (serializeSimSession(serverSession) !== (simSessionRef.current ? serializeSimSession(simSessionRef.current) : "")) {
        setSimSession(serverSession);
      }
    } else if (simSessionRef.current) {
      serverSyncMutate(serializeSimSession(simSessionRef.current));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, serverSyncMutate]);
  // Reconciliação única do lugar ao carregar: se a cópia do aparelho se
  // perdeu (WebView limpou o armazenamento/recarregou a página) e o aluno
  // ainda não navegou nesta abertura, a cópia do servidor restaura a tela
  // onde ele estava — em vez de piscar e cair no Início no meio das
  // questões. Com cópia válida no aparelho, ou depois de qualquer
  // navegação do aluno, a tela atual nunca é sobrescrita.
  useEffect(() => {
    if (!data || navReconciledRef.current) return;
    navReconciledRef.current = true;
    if (initialNav.savedAt > 0 || navInteractedRef.current) return;
    const serverNav = parseNavState(data.ui_nav);
    if (!serverNav) return;
    if (serverNav.tab === "inicio" && !serverNav.fcGroup && !serverNav.fcLessonId && !serverNav.openLessonId) return;
    setRestoredNav(serverNav);
    scrollYRef.current = serverNav.scrollY;
    restoreScrollRef.current = serverNav.scrollY > 0 ? serverNav.scrollY : 0;
    setFcGroup(serverNav.fcGroup);
    setFcLessonId(serverNav.fcLessonId);
    setOpenLessonId(serverNav.openLessonId);
    setTab(serverNav.tab);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);
  const doneLessons = useMemo(() => new Set((data?.lessons ?? []).filter(l => l.completed === 1).map(l => l.lesson_id)), [data]);
  const cardStatus = useMemo(() => { const m = new Map<string, string>(); (data?.flashcards ?? []).forEach(c => m.set(c.card_id, c.status)); return m; }, [data]);
  const totalLessons = allLessons.length;
  const pctLessons = totalLessons ? Math.round((doneLessons.size / totalLessons) * 100) : 0;
  const knownCards = [...cardStatus.values()].filter(v => v === "known").length;
  // Restaura a rolagem uma única vez, depois que o conteúdo carrega. A aula
  // dos flashcards chega depois do bootstrap e a página cresce no meio do
  // caminho, então tenta algumas vezes até alcançar a posição guardada —
  // mas desiste na hora se o aluno começar a rolar por conta própria. Uma
  // única vez de verdade: refetch em segundo plano do bootstrap (dados com
  // identidade nova) não pode puxar a página de volta para a posição
  // guardada no meio da resolução das questões.
  const scrollRestoreDoneRef = useRef(false);
  useEffect(() => {
    if (!data || scrollRestoreDoneRef.current || restoreScrollRef.current <= 0) return;
    const target = restoreScrollRef.current;
    let cancelled = false;
    const cancel = () => { cancelled = true; restoreScrollRef.current = 0; scrollRestoreDoneRef.current = true; };
    window.addEventListener("touchstart", cancel, { passive: true });
    window.addEventListener("wheel", cancel, { passive: true });
    window.addEventListener("keydown", cancel);
    const timers = [0, 200, 500, 1000, 2000, 3500].map(ms => setTimeout(() => {
      if (!cancelled && Math.abs(window.scrollY - target) > 4) window.scrollTo(0, target);
    }, ms));
    const done = setTimeout(() => { restoreScrollRef.current = 0; scrollRestoreDoneRef.current = true; }, 4000);
    return () => {
      timers.forEach(clearTimeout);
      clearTimeout(done);
      window.removeEventListener("touchstart", cancel);
      window.removeEventListener("wheel", cancel);
      window.removeEventListener("keydown", cancel);
    };
  }, [data, restoredNav]);

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)] pb-20">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      <header className="px-4 pt-3 pb-3 max-w-3xl mx-auto">
        <div className="flex items-center gap-3">
          <span className="font-mono-tech text-[11px] font-semibold tracking-widest uppercase text-[var(--accent)] truncate">{exam ? exam.exam_name : "Concursos"}</span>
          <span className="flex-1 h-px bg-[var(--border)]" aria-hidden />
          <span className="font-mono-tech text-[11px] text-[var(--dim)] whitespace-nowrap">{doneLessons.size}/{totalLessons} · {pctLessons}%</span>
        </div>
        <div className="h-1 bg-[var(--surface2)] rounded-full mt-2.5 overflow-hidden"><div className="h-full bg-[var(--accent)] rounded-full transition-all" style={{ width: `${pctLessons}%` }} /></div>
        <div className="flex gap-4 mt-2 font-mono-tech text-[11px] text-[var(--dim)]">
          <span><span className="text-[var(--text)] font-bold">{knownCards}</span> cards</span>
          <span><span className="text-[var(--text)] font-bold">{data?.attempts.length ?? 0}</span> simulados</span>
          <span><span className="text-[var(--text)] font-bold">{doneLessons.size}</span> lições</span>
        </div>
      </header>

      <main className="px-4 max-w-3xl mx-auto">
        {!data && boot.isPending && !bootSlow && <p className="font-mono-tech text-[11px] text-[var(--dim)] text-center pb-2" role="status">Carregando seus dados…</p>}
        {!data && bootSlow && (
          <div className="bg-[var(--surface)] border border-[var(--border)] rounded-xl px-4 py-3 mb-3 flex items-center gap-3 flex-wrap" role="status">
            <p className="text-sm flex-1 min-w-[180px]">Seus dados estão demorando para carregar. O espaço já pode ser usado.</p>
            <button onClick={retryBoot} className="bg-[var(--accent)] text-[var(--accent-text)] font-bold rounded-lg px-3.5 py-2 text-sm" aria-label="Tentar carregar os dados de novo">Tentar de novo</button>
          </div>
        )}
        {!data && boot.error && (
          <div className="bg-[var(--surface)] border border-[var(--danger)] rounded-xl px-4 py-3 mb-3 flex items-center gap-3 flex-wrap">
            <p className="text-sm text-[var(--danger)] flex-1 min-w-[180px]" role="alert">Falha ao carregar seus dados. O conteúdo das matérias continua disponível.</p>
            <button onClick={retryBoot} className="bg-[var(--accent)] text-[var(--accent-text)] font-bold rounded-lg px-3.5 py-2 text-sm" aria-label="Tentar carregar os dados de novo">Tentar de novo</button>
          </div>
        )}
        <ScreenBoundary key={`${tab}|${fcGroup ?? ""}|${fcLessonId ?? ""}|${openLessonId ?? ""}`} onExit={exitToHome}>
        {tab === "inicio" && <Inicio go={goTab} done={doneLessons} attempts={safeData.attempts} exam={exam} pack={pack} lessons={allLessons} cardsCount={allCards.length} />}
        {tab === "concurso" && <Concurso exam={exam} pack={pack} go={goTab} />}
        {tab === "chat" && <Chat messages={safeData.messages} examName={exam?.exam_name ?? null} isIbge={exam?.exam_id === "ibge-recenseador"} />}
        {tab === "simulados" && <Simulados attempts={safeData.attempts} goChat={() => goTab("chat")} session={simSession} setSession={setSimSession} bank={allQuestions} examSubjects={examSubjects} examName={exam?.exam_name ?? null} />}
        {tab === "frases" && <Frases />}
        {tab === "flashcards" && <Flashcards status={cardStatus} cards={allCards} />}
        {tab === "materias" && <Materias go={goTab} done={doneLessons} lessons={allLessons} exam={exam} fcGroup={fcGroup} setFcGroup={setFcGroupNav} fcLessonId={fcLessonId} setFcLessonId={setFcLessonIdNav} onExit={exitToHome} onRestoredFallback={fallbackFromRestoredLesson} restoredLessonId={restoredNav.tab === "materias" ? restoredNav.fcLessonId : null} />}
        {isSubjectTab(tab) && <Trilha subject={tab} done={doneLessons} lessons={allLessons} exam={exam} go={goTab} open={openLessonId} setOpen={setOpenLessonIdNav} onExit={exitToHome} onRestoredFallback={fallbackFromRestoredLesson} restored={restoredNav.tab === tab && restoredNav.openLessonId !== null && restoredNav.openLessonId === openLessonId} bootPending={boot.isPending && !data} bootError={!!boot.error && !data} />}
        </ScreenBoundary>
      </main>

      <nav aria-label="Seções" className="fixed bottom-0 inset-x-0 bg-[var(--surface)]/95 backdrop-blur border-t border-[var(--border)] pb-safe z-30">
        <div className="flex max-w-3xl mx-auto">
          {TABS.map(t => { const active = tab === t.id || (t.id === "materias" && isSubjectTab(tab)); return (
            <button key={t.id} onClick={() => { if (t.id === "inicio") { exitToHome(); return; } if (active && t.id === "materias") { setFcGroupNav(null); setFcLessonIdNav(null); } goTab(t.id); }} aria-label={t.label} aria-current={active ? "page" : undefined}
              className={`flex-1 min-w-0 py-2 px-0.5 flex flex-col items-center gap-0.5 ${active ? "text-[var(--accent)]" : "text-[var(--dim)]"}`}>
              <t.Icon size={20} strokeWidth={active ? 2.4 : 1.8} aria-hidden />
              <span className={`text-[9px] font-mono-tech uppercase tracking-wide truncate max-w-full ${active ? "font-bold" : ""}`}>{t.label}</span>
            </button> ); })}
        </div>
      </nav>
    </div>
  );
}

function Inicio({ go, done, attempts, exam, pack, lessons, cardsCount }: { go: (t: Tab, lessonId?: string) => void; done: Set<string>; attempts: { id: number; score_pct: number; correct: number; total: number; created_at: string }[]; exam: ExamState; pack: ExamPackData | null; lessons: Lesson[]; cardsCount: number }) {
  const next = lessons.find(l => !done.has(l.id));
  const last = attempts[0];
  void pack; void cardsCount;
  return (
    <div className="space-y-4">
      {!exam && (
        <button onClick={() => go("concurso")} className="w-full text-left bg-[var(--accent)] text-[var(--accent-text)] rounded-xl p-4 flex items-center gap-3" aria-label="Escolher meu concurso">
          <Target size={22} aria-hidden />
          <span className="flex-1 font-bold">Selecione seu concurso</span>
          <ChevronRight size={18} aria-hidden />
        </button>
      )}
      {exam && (
        <div className="flex gap-2">
          <button onClick={() => go("especificos")} className="flex-1 bg-[var(--accent)] text-[var(--accent-text)] font-bold rounded-xl px-4 py-3 flex items-center justify-center gap-2" aria-label="Estudar Conhecimentos Específicos"><GraduationCap size={18} aria-hidden /> Específicos</button>
          <button onClick={() => go("concurso")} className="flex-1 border border-[var(--border)] bg-[var(--surface)] font-bold rounded-xl px-4 py-3" aria-label="Ver concurso">Concurso</button>
        </div>
      )}
      {next && (
        <button onClick={() => go(next.subject, next.id)} className="w-full text-left bg-[var(--surface)] border border-[var(--border)] rounded-xl p-4" aria-label={`Continuar: ${next.title}`}>
          <span className="font-mono-tech text-[10px] uppercase tracking-widest text-[var(--accent)] font-semibold">Continuar</span>
          <span className="font-bold block mt-1 leading-snug">{next.title}</span>
          <span className="text-xs text-[var(--dim)] font-mono-tech">{subjName(next.subject)} · {next.minutes} min · {next.questions.length} questões</span>
        </button>
      )}
      {!next && lessons.length > 0 && <p className="bg-[var(--surface)] border border-[var(--border)] rounded-xl p-4 font-bold text-center">Trilhas concluídas ✓</p>}
      <section>
        <div className="divide-y divide-[var(--border)] border border-[var(--border)] rounded-xl bg-[var(--surface)] overflow-hidden">
          {SUBJECTS.map(s => { const ls = lessons.filter(l => l.subject === s.id); const d = ls.filter(l => done.has(l.id)).length; const pct = ls.length ? Math.round((d / ls.length) * 100) : 0; return (
            <button key={s.id} onClick={() => go(s.id)} className="w-full text-left px-4 py-3 flex gap-3 items-center" aria-label={`Abrir ${s.name}`}>
              <span className="w-1.5 h-8 rounded-full shrink-0" style={{ background: s.color }} aria-hidden />
              <span className="flex-1 min-w-0"><span className="font-semibold block truncate">{s.name}</span><span className="block h-1 bg-[var(--surface2)] rounded-full mt-1.5 overflow-hidden"><span className="block h-full rounded-full" style={{ width: `${pct}%`, background: s.color }} /></span></span>
              <span className="font-mono-tech text-xs text-[var(--dim)]">{ls.length ? `${d}/${ls.length}` : "—"}</span>
              <ChevronRight size={16} className="text-[var(--dim)]" aria-hidden />
            </button> ); })}
        </div>
      </section>
      <section className="grid grid-cols-2 gap-2">
        <button onClick={() => go("simulados")} className="bg-[var(--surface)] border border-[var(--border)] rounded-xl p-4 text-left" aria-label="Fazer simulado"><FileText size={20} className="text-[var(--accent)]" aria-hidden /><span className="font-bold block mt-2">Simulado</span></button>
        <button onClick={() => go("flashcards")} className="bg-[var(--surface)] border border-[var(--border)] rounded-xl p-4 text-left" aria-label="Flashcards"><Layers size={20} className="text-[var(--accent)]" aria-hidden /><span className="font-bold block mt-2">Flashcards</span></button>
      </section>
      {last && <p className="font-mono-tech text-xs text-[var(--dim)] text-center">Último simulado · {last.correct}/{last.total} · {last.score_pct}% · {new Date(last.created_at).toLocaleDateString("pt-BR")}</p>}
    </div>
  );
}

function Materias({ go, done, lessons, exam, fcGroup, setFcGroup, fcLessonId, setFcLessonId, onExit, onRestoredFallback, restoredLessonId }: { go: (t: Tab) => void; done: Set<string>; lessons: Lesson[]; exam: ExamState; fcGroup: string | null; setFcGroup: Dispatch<SetStateAction<string | null>>; fcLessonId: string | null; setFcLessonId: Dispatch<SetStateAction<string | null>>; onExit: () => void; onRestoredFallback: () => void; restoredLessonId: string | null }) {
  void exam;
  // Grupo ou aula dos flashcards abertos ocupam a tela inteira, no topo da
  // página. Antes eles eram renderizados ABAIXO da lista de matérias e só
  // apareciam se a rolagem automática (scrollIntoView/window.scrollTo)
  // movesse a página — no WebView do celular ela não move, então a aula
  // "não aparecia": o aluno via a lista de matérias e a aula ficava fora
  // da tela, inclusive ao atualizar a página dentro dela.
  if (fcGroup || fcLessonId) {
    return <FlashcardTrails done={done} group={fcGroup} setGroup={setFcGroup} lessonId={fcLessonId} setLessonId={setFcLessonId} onExit={onExit} onRestoredFallback={onRestoredFallback} restoredLessonId={restoredLessonId} />;
  }
  return (
    <div>
      <h2 className="font-extrabold text-lg mb-3">Matérias</h2>
      <div className="divide-y divide-[var(--border)] border border-[var(--border)] rounded-xl bg-[var(--surface)] overflow-hidden">
        {SUBJECTS.map(s => { const ls = lessons.filter(l => l.subject === s.id); const d = ls.filter(l => done.has(l.id)).length; const pct = ls.length ? Math.round((d / ls.length) * 100) : 0; return (
          <button key={s.id} onClick={() => go(s.id)} className="w-full text-left px-4 py-3.5 flex gap-3 items-center" aria-label={`Abrir ${s.name}`}>
            <span className="w-1.5 h-8 rounded-full shrink-0" style={{ background: s.color }} aria-hidden />
            <span className="flex-1 min-w-0">
              <span className="font-semibold block truncate">{s.name}</span>
              {ls.length > 0 && <span className="block h-1 bg-[var(--surface2)] rounded-full mt-1.5 overflow-hidden"><span className="block h-full rounded-full" style={{ width: `${pct}%`, background: s.color }} /></span>}
            </span>
            <span className="font-mono-tech text-xs text-[var(--dim)]">{ls.length ? `${d}/${ls.length}` : "—"}</span>
            <ChevronRight size={16} className="text-[var(--dim)]" aria-hidden />
          </button> ); })}
      </div>
      <FlashcardTrails done={done} group={fcGroup} setGroup={setFcGroup} lessonId={fcLessonId} setLessonId={setFcLessonId} onExit={onExit} onRestoredFallback={onRestoredFallback} restoredLessonId={restoredLessonId} />
    </div>
  );
}

// Trilhas de aulas geradas a partir dos flashcards importados: uma trilha por
// grupo de cartões (ENEM · Biologia, ENEM · História, ...) e uma aula por
// tópico do grupo, geradas em lotes diários de 6 no servidor.
type FcIndex = Awaited<ReturnType<typeof api.flashcardLessonIndex>>;
type FcIndexGroup = FcIndex["groups"][number];

function FlashcardTrails({ done, group, setGroup, lessonId, setLessonId, onExit, onRestoredFallback, restoredLessonId }: { done: Set<string>; group: string | null; setGroup: Dispatch<SetStateAction<string | null>>; lessonId: string | null; setLessonId: Dispatch<SetStateAction<string | null>>; onExit: () => void; onRestoredFallback: () => void; restoredLessonId: string | null }) {
  const qc = useQueryClient();
  // Grupo e aula abertos são a tela inteira, no topo da página (ver
  // Materias): a visibilidade da aula não depende mais de rolagem
  // automática, que no WebView do celular não move a página. O
  // scroll-to-top ao trocar de vista é só um reforço para onde a janela
  // rola de verdade; quem zera a posição guardada é o App.
  const sectionRef = useRef<HTMLDivElement>(null);
  const viewKey = `${group ?? ""}|${lessonId ?? ""}`;
  const firstViewRef = useRef(true);
  useEffect(() => {
    if (firstViewRef.current) { firstViewRef.current = false; return; }
    try { window.scrollTo(0, 0); document.documentElement.scrollTop = 0; document.body.scrollTop = 0; } catch { /* sem rolagem programática: a vista já está no topo */ }
  }, [viewKey]);
  const [genErr, setGenErr] = useState("");
  // O lote roda em segundo plano no servidor: a tela só inicia e acompanha.
  // Sair da tela não interrompe a geração; ao voltar, o andamento aparece aqui.
  // Índice e lote só nas telas de lista/grupo: com uma aula aberta eles não
  // são usados, e buscá-los (com repetição automática) só disputava o
  // servidor com a busca da própria aula. retry curto + networkMode
  // "always" para a espera nunca ficar pausada sem dar erro.
  const batch = useQuery({
    queryKey: ["fc-batch"],
    queryFn: () => api.fcLessonBatchStatus({}),
    enabled: !lessonId,
    retry: 1,
    networkMode: "always",
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    refetchInterval: (q) => (q.state.data?.status === "running" ? 4000 : false),
  });
  const running = batch.data?.status === "running";
  const index = useQuery({ queryKey: ["fc-lessons-index"], queryFn: () => api.flashcardLessonIndex({}), enabled: !lessonId, retry: 1, networkMode: "always", refetchOnWindowFocus: false, refetchOnReconnect: false, refetchInterval: running ? 5000 : false });
  const indexSlow = useSlow(!lessonId && index.isPending, 7000);
  const retryIndex = async () => { await qc.cancelQueries({ queryKey: ["fc-lessons-index"] }); index.refetch(); };
  const start = useMutation({
    mutationFn: async () => await api.startFcLessonBatch({ count: 6 }),
    onSuccess: () => { setGenErr(""); qc.invalidateQueries({ queryKey: ["fc-batch"] }); qc.invalidateQueries({ queryKey: ["fc-lessons-index"] }); },
    onError: () => setGenErr("Falha ao iniciar a geração. Tente novamente."),
  });
  const [reformatMsg, setReformatMsg] = useState("");
  const reformat = useMutation({
    mutationFn: async () => await api.reformatFlashcardLessons({ limit: 24 }),
    onSuccess: (r) => {
      setReformatMsg(r.reformatted > 0
        ? `${r.reformatted} ${r.reformatted === 1 ? "aula reformatada" : "aulas reformatadas"}${r.remaining_legacy > 0 ? ` · faltam ${r.remaining_legacy}` : ""}`
        : r.failed > 0 ? "Não consegui reformatar agora. Tente de novo." : "");
      qc.invalidateQueries({ queryKey: ["fc-lessons-index"] });
      qc.invalidateQueries({ queryKey: ["fc-lesson"] });
    },
    onError: () => setReformatMsg("Falha ao reformatar. Tente de novo."),
  });
  const data = index.data;
  const current: FcIndexGroup | undefined = group && data ? data.groups.find(g => g.group === group) : undefined;

  if (lessonId) return <div ref={sectionRef}><FcLessonDetail id={lessonId} done={done} onBack={() => setLessonId(null)} onExit={onExit} onRestoredFallback={onRestoredFallback} restored={restoredLessonId === lessonId} /></div>;
  if (group && data && !current) return (
    <div ref={sectionRef}>
      <LessonTopBar backLabel="Grupos" onBack={() => setGroup(null)} onExit={onExit} />
      <p className="text-sm text-[var(--dim)] py-6 text-center" role="status">Este grupo de aulas não foi encontrado.</p>
    </div>
  );
  if (group && !data) return (
    <div ref={sectionRef}>
      <LessonTopBar backLabel="Grupos" onBack={() => setGroup(null)} onExit={onExit} />
      {index.error ? (
        <LoadProblem message="Falha ao carregar as aulas deste grupo." onRetry={retryIndex} onExit={onExit} />
      ) : indexSlow ? (
        <LoadProblem message="As aulas deste grupo estão demorando para carregar." onRetry={retryIndex} onExit={onExit} />
      ) : (
        <p className="text-sm text-[var(--dim)] py-6 text-center" role="status">Carregando as aulas…</p>
      )}
    </div>
  );
  if (current) return (
    <div ref={sectionRef}>
      <LessonTopBar backLabel="Grupos" onBack={() => setGroup(null)} onExit={onExit} />
      <h3 className="font-extrabold text-base mb-1">{current.group}</h3>
      <p className="font-mono-tech text-[11px] text-[var(--dim)] mb-3">{current.generated_topics}/{current.total_topics} aulas · {current.total_cards} cartões</p>
      <div className="space-y-2">
        {current.lessons.map((l, n) => { const isDone = done.has(l.id); return (
          <button key={l.id} onClick={() => setLessonId(l.id)} className={`w-full text-left bg-[var(--surface)] border rounded-xl px-3.5 py-3 flex gap-3 items-center ${isDone ? "border-[var(--accent)]" : "border-[var(--border)]"}`} aria-label={`Abrir aula: ${l.title}`}>
            <span className={`w-7 h-7 rounded-md flex items-center justify-center font-mono-tech text-xs font-bold shrink-0 ${isDone ? "bg-[var(--accent)] text-[var(--on-accent)]" : "bg-[var(--surface2)]"}`}>{isDone ? <Check size={14} aria-hidden /> : n + 1}</span>
            <span className="flex-1 min-w-0"><span className="font-semibold block leading-snug text-[15px]">{l.title}</span><span className="font-mono-tech text-[11px] text-[var(--dim)]">{l.minutes} min · {l.cards_covered} cartões</span></span>
            <ChevronRight size={16} className="text-[var(--dim)] shrink-0" aria-hidden />
          </button> ); })}
        {current.pending_topics.map(t => (
          <div key={t} className="w-full bg-[var(--surface)] border border-[var(--border)] rounded-xl px-3.5 py-3 flex gap-3 items-center opacity-50">
            <span className="w-7 h-7 rounded-md bg-[var(--surface2)] shrink-0" aria-hidden />
            <span className="flex-1 min-w-0"><span className="font-semibold block leading-snug text-[15px]">{t}</span><span className="font-mono-tech text-[11px] text-[var(--dim)]">aguardando geração</span></span>
          </div> ))}
      </div>
    </div>
  );
  return (
    <div ref={sectionRef}>
    <section className="mt-6">
      <div className="flex items-baseline justify-between gap-2 mb-3">
        <h3 className="font-extrabold text-base">Aulas dos flashcards</h3>
        {data && <span className="font-mono-tech text-[11px] text-[var(--dim)]">{data.generated_topics}/{data.total_topics} tópicos</span>}
      </div>
      {index.isPending && !indexSlow && <p className="text-sm text-[var(--dim)] py-4 text-center" role="status">Carregando as aulas…</p>}
      {index.isPending && indexSlow && <LoadProblem message="As aulas estão demorando para carregar." onRetry={retryIndex} onExit={onExit} />}
      {index.error && <LoadProblem message="Falha ao carregar as aulas." onRetry={retryIndex} onExit={onExit} />}
      {data && data.generated_topics < data.total_topics && (
        running ? (
          <div className="mb-3">
            <button disabled className="w-full bg-[var(--accent)] text-[var(--on-accent)] font-bold rounded-xl px-4 py-3 opacity-50 inline-flex items-center justify-center gap-2" aria-label="Lote de aulas sendo gerado em segundo plano">
              <Sparkles size={16} aria-hidden /> Gerando em segundo plano · {batch.data?.generated ?? 0}/{batch.data?.requested ?? 6} do lote
            </button>
            <p className="font-mono-tech text-[11px] text-[var(--dim)] mt-1.5">Pode sair da tela — a geração continua no servidor.</p>
          </div>
        ) : (
          <button onClick={() => start.mutate()} disabled={start.isPending} className="w-full mb-3 bg-[var(--accent)] text-[var(--on-accent)] font-bold rounded-xl px-4 py-3 disabled:opacity-40 inline-flex items-center justify-center gap-2" aria-label="Gerar próximo lote de 6 aulas">
            <Sparkles size={16} aria-hidden /> {start.isPending ? "Iniciando…" : "Gerar próximo lote · 6 aulas"}
          </button>
        )
      )}
      {data && data.legacy_topics > 0 && (
        <button onClick={() => reformat.mutate()} disabled={reformat.isPending} className="w-full mb-3 bg-[var(--surface)] border border-[var(--border)] font-bold rounded-xl px-4 py-3 disabled:opacity-40 inline-flex items-center justify-center gap-2" aria-label="Reformatar aulas antigas">
          <Wand2 size={16} aria-hidden /> {reformat.isPending ? "Reformatando…" : `Reformatar aulas antigas · ${data.legacy_topics}`}
        </button>
      )}
      {reformatMsg && <p role="status" className="font-mono-tech text-xs bg-[var(--surface2)] rounded-lg px-3 py-2 mb-3">{reformatMsg}</p>}
      {genErr && <p role="alert" className="text-sm text-[var(--danger)] mb-3">{genErr}</p>}
      {batch.data?.status === "error" && batch.data.message && <p role="alert" className="text-sm text-[var(--danger)] mb-3">{batch.data.message}</p>}
      {batch.data && batch.data.status !== "running" && batch.data.generated > 0 && <p role="status" className="font-mono-tech text-xs bg-[var(--surface2)] rounded-lg px-3 py-2 mb-3">+{batch.data.generated} aulas · {batch.data.total_generated}/{batch.data.total_topics} tópicos · faltam {batch.data.remaining}</p>}
      {data && (
        <div className="divide-y divide-[var(--border)] border border-[var(--border)] rounded-xl bg-[var(--surface)] overflow-hidden">
          {data.groups.map(g => { const pct = g.total_topics ? Math.round((g.generated_topics / g.total_topics) * 100) : 0; return (
            <button key={g.group} onClick={() => setGroup(g.group)} className="w-full text-left px-4 py-3.5 flex gap-3 items-center" aria-label={`Abrir trilha ${g.group}`}>
              <span className="flex-1 min-w-0">
                <span className="font-semibold block truncate">{g.group}</span>
                {g.generated_topics > 0 && <span className="block h-1 bg-[var(--surface2)] rounded-full mt-1.5 overflow-hidden"><span className="block h-full rounded-full bg-[var(--accent)]" style={{ width: `${pct}%` }} /></span>}
              </span>
              <span className="font-mono-tech text-xs text-[var(--dim)]">{g.generated_topics}/{g.total_topics}</span>
              <ChevronRight size={16} className="text-[var(--dim)]" aria-hidden />
            </button> ); })}
        </div>
      )}
      {data && <p className="font-mono-tech text-[11px] text-[var(--dim)] mt-2">6 novas aulas por dia, na ordem dos grupos.</p>}
    </section>
    </div>
  );
}

// Conteúdo completo de uma aula aberta (áudio, corpo, pontos-chave, mapa
// mental, questões, chat e concluir), compartilhado pela aula dos
// flashcards e pela aula da trilha da matéria. A aula aberta é sempre a
// tela inteira, no topo da página — nunca um bloco abaixo de uma lista
// dependendo de rolagem automática para aparecer.
function LessonContent({ lessonKey, subjectLabel, title, body, keyPoints, questions, baseQuality, isDone, onToggle }: {
  lessonKey: string; subjectLabel: string; title: string; body: string[]; keyPoints: string[]; questions: Question[];
  baseQuality?: number;
  isDone: boolean; onToggle: () => void;
}) {
  const qc = useQueryClient();
  const [quizAnswers, setQuizAnswers] = useState<Record<string, number>>({});
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});
  const [jobErr, setJobErr] = useState("");
  const [readyMsg, setReadyMsg] = useState("");
  // Mesmo hash que o servidor calcula (lessonContentHash): amarra as
  // questões geradas ao conteúdo atual da aula.
  const contentHash = useMemo(() => {
    const s = `${title}\n${body.join("\n")}`;
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
    return (h >>> 0).toString(36);
  }, [title, body]);
  // Questões geradas para esta aula (melhoria das atuais + extras do botão) e
  // andamento das gerações em segundo plano. Enquanto algo gera, a tela
  // acompanha de 4 em 4 segundos; sair da aula não interrompe nada — ao
  // voltar, o estado e as questões prontas vêm do servidor.
  const qState = useQuery({
    queryKey: ["lesson-questions", lessonKey, contentHash],
    queryFn: () => api.lessonQuestionsState({ lessonKey, contentHash }),
    retry: 1,
    networkMode: "always",
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    refetchInterval: (q) => {
      const d = q.state.data;
      return d && (d.extra_job.status === "running" || d.improve_job.status === "running") ? 4000 : false;
    },
  });
  const state = qState.data;
  const baseQuestions: Question[] = state?.base_questions ?? questions;
  const extraQuestions: Question[] = state?.extra_questions ?? [];
  // A partir da primeira resposta, as questões atuais ficam CONGELADAS
  // nesta tela: a melhoria em segundo plano (ou a reformatação do pacote)
  // pode trocar as questões salvas a qualquer momento, e trocar a questão
  // embaixo do aluno no meio da resolução fazia a tela piscar e as
  // respostas já dadas se descolarem das questões. As novas aparecem na
  // próxima abertura da aula; as extras do botão continuam somando no fim.
  const [frozenBase, setFrozenBase] = useState<Question[] | null>(null);
  const shownQuestions: Question[] = [...(frozenBase ?? baseQuestions), ...extraQuestions];
  // Respostas já dadas vivem no servidor (saveLessonAnswers): ao abrir a
  // aula, as salvas voltam para a tela (as desta sessão vencem em caso de
  // divergência); cada marcação/conferência é salva com respiro. Recarregar
  // a página, sair e voltar ou uma atualização em segundo plano nunca
  // apaga o que já foi respondido.
  const answersReadyRef = useRef(false);
  useEffect(() => {
    if (!state) return;
    answersReadyRef.current = true;
    if (Object.keys(state.answers).length > 0) {
      // Já havia resolução em andamento: congela as questões atuais para as
      // respostas restauradas não se descolarem delas numa atualização em
      // segundo plano.
      setFrozenBase(prev => prev ?? state.base_questions ?? questions);
      setQuizAnswers(prev => ({ ...state.answers, ...prev }));
    }
    if (Object.keys(state.revealed).length > 0) {
      setRevealed(prev => ({ ...state.revealed, ...prev }));
    }
  }, [state, questions]);
  const saveAnswersMutate = useMutation({
    mutationFn: async (v: { lessonKey: string; answers: Record<string, number>; revealed: Record<string, boolean> }) => await api.saveLessonAnswers(v),
    retry: 1,
  }).mutate;
  useEffect(() => {
    if (!answersReadyRef.current) return; // antes de ler as salvas, nunca sobrescreve o servidor
    if (Object.keys(quizAnswers).length === 0 && Object.keys(revealed).length === 0) return;
    const t = setTimeout(() => {
      saveAnswersMutate({ lessonKey, answers: quizAnswers, revealed });
    }, 500);
    return () => clearTimeout(t);
  }, [quizAnswers, revealed, lessonKey, saveAnswersMutate]);
  const extraRunning = state?.extra_job.status === "running";
  const improveRunning = state?.improve_job.status === "running";
  // As questões atuais ainda são as antigas (alternativas sem sentido) quando
  // não há versão melhorada guardada e a aula não nasceu no padrão novo.
  const needsImprove = baseQuality !== 1 && !state?.base_questions;

  const startJob = useMutation({
    mutationFn: async (kind: "extra" | "improve") => await api.startLessonQuestionJob({
      lessonKey,
      kind,
      title,
      body,
      keyPoints,
      existing: kind === "extra" ? shownQuestions : baseQuestions,
    }),
    onSuccess: () => { setJobErr(""); qc.invalidateQueries({ queryKey: ["lesson-questions", lessonKey, contentHash] }); },
    onError: () => setJobErr("Falha ao iniciar a geração. Tente de novo."),
  });
  const startJobMutate = startJob.mutate;
  // Ao abrir uma aula com questões antigas, a melhoria começa sozinha em
  // segundo plano (uma vez por aula/conteúdo): as alternativas sem sentido
  // são trocadas por distratores plausíveis sem o aluno precisar pedir, e
  // sair da aula não interrompe. Se falhar, fica o botão de tentar de novo —
  // nunca um laço de tentativas automáticas.
  const autoStartedRef = useRef("");
  useEffect(() => {
    if (!state || !needsImprove) return;
    if (state.improve_job.status !== "idle") return;
    const key = `${lessonKey}|${contentHash}`;
    if (autoStartedRef.current === key) return;
    autoStartedRef.current = key;
    startJobMutate("improve");
  }, [state, needsImprove, lessonKey, contentHash, startJobMutate]);
  // Melhoria concluída: nas aulas dos flashcards as questões novas estão na
  // própria aula salva (recarrega), nas do pacote vêm do bootstrap.
  const prevImproveRef = useRef<string>("");
  useEffect(() => {
    const status = state?.improve_job.status ?? "";
    if (prevImproveRef.current === "running" && status === "done") {
      qc.invalidateQueries({ queryKey: ["fc-lesson"] });
      qc.invalidateQueries({ queryKey: ["bootstrap"] });
    }
    if (status) prevImproveRef.current = status;
  }, [state?.improve_job.status, qc]);
  // Novas questões prontas enquanto a aula está aberta: avisa na tela (elas
  // já aparecem somadas às atuais, sem apagar as respondidas).
  const prevExtraCountRef = useRef<number | null>(null);
  useEffect(() => {
    if (!state) return;
    const n = state.extra_questions.length;
    if (prevExtraCountRef.current !== null && n > prevExtraCountRef.current) {
      setReadyMsg(`+${n - prevExtraCountRef.current} novas questões prontas, no fim da lista.`);
    }
    prevExtraCountRef.current = n;
  }, [state]);

  return (
    <>
      <AudioBoundary><LessonVoice lessonKey={lessonKey} subjectLabel={subjectLabel} title={title} body={body} keyPoints={keyPoints} /></AudioBoundary>
      <div className="bg-[var(--surface)] border border-[var(--border)] rounded-xl p-4 mt-3">
        <LessonBody body={body} />
        {keyPoints.length > 0 && (
          <div className="bg-[var(--surface2)] rounded-lg p-3 mt-3"><p className="font-mono-tech text-[10px] uppercase tracking-widest font-semibold mb-1.5">Pontos-chave</p><ul className="text-sm space-y-1">{keyPoints.map(k => <li key={k}>· {renderInline(k, `kp-${k}`)}</li>)}</ul></div>
        )}
        <LessonMindMap lessonKey={lessonKey} title={title} body={body} keyPoints={keyPoints} />
        <div className="flex items-baseline justify-between gap-2 mt-4">
          <p className="font-mono-tech text-[10px] uppercase tracking-widest font-semibold">Questões</p>
          <span className="font-mono-tech text-[11px] text-[var(--dim)]">{shownQuestions.length} difíceis</span>
        </div>
        {improveRunning && (
          <p role="status" className="font-mono-tech text-[11px] text-[var(--dim)] bg-[var(--surface2)] rounded-lg px-3 py-2 mt-2">
            Melhorando as alternativas das questões atuais em segundo plano — pode sair da aula, a geração continua no servidor e as questões novas estarão aqui quando voltar.
          </p>
        )}
        {needsImprove && state?.improve_job.status === "error" && (
          <div className="bg-[var(--surface2)] rounded-lg px-3 py-2 mt-2 flex items-center justify-between gap-2 flex-wrap">
            <p role="alert" className="text-[13px] text-[var(--danger)]">{state.improve_job.message || "Não consegui melhorar as questões atuais agora."}</p>
            <button onClick={() => startJob.mutate("improve")} disabled={startJob.isPending} className="text-[13px] font-bold text-[var(--accent)] disabled:opacity-40" aria-label="Tentar melhorar as questões atuais de novo">Tentar de novo</button>
          </div>
        )}
        {shownQuestions.map((q, qi) => {
          // A chave inclui o texto da questão: quando as questões são
          // melhoradas ou novas são somadas, respostas antigas não grudam
          // numa questão diferente.
          const key = `${lessonKey}-${qi}-${q.q.length}-${q.q.slice(0, 48)}`;
          const sel = quizAnswers[key]; const rev = revealed[key]; return (
          <div key={key} className="border border-[var(--border)] rounded-lg p-3 mt-2.5">
            <p className="font-semibold text-[15px]"><span className="font-mono-tech text-[var(--dim)] mr-1.5">{qi + 1}</span>{q.q}</p>
            <div className="space-y-1.5 mt-2">
              {q.options.map((op, oi) => { const isSel = sel === oi; return (
                <button key={oi} disabled={rev} onClick={() => { if (!frozenBase) setFrozenBase(baseQuestions); setQuizAnswers({ ...quizAnswers, [key]: oi }); }} aria-label={`Alternativa ${String.fromCharCode(65 + oi)}: ${op}`} aria-pressed={isSel}
                  className={`w-full text-left rounded-lg px-3 py-2 text-sm border ${rev && oi === q.answer ? "border-[var(--accent)] bg-[var(--accent-soft)] font-semibold" : rev && isSel && oi !== q.answer ? "border-[var(--danger)]" : isSel ? "border-[var(--accent)] bg-[var(--accent-soft)]" : "border-[var(--border)]"}`}>
                  <span className="font-mono-tech font-bold mr-1.5 text-[var(--dim)]">{String.fromCharCode(65 + oi)}</span>{op}{rev && oi === q.answer ? " ✓" : rev && isSel && oi !== q.answer ? " ✗" : ""}
                </button> ); })}
            </div>
            {!rev && <button disabled={sel === undefined} onClick={() => setRevealed({ ...revealed, [key]: true })} className="mt-2 text-sm font-bold text-[var(--accent)] disabled:opacity-40" aria-label={`Conferir questão ${qi + 1}`}>Conferir</button>}
            {rev && <p className={`text-sm mt-2 ${sel === q.answer ? "text-[var(--accent)] font-semibold" : ""}`}>{sel === q.answer ? "✓ " : "✗ "}{q.explain}</p>}
          </div> ); })}
        {readyMsg && <p role="status" className="font-mono-tech text-xs bg-[var(--surface2)] rounded-lg px-3 py-2 mt-3">{readyMsg}</p>}
        {state?.extra_job.status === "error" && (
          <p role="alert" className="text-sm text-[var(--danger)] mt-3">{state.extra_job.message || "Não consegui criar novas questões agora."}</p>
        )}
        {jobErr && <p role="alert" className="text-sm text-[var(--danger)] mt-3">{jobErr}</p>}
        <button
          onClick={() => { setReadyMsg(""); startJob.mutate("extra"); }}
          disabled={extraRunning || startJob.isPending}
          className="mt-3 w-full border border-[var(--accent)] text-[var(--accent)] font-bold rounded-lg py-2.5 text-sm inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
          aria-label={extraRunning ? "Novas questões sendo geradas em segundo plano" : "Criar novas questões para esta aula"}
        >
          <Sparkles size={15} aria-hidden />
          {extraRunning ? "Gerando novas questões em segundo plano…" : startJob.isPending ? "Iniciando…" : "Criar novas questões"}
        </button>
        <p className="font-mono-tech text-[11px] text-[var(--dim)] mt-1.5">
          {extraRunning
            ? "Pode sair da aula ou fechar o espaço — a geração continua no servidor e as questões novas estarão aqui quando voltar."
            : "Soma 3 questões novas e difíceis às atuais, sem apagar as já respondidas. A geração roda em segundo plano: pode sair da aula."}
        </p>
        <LessonChat title={title} body={body} keyPoints={keyPoints} />
        <button onClick={onToggle} className={`mt-3 w-full font-bold rounded-lg py-2.5 text-sm inline-flex items-center justify-center gap-1.5 ${isDone ? "border border-[var(--border)]" : "bg-[var(--accent)] text-[var(--accent-text)]"}`} aria-label={isDone ? `Desmarcar ${title}` : `Concluir ${title}`}>
          {isDone ? "Desmarcar" : <><Check size={15} aria-hidden /> Concluir</>}
        </button>
      </div>
    </>
  );
}

function FcLessonDetail({ id, done, onBack, onExit, onRestoredFallback, restored }: { id: string; done: Set<string>; onBack: () => void; onExit: () => void; onRestoredFallback: () => void; restored: boolean }) {
  const qc = useQueryClient();
  const [attempt, setAttempt] = useState(0);
  const [userStayed, setUserStayed] = useState(false);
  const lesson = useQuery({ queryKey: ["fc-lesson", id], queryFn: () => api.getFlashcardLesson({ id }), retry: 1, networkMode: "always", refetchOnWindowFocus: false, refetchOnReconnect: false });
  const toggle = useMutation({ mutationFn: async (v: { lessonId: string; completed: boolean }) => await api.toggleLesson(v), onSuccess: () => qc.invalidateQueries({ queryKey: ["bootstrap"] }) });
  // Demora vira painel com saída aos 7s. Se esta aula foi restaurada ao
  // abrir o espaço e falhar ou passar de 12s carregando, cai para a tela
  // inicial sozinho — abrir o espaço nunca pode prender o aluno numa aula
  // que não carrega. Tocar em "Tentar de novo" cancela a queda automática:
  // quem escolheu esperar, espera com os botões de saída na tela.
  const slow = useSlow(lesson.isPending, 7000, attempt);
  const tooSlow = useSlow(lesson.isPending, 12000, attempt);
  const exitedRef = useRef(false);
  useEffect(() => {
    if (!restored || userStayed || exitedRef.current) return;
    if (lesson.error || tooSlow) { exitedRef.current = true; onRestoredFallback(); }
  }, [restored, userStayed, lesson.error, tooSlow, onRestoredFallback]);
  const retry = async () => {
    setUserStayed(true);
    setAttempt(a => a + 1);
    await qc.cancelQueries({ queryKey: ["fc-lesson", id] });
    lesson.refetch();
  };
  const l = lesson.data;
  const isDone = done.has(id);
  return (
    <div>
      <LessonTopBar backLabel="Trilha" onBack={onBack} onExit={onExit} />
      {lesson.isPending && !slow && <p className="text-sm text-[var(--dim)] py-8 text-center" role="status">Carregando a aula…</p>}
      {lesson.isPending && slow && <LoadProblem message="A aula está demorando para carregar." onRetry={retry} onExit={onExit} />}
      {lesson.error && <LoadProblem message="Falha ao carregar a aula." onRetry={retry} onExit={onExit} />}
      {l && l.body.length === 0 && <LoadProblem message="Esta aula ainda não tem conteúdo." onRetry={retry} onExit={onExit} />}
      {l && l.body.length > 0 && <>
        <p className="font-mono-tech text-[10px] uppercase tracking-widest text-[var(--accent)] font-semibold">{l.group}</p>
        <h3 className="font-extrabold text-lg leading-snug mt-1">{l.title}</h3>
        <p className="font-mono-tech text-[11px] text-[var(--dim)] mt-1">{l.minutes} min · cobre {l.cards_covered} cartões deste tópico</p>
        <LessonContent key={l.id} lessonKey={l.id} subjectLabel={l.group} title={l.title} body={l.body} keyPoints={l.key_points} questions={l.questions} baseQuality={l.questions_quality} isDone={isDone} onToggle={() => toggle.mutate({ lessonId: l.id, completed: !isDone })} />
      </>}
    </div>
  );
}


// ---------- Concursos disponíveis (pesquisa diária + botão) ----------
interface AvailableExam {
  id: string; org: string; role: string; city: string; uf: string;
  scope: "prefeitura" | "estadual" | "federal" | "outro";
  registration_start: string | null; registration_end: string | null; exam_date: string | null;
  registration_url: string | null;
  source_url: string; source_name: string;
  state: "abertas" | "anunciado" | "encerrado" | "sem_data";
}
function fmtIsoDate(iso: string | null): string {
  if (!iso) return "não localizado";
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}
function registrationText(e: AvailableExam): string {
  if (e.registration_start && e.registration_end) return `${fmtIsoDate(e.registration_start)} a ${fmtIsoDate(e.registration_end)}`;
  if (e.registration_end) return `até ${fmtIsoDate(e.registration_end)}`;
  if (e.registration_start) return `a partir de ${fmtIsoDate(e.registration_start)}`;
  return "não localizado";
}
function daysUntil(iso: string): number {
  const [y = 1970, m = 1, d = 1] = iso.split("-").map(Number);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((new Date(y, m - 1, d).getTime() - today.getTime()) / 86400000);
}
function AvailableExams({ examName, onStudy, studying }: { examName: string | null; onStudy: (e: AvailableExam) => void; studying: boolean }) {
  const qc = useQueryClient();
  const list = useQuery({
    queryKey: ["available-exams"],
    queryFn: () => api.listAvailableExams({}),
    retry: 1, networkMode: "always", refetchOnWindowFocus: false, refetchOnReconnect: false,
    refetchInterval: q => (q.state.data?.status === "running" ? 5000 : false),
  });
  const search = useMutation({
    mutationFn: async () => await api.startExamSearch({ force: true }),
    onSuccess: data => qc.setQueryData(["available-exams"], data),
  });
  const data = list.data;
  const running = data?.status === "running" || search.isPending;
  const scopeLabel = { prefeitura: "Prefeitura", estadual: "Estadual", federal: "Federal", outro: "Concurso" } as const;
  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-extrabold">Disponíveis agora</h3>
        <button onClick={() => search.mutate()} disabled={running}
          className="bg-[var(--accent)] text-[var(--accent-text)] font-bold rounded-lg px-3.5 py-2 text-sm inline-flex items-center gap-1.5 disabled:opacity-50"
          aria-label="Pesquisar concursos disponíveis">
          <Search size={15} aria-hidden /> {running ? "Pesquisando…" : "Pesquisar concursos"}
        </button>
      </div>
      <p className="text-xs text-[var(--dim)]" role="status">
        {running
          ? "Pesquisando em segundo plano — pode sair da tela que continua."
          : data?.last_searched_at
            ? `Atualizado em ${new Date(data.last_searched_at).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })} · pesquisa diária automática`
            : "Prefeituras próximas e concursos abertos, pesquisados todo dia."}
      </p>
      {data?.status === "error" && data.message && (
        <p role="alert" className="text-sm text-[var(--danger)] bg-[var(--surface)] border border-[var(--danger)] rounded-xl px-4 py-3">{data.message}</p>
      )}
      {list.isPending && <p className="text-sm text-[var(--dim)]">Carregando…</p>}
      {data && data.exams.length === 0 && !running && (
        <p className="text-sm text-[var(--dim)] bg-[var(--surface)] border border-[var(--border)] rounded-xl px-4 py-3">
          {data.last_searched_at ? "Nenhum concurso aberto localizado na última pesquisa." : "Toque em Pesquisar concursos para buscar os abertos agora."}
        </p>
      )}
      {data?.exams.map(e => {
        const name = `${e.org}${e.role ? ` — ${e.role}` : ""}`;
        const isCurrent = examName === name.slice(0, 160);
        const left = e.registration_end ? daysUntil(e.registration_end) : null;
        const badge = e.state === "encerrado"
          ? { text: "Encerrado", cls: "bg-[var(--surface2)] text-[var(--dim)]" }
          : e.state === "anunciado"
            ? { text: "Anunciado", cls: "bg-[var(--accent-soft)] text-[var(--accent)]" }
            : e.state === "abertas" && left !== null && left <= 7
              ? { text: left <= 0 ? "Encerra hoje" : `Encerra em ${left}d`, cls: "bg-[var(--accent-soft)] text-[var(--gold)]" }
              : e.state === "abertas"
                ? { text: "Inscrições abertas", cls: "bg-[var(--accent-soft)] text-[var(--accent)]" }
                : null;
        return (
          <article key={e.id} className={`bg-[var(--surface)] border rounded-xl p-3.5 ${isCurrent ? "border-[var(--accent)]" : "border-[var(--border)]"} ${e.state === "encerrado" ? "opacity-60" : ""}`}>
            <div className="flex items-start justify-between gap-2">
              <h4 className="font-bold leading-snug">{e.org}</h4>
              {badge && <span className={`font-mono-tech text-[10px] font-semibold rounded px-1.5 py-0.5 shrink-0 ${badge.cls}`}>{badge.text}</span>}
            </div>
            <p className="font-mono-tech text-[11px] text-[var(--dim)] mt-0.5">
              {scopeLabel[e.scope]}{e.city ? ` · ${e.city}${e.uf ? `/${e.uf}` : ""}` : e.uf ? ` · ${e.uf}` : ""}
            </p>
            {e.role && <p className="text-sm mt-1">{e.role}</p>}
            <dl className="mt-2.5 space-y-1 text-sm">
              <div className="flex gap-2">
                <dt className="font-mono-tech text-[10px] uppercase tracking-[0.05em] whitespace-nowrap text-[var(--dim)] w-[92px] shrink-0 pt-0.5">Inscrições</dt>
                <dd className={`min-w-0 ${e.registration_start || e.registration_end ? "font-semibold" : "text-[var(--dim)]"}`}>{registrationText(e)}</dd>
              </div>
              <div className="flex gap-2">
                <dt className="font-mono-tech text-[10px] uppercase tracking-[0.05em] whitespace-nowrap text-[var(--dim)] w-[92px] shrink-0 pt-0.5">Prova</dt>
                <dd className={`min-w-0 ${e.exam_date ? "font-semibold" : "text-[var(--dim)]"}`}>{fmtIsoDate(e.exam_date)}</dd>
              </div>
            </dl>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 mt-3">
              {e.registration_url && e.state !== "encerrado" && (
                <a href={e.registration_url} target="_blank" rel="noreferrer"
                  className="bg-[var(--accent)] text-[var(--accent-text)] font-bold rounded-lg px-3 py-1.5 text-sm inline-flex items-center gap-1"
                  aria-label={`Inscrever-se em ${name}`}>
                  Inscrever-se <ExternalLink size={13} aria-hidden />
                </a>
              )}
              {(!e.registration_url || e.state === "encerrado" || e.registration_url !== e.source_url) && (
                <a href={e.source_url} target="_blank" rel="noreferrer" className="text-sm font-bold text-[var(--accent)] inline-flex items-center gap-1" aria-label={`Abrir fonte oficial de ${e.org}`}>
                  {e.source_name || "Fonte oficial"} <ExternalLink size={13} aria-hidden />
                </a>
              )}
              {isCurrent
                ? <span className="text-xs font-bold text-[var(--accent)] flex items-center gap-1"><Check size={12} aria-hidden /> Atual</span>
                : e.state !== "encerrado" && (
                  <button onClick={() => onStudy(e)} disabled={studying} className="text-sm font-bold disabled:opacity-50" aria-label={`Estudar para ${name}`}>Estudar para este</button>
                )}
            </div>
          </article>
        );
      })}
    </section>
  );
}

function Concurso({ exam, pack, go }: { exam: ExamState; pack: ExamPackData | null; go: (t: Tab) => void }) {
  const qc = useQueryClient();
  const [customName, setCustomName] = useState("");
  const [err, setErr] = useState("");
  const [showList, setShowList] = useState(!exam);
  const genPack = useMutation({
    mutationFn: async (focus: string) => await api.generateExamPack({ specificsFocus: focus }),
    onSuccess: () => { setErr(""); qc.invalidateQueries({ queryKey: ["bootstrap"] }); },
    onError: () => setErr("Falha ao gerar. Tente novamente."),
  });
  const select = useMutation({
    mutationFn: async (v: { examId: string; examName: string; custom: boolean; subjects: SubjectId[]; focus: string }) =>
      ({ res: await api.selectExam({ examId: v.examId, examName: v.examName, custom: v.custom, subjects: v.subjects }), focus: v.focus }),
    onSuccess: ({ res, focus }) => {
      setErr("");
      setShowList(false);
      qc.invalidateQueries({ queryKey: ["bootstrap"] });
      if (res.needs_pack) genPack.mutate(focus);
    },
    onError: () => setErr("Falha ao salvar. Tente novamente."),
  });
  const clear = useMutation({
    mutationFn: async () => await api.clearExam({}),
    onSuccess: () => { setShowList(true); qc.invalidateQueries({ queryKey: ["bootstrap"] }); },
  });
  const currentDef: ExamDef | undefined = exam ? EXAMS.find(e => e.id === exam.exam_id) : undefined;
  const generating = genPack.isPending || select.isPending;
  function chooseExam(def: ExamDef) {
    select.mutate({ examId: def.id, examName: `${def.name} — ${def.role}`, custom: false, subjects: def.subjects, focus: def.specificsFocus });
  }
  function chooseAvailable(e: AvailableExam) {
    const name = `${e.org}${e.role ? ` — ${e.role}` : ""}`.slice(0, 160);
    select.mutate({ examId: `disp-${e.id.replace(/[^a-z0-9]+/g, "-")}`.slice(0, 80), examName: name, custom: true, subjects: [], focus: "" });
  }
  function chooseCustom() {
    const name = customName.trim();
    if (name.length < 3) { setErr("Informe órgão e cargo."); return; }
    setErr("");
    select.mutate({ examId: `custom-${Date.now()}`, examName: name, custom: true, subjects: [], focus: "" });
  }
  return (
    <div className="space-y-4">
      <h2 className="font-extrabold text-lg">Concurso</h2>
      {err && <p role="alert" className="text-sm text-[var(--danger)] bg-[var(--surface)] border border-[var(--danger)] rounded-xl px-4 py-3">{err}</p>}
      {exam && (
        <section className="bg-[var(--surface)] border border-[var(--accent)] rounded-xl p-4">
          <p className="font-mono-tech text-[10px] uppercase tracking-widest text-[var(--accent)] font-semibold">Atual</p>
          <h3 className="font-extrabold mt-1">{exam.exam_name}</h3>
          {currentDef && <p className="text-xs text-[var(--dim)] font-mono-tech">{currentDef.org} · {currentDef.level}</p>}
          {generating && <p className="text-sm mt-3 text-[var(--dim)]" role="status">Gerando conteúdo…</p>}
          {!generating && !pack && (
            <button onClick={() => genPack.mutate(currentDef?.specificsFocus ?? "")} className="mt-3 bg-[var(--accent)] text-[var(--accent-text)] font-bold rounded-lg px-4 py-2 text-sm" aria-label="Gerar conteúdo">Gerar conteúdo</button>
          )}
          {pack && !generating && (
            <div className="mt-3">
              <div className="text-sm leading-relaxed"><Markdown text={pack.overview} /></div>
              <h4 className="font-bold mt-4 mb-1.5 text-sm">Específicos</h4>
              <ul className="text-sm space-y-1 text-[var(--dim)]">{pack.specificTopics.map(t => <li key={t}>· {t}</li>)}</ul>
              <div className="flex gap-2 mt-4 flex-wrap">
                <button onClick={() => go("especificos")} className="bg-[var(--accent)] text-[var(--accent-text)] font-bold rounded-lg px-4 py-2 text-sm" aria-label="Estudar Específicos">Específicos</button>
                <button onClick={() => go("simulados")} className="border border-[var(--border)] font-bold rounded-lg px-4 py-2 text-sm" aria-label="Fazer simulado">Simulado</button>
                <button onClick={() => genPack.mutate(currentDef?.specificsFocus ?? "")} className="border border-[var(--border)] rounded-lg px-3 py-2 text-sm inline-flex items-center gap-1.5" aria-label="Gerar novamente"><RotateCcw size={14} aria-hidden /> Regenerar</button>
              </div>
            </div>
          )}
          <div className="flex gap-4 mt-4">
            <button onClick={() => setShowList(!showList)} className="text-sm font-bold text-[var(--accent)]" aria-label="Trocar de concurso" aria-expanded={showList}>Trocar</button>
            <button onClick={() => clear.mutate()} className="text-sm text-[var(--dim)]" aria-label="Remover concurso">Remover</button>
          </div>
        </section>
      )}
      <AvailableExams examName={exam?.exam_name ?? null} onStudy={chooseAvailable} studying={select.isPending} />
      {(!exam || showList) && (
        <section className="space-y-2">
          <h3 className="font-extrabold pt-1">Catálogo</h3>
          {EXAMS.map(def => {
            const selected = exam?.exam_id === def.id;
            return (
              <button key={def.id} onClick={() => chooseExam(def)} disabled={select.isPending} aria-label={`Estudar para ${def.name}, ${def.role}`} aria-pressed={selected}
                className={`w-full text-left bg-[var(--surface)] border rounded-xl p-3.5 disabled:opacity-50 ${selected ? "border-[var(--accent)]" : "border-[var(--border)]"}`}>
                <span className="flex items-baseline justify-between gap-2"><span className="font-bold">{def.name}</span><span className="font-mono-tech text-[11px] text-[var(--dim)] shrink-0">{def.level}</span></span>
                <span className="text-sm text-[var(--dim)] block">{def.role} · {def.org}</span>
                <span className="flex flex-wrap gap-1 mt-2">{def.subjects.map(s => <span key={s} className="font-mono-tech text-[10px] rounded px-1.5 py-0.5 bg-[var(--surface2)]" style={{ color: subjColor(s) }}>{subjName(s)}</span>)}</span>
                {selected && <span className="text-xs font-bold text-[var(--accent)] flex items-center gap-1 mt-2"><Check size={12} aria-hidden /> Atual</span>}
              </button>
            );
          })}
          <div className="bg-[var(--surface)] border border-[var(--border)] rounded-xl p-3.5">
            <h4 className="font-bold text-sm">Outro concurso</h4>
            <form className="mt-2" onSubmit={e => { e.preventDefault(); chooseCustom(); }}>
              <label htmlFor="custom-exam" className="sr-only">Nome do concurso</label>
              <div className="flex gap-2">
                <input id="custom-exam" {...FIELDS.selectExam.examName} value={customName} onChange={e => setCustomName(e.target.value)} placeholder="Órgão — Cargo" className="flex-1 bg-[var(--surface)] border border-[var(--border)] rounded-lg px-3 py-2 min-w-0 text-sm" />
                <button type="submit" disabled={select.isPending} className="bg-[var(--accent)] text-[var(--accent-text)] font-bold rounded-lg px-4 text-sm disabled:opacity-40" aria-label="Estudar para este concurso">Estudar</button>
              </div>
            </form>
          </div>
        </section>
      )}
    </div>
  );
}

function Chat({ messages, examName, isIbge }: { messages: { id: number; role: string; content: string }[]; examName: string | null; isIbge: boolean }) {
  const qc = useQueryClient();
  const [text, setText] = useState("");
  const [err, setErr] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);
  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages.length]);
  const send = useMutation({
    mutationFn: async (t: string) => await api.sendChat({ text: t }),
    onSuccess: () => { setText(""); setErr(""); qc.invalidateQueries({ queryKey: ["bootstrap"] }); },
    onError: () => setErr("Falha ao enviar."),
  });
  const clear = useMutation({ mutationFn: async () => await api.clearChat({}), onSuccess: () => qc.invalidateQueries({ queryKey: ["bootstrap"] }) });
  const suggestions = isIbge
    ? ["Estabelecimento agropecuário?", "Escala 1:50.000", "ACR × ACS × Recenseador", "Produtor sem área?", "PCTs e AIOs"]
    : ["Contrapositiva", "Dispensa × inexigibilidade", "Art. 5º da CF", "Porcentagem e regra de três", "Prioridades do meu concurso"];
  void examName;
  return (
    <div>
      <div className="flex items-center justify-between mb-3">
        <h2 className="font-extrabold text-lg">Tutor</h2>
        {messages.length > 0 && <button onClick={() => clear.mutate()} className="text-[var(--dim)] p-1" aria-label="Limpar conversa"><Trash2 size={16} aria-hidden /></button>}
      </div>
      <div className="space-y-2.5">
        {messages.length === 0 && <div className="flex flex-wrap gap-1.5">{suggestions.map(s => <button key={s} onClick={() => send.mutate(s)} className="text-[13px] bg-[var(--surface)] border border-[var(--border)] rounded-full px-3 py-1.5" aria-label={`Perguntar: ${s}`}>{s}</button>)}</div>}
        {messages.map(m => (
          <div key={m.id} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
            <div className={`max-w-[88%] rounded-xl px-3.5 py-2.5 text-[15px] leading-relaxed ${m.role === "user" ? "bg-[var(--accent)] text-[var(--accent-text)] whitespace-pre-wrap" : "bg-[var(--surface)] border border-[var(--border)]"}`}>{m.role === "user" ? m.content : <Markdown text={m.content} />}</div>
          </div>
        ))}
        {send.isPending && <p className="text-sm text-[var(--dim)] font-mono-tech">…</p>}
        <div ref={bottomRef} />
      </div>
      <form className="sticky bottom-[68px] mt-4 bg-[var(--bg)] pt-2" onSubmit={e => { e.preventDefault(); if (!text.trim()) { setErr("Escreva sua pergunta."); return; } send.mutate(text.trim()); }}>
        <label htmlFor="chat-input" className="sr-only">Sua pergunta</label>
        <div className="flex gap-2">
          <input id="chat-input" {...FIELDS.sendChat.text} value={text} onChange={e => setText(e.target.value)} placeholder="Pergunte…" className="flex-1 bg-[var(--surface)] border border-[var(--border)] rounded-lg px-3.5 py-2.5 min-w-0" />
          <button type="submit" disabled={send.isPending} className="bg-[var(--accent)] text-[var(--accent-text)] rounded-lg px-4 inline-flex items-center" aria-label="Enviar"><Send size={17} aria-hidden /></button>
        </div>
        {err && <p className="text-sm text-[var(--danger)] mt-1">{err}</p>}
      </form>
    </div>
  );
}

function QuestionChat({ question, chosen, messages, onAppend }: { question: SimQ; chosen: number | undefined; messages: QChatMsg[]; onAppend: (msg: QChatMsg) => void }) {
  const [open, setOpen] = useState(messages.length > 0);
  const [text, setText] = useState("");
  const [err, setErr] = useState("");
  const inputId = `qchat-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const ask = useMutation({
    mutationFn: async (payload: Parameters<typeof api.askQuestion>[0]) => await api.askQuestion(payload),
    onSuccess: r => { setErr(""); onAppend({ role: "assistant", content: r.reply }); },
    onError: () => setErr("Falha ao responder."),
  });
  function send(t: string) {
    const trimmed = t.trim();
    if (!trimmed) { setErr("Escreva sua dúvida."); return; }
    setErr("");
    onAppend({ role: "user", content: trimmed });
    setText("");
    ask.mutate({
      question: question.q,
      options: question.options,
      answer: question.answer,
      explanation: question.explain,
      topic: question.topic,
      subject: subjName(question.subject),
      userAnswer: chosen ?? -1,
      text: trimmed,
      history: messages.slice(-10),
    });
  }
  const suggestions = chosen === undefined
    ? ["Explica o assunto", "O que preciso saber?"]
    : chosen === question.answer
      ? ["Por que as outras estão erradas?", "Exemplo prático"]
      : ["Por que errei?", "Explica de outro jeito", "Exemplo prático"];
  return (
    <section className="mt-3 bg-[var(--surface)] border border-[var(--border)] rounded-xl overflow-hidden">
      <button onClick={() => setOpen(!open)} aria-expanded={open} aria-label={open ? "Fechar dúvida" : "Abrir dúvida"}
        className="w-full text-left px-3.5 py-2.5 flex items-center gap-2">
        <MessageSquare size={16} className="text-[var(--accent)]" aria-hidden />
        <span className="font-semibold text-sm flex-1">Dúvida</span>
        {messages.length > 0 && <span className="font-mono-tech text-[11px] bg-[var(--surface2)] rounded px-1.5 py-0.5">{messages.length}</span>}
        {open ? <ChevronDown size={16} className="text-[var(--dim)]" aria-hidden /> : <ChevronRight size={16} className="text-[var(--dim)]" aria-hidden />}
      </button>
      {open && <div className="px-3.5 pb-3.5">
        {messages.length > 0 && <div className="space-y-2 mt-1">
          {messages.map((m, i) => (
            <div key={i} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
              <div className={`max-w-[88%] rounded-xl px-3 py-2 text-[15px] leading-relaxed ${m.role === "user" ? "bg-[var(--accent)] text-[var(--accent-text)] whitespace-pre-wrap" : "bg-[var(--surface2)]"}`}>
                {m.role === "user" ? m.content : <Markdown text={m.content} />}
              </div>
            </div>
          ))}
        </div>}
        {ask.isPending && <p className="text-sm text-[var(--dim)] mt-2 font-mono-tech">…</p>}
        <div className="flex flex-wrap gap-1.5 mt-2.5">
          {suggestions.map(s => <button key={s} disabled={ask.isPending} onClick={() => send(s)} className="text-[13px] bg-[var(--surface2)] rounded-full px-3 py-1.5 disabled:opacity-40" aria-label={`Perguntar: ${s}`}>{s}</button>)}
        </div>
        <form className="mt-2.5" onSubmit={e => { e.preventDefault(); send(text); }}>
          <label htmlFor={inputId} className="sr-only">Sua dúvida</label>
          <div className="flex gap-2">
            <input id={inputId} {...FIELDS.askQuestion.text} value={text} onChange={e => setText(e.target.value)} placeholder="Sua dúvida…" className="flex-1 bg-[var(--surface)] border border-[var(--border)] rounded-lg px-3 py-2 min-w-0 text-sm" />
            <button type="submit" disabled={ask.isPending} className="bg-[var(--accent)] text-[var(--accent-text)] rounded-lg px-3.5 disabled:opacity-40 inline-flex items-center" aria-label="Enviar dúvida"><Send size={15} aria-hidden /></button>
          </div>
          {err && <p className="text-sm text-[var(--danger)] mt-1">{err}</p>}
        </form>
      </div>}
    </section>
  );
}

function inkColor(): string {
  try { return getComputedStyle(document.documentElement).getPropertyValue("--text").trim() || "#1C2420"; } catch { return "#1C2420"; }
}

function inkBBox(canvas: HTMLCanvasElement): { x: number; y: number; w: number; h: number } | null {
  const c = canvas.getContext("2d", { willReadFrequently: true });
  if (!c) return null;
  const { data, width, height } = c.getImageData(0, 0, canvas.width, canvas.height);
  let minX = width, minY = height, maxX = -1, maxY = -1;
  for (let y = 0; y < height; y += 2) for (let x = 0; x < width; x += 2) {
    if (data[(y * width + x) * 4 + 3]! > 10) { if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; }
  }
  if (maxX < 0) return null;
  return { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
}

// Rascunho de desenho livre por questão: lápis, borracha, altura expansível
// para baixo e botão "Arrumar desenho", que reconhece os números e traços
// (ação recognizeSketch) e redesenha o conteúdo como texto limpo, no mesmo
// lugar e tamanho aproximado do desenho original.
function SketchPad({ sketch, onChange }: { sketch?: SketchData; onChange: (v: SketchData | null) => void }) {
  const [open, setOpen] = useState(!!sketch?.dataUrl);
  const [tool, setTool] = useState<"pen" | "eraser">("pen");
  const [height, setHeight] = useState(sketch?.height ?? 260);
  const [caption, setCaption] = useState("");
  const [err, setErr] = useState("");
  const [canUndo, setCanUndo] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sketchRef = useRef(sketch);
  sketchRef.current = sketch;
  const drawingRef = useRef(false);
  const lastRef = useRef<{ x: number; y: number } | null>(null);
  const inkRef = useRef(!!sketch?.dataUrl);
  const undoRef = useRef<string | null>(null);

  const redraw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.round(rect.width * dpr));
    canvas.height = Math.max(1, Math.round(height * dpr));
    const c = canvas.getContext("2d", { willReadFrequently: true });
    if (!c) return;
    c.lineCap = "round"; c.lineJoin = "round";
    const src = sketchRef.current?.dataUrl;
    if (src) {
      const img = new Image();
      img.onload = () => { c.drawImage(img, 0, 0, canvas.width, img.height * (canvas.width / img.width)); };
      img.src = src;
    }
  }, [height]);
  useEffect(() => { if (open) redraw(); }, [open, redraw ]);

  function persist() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    onChange({ dataUrl: canvas.toDataURL("image/png"), height });
  }

  function pointerPos(e: ReactPointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return { x: (e.clientX - rect.left) * (canvas.width / rect.width), y: (e.clientY - rect.top) * (canvas.height / rect.height) };
  }

  function strokeTo(x: number, y: number) {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const c = canvas.getContext("2d");
    if (!c) return;
    const last = lastRef.current ?? { x, y };
    c.globalCompositeOperation = tool === "eraser" ? "destination-out" : "source-over";
    c.strokeStyle = inkColor();
    c.lineWidth = tool === "eraser" ? canvas.width / 16 : Math.max(2.5, canvas.width / 220);
    c.beginPath(); c.moveTo(last.x, last.y); c.lineTo(x, y); c.stroke();
    lastRef.current = { x, y };
  }

  function endStroke() {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    lastRef.current = null;
    persist();
  }

  function changeHeight(delta: number) {
    const nh = Math.min(960, Math.max(180, height + delta));
    if (nh === height) return;
    const canvas = canvasRef.current;
    const dataUrl = canvas ? canvas.toDataURL("image/png") : sketch?.dataUrl ?? "";
    setHeight(nh);
    onChange({ dataUrl, height: nh });
  }

  function clearAll() {
    const canvas = canvasRef.current;
    if (canvas) { const c = canvas.getContext("2d"); c?.clearRect(0, 0, canvas.width, canvas.height); }
    inkRef.current = false;
    undoRef.current = null;
    setCanUndo(false);
    setCaption("");
    setErr("");
    onChange(null);
  }

  function undoRecognize() {
    const canvas = canvasRef.current;
    const src = undoRef.current;
    if (!canvas || !src) return;
    const c = canvas.getContext("2d");
    if (!c) return;
    const img = new Image();
    img.onload = () => {
      c.globalCompositeOperation = "source-over";
      c.clearRect(0, 0, canvas.width, canvas.height);
      c.drawImage(img, 0, 0, canvas.width, img.height * (canvas.width / img.width));
      persist();
    };
    img.src = src;
    undoRef.current = null;
    setCanUndo(false);
    setCaption("");
  }

  function applyRecognized(text: string) {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const c = canvas.getContext("2d", { willReadFrequently: true });
    if (!c) return;
    undoRef.current = canvas.toDataURL("image/png");
    setCanUndo(true);
    const bbox = inkBBox(canvas);
    c.globalCompositeOperation = "source-over";
    c.clearRect(0, 0, canvas.width, canvas.height);
    const lines = text.split("\n").map(s => s.trim()).filter(Boolean);
    c.fillStyle = inkColor();
    c.textBaseline = "top";
    if (bbox && lines.length > 0) {
      const lineH = bbox.h / lines.length;
      const fontSize = Math.max(14, Math.min(lineH * 0.82, 140));
      c.font = `700 ${fontSize}px Archivo, system-ui, sans-serif`;
      lines.forEach((ln, i) => { c.fillText(ln, bbox.x, bbox.y + i * lineH + (lineH - fontSize) / 2, Math.max(40, canvas.width - bbox.x - 8)); });
    } else if (lines.length > 0) {
      c.font = "700 28px Archivo, system-ui, sans-serif";
      lines.forEach((ln, i) => { c.fillText(ln, 16, 16 + i * 36, canvas.width - 32); });
    }
    inkRef.current = true;
    setCaption(lines.join("\n"));
    persist();
  }

  const recognize = useMutation({
    mutationFn: async (payload: Parameters<typeof api.recognizeSketch>[0]) => await api.recognizeSketch(payload),
    onSuccess: r => {
      if (!r.text.trim()) { setErr("Não reconheci. Desenhe maior e mais espaçado."); return; }
      setErr("");
      applyRecognized(r.text.trim());
    },
    onError: () => setErr("Falha ao reconhecer."),
  });

  function runRecognize() {
    const canvas = canvasRef.current;
    if (!canvas || !inkRef.current) { setErr("Desenhe primeiro."); return; }
    setErr("");
    const scale = Math.min(1, 900 / canvas.width);
    const off = document.createElement("canvas");
    off.width = Math.max(1, Math.round(canvas.width * scale));
    off.height = Math.max(1, Math.round(canvas.height * scale));
    const oc = off.getContext("2d");
    if (!oc) return;
    oc.fillStyle = "#ffffff";
    oc.fillRect(0, 0, off.width, off.height);
    oc.drawImage(canvas, 0, 0, off.width, off.height);
    const url = off.toDataURL("image/jpeg", 0.85);
    const dataBase64 = url.split(",")[1];
    if (!dataBase64) { setErr("Falha ao preparar."); return; }
    recognize.mutate({ image: { dataBase64, mimeType: "image/jpeg" } });
  }

  const toolBtn = (active: boolean) => `rounded-lg px-3 py-1.5 text-sm font-semibold border inline-flex items-center gap-1.5 ${active ? "bg-[var(--accent)] text-[var(--accent-text)] border-transparent" : "border-[var(--border)] bg-[var(--surface)]"}`;

  return (
    <section className="mt-3 bg-[var(--surface)] border border-[var(--border)] rounded-xl overflow-hidden">
      <button onClick={() => setOpen(!open)} aria-expanded={open} aria-label={open ? "Fechar rascunho" : "Abrir rascunho"}
        className="w-full text-left px-3.5 py-2.5 flex items-center gap-2">
        <Pencil size={16} className="text-[var(--accent)]" aria-hidden />
        <span className="font-semibold text-sm flex-1">Rascunho</span>
        {open ? <ChevronDown size={16} className="text-[var(--dim)]" aria-hidden /> : <ChevronRight size={16} className="text-[var(--dim)]" aria-hidden />}
      </button>
      {open && <div className="px-3.5 pb-3.5">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Ferramentas">
          <button onClick={() => setTool("pen")} aria-pressed={tool === "pen"} aria-label="Lápis" className={toolBtn(tool === "pen")}><Pencil size={14} aria-hidden /> Lápis</button>
          <button onClick={() => setTool("eraser")} aria-pressed={tool === "eraser"} aria-label="Borracha" className={toolBtn(tool === "eraser")}><Eraser size={14} aria-hidden /> Borracha</button>
          <button onClick={runRecognize} disabled={recognize.isPending} aria-label="Arrumar desenho" className="rounded-lg px-3 py-1.5 text-sm font-semibold bg-[var(--accent)] text-[var(--accent-text)] disabled:opacity-40 inline-flex items-center gap-1.5"><Sparkles size={14} aria-hidden /> {recognize.isPending ? "…" : "Arrumar"}</button>
          {canUndo && <button onClick={undoRecognize} aria-label="Desfazer arrumação" className="rounded-lg px-3 py-1.5 text-sm font-semibold border border-[var(--border)] inline-flex items-center gap-1.5"><Undo2 size={14} aria-hidden /> Desfazer</button>}
          <button onClick={clearAll} aria-label="Limpar" className="rounded-lg px-3 py-1.5 text-sm font-semibold border border-[var(--border)] text-[var(--danger)] inline-flex items-center gap-1.5"><Trash2 size={14} aria-hidden /></button>
        </div>
        <div className="mt-2.5 rounded-lg border border-[var(--border)] overflow-hidden" style={{ backgroundColor: "var(--surface)", backgroundImage: "linear-gradient(var(--surface2) 1px, transparent 1px)", backgroundSize: "100% 28px" }}>
          <canvas ref={canvasRef} role="img" aria-label="Área de desenho"
            style={{ width: "100%", height, display: "block", touchAction: "none", cursor: tool === "eraser" ? "cell" : "crosshair" }}
            onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); drawingRef.current = true; const p = pointerPos(e); lastRef.current = p; if (tool === "pen") inkRef.current = true; strokeTo(p.x, p.y); }}
            onPointerMove={e => { if (drawingRef.current) { const p = pointerPos(e); strokeTo(p.x, p.y); } }}
            onPointerUp={endStroke} onPointerCancel={endStroke} />
        </div>
        {caption && <p className="font-mono-tech text-sm mt-2 whitespace-pre-wrap">{caption}</p>}
        {err && <p className="text-sm text-[var(--danger)] mt-2">{err}</p>}
        <div className="flex gap-2 mt-2.5">
          <button onClick={() => changeHeight(140)} disabled={height >= 960} aria-label="Aumentar espaço" className="flex-1 border border-[var(--border)] rounded-lg py-1.5 text-sm disabled:opacity-40 inline-flex items-center justify-center gap-1"><Plus size={14} aria-hidden /> Altura</button>
          <button onClick={() => changeHeight(-140)} disabled={height <= 180} aria-label="Diminuir espaço" className="flex-1 border border-[var(--border)] rounded-lg py-1.5 text-sm disabled:opacity-40 inline-flex items-center justify-center gap-1"><Minus size={14} aria-hidden /> Altura</button>
        </div>
      </div>}
    </section>
  );
}

function Simulados({ attempts, goChat, session, setSession, bank, examSubjects, examName }: { attempts: { id: number; total: number; correct: number; score_pct: number; weak_topics_json: string; created_at: string }[]; goChat: () => void; session: SimSession | null; setSession: Dispatch<SetStateAction<SimSession | null>>; bank: SimQ[]; examSubjects: SubjectId[]; examName: string | null }) {
  const qc = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [startErr, setStartErr] = useState("");
  const [cfg, setCfg] = useState<SimConfig>(() => loadSimConfig() ?? { count: 15, subjects: examSubjects });
  const quiz = session?.quiz ?? null;
  const idx = session?.idx ?? 0;
  const answers = session?.answers ?? [];
  const result = session?.result ?? null;
  const save = useMutation({
    mutationFn: async (payload: Parameters<typeof api.saveSimulado>[0]) => await api.saveSimulado(payload),
    onSuccess: (r, payload) => { if (session) setSession({ ...session, result: { pct: r.score_pct, correct: payload.correct, evaluation: r.evaluation } }); qc.invalidateQueries({ queryKey: ["bootstrap"] }); },
  });
  // Simulado novo = questões INÉDITAS no nível das provas do IBGE, geradas em
  // SEGUNDO PLANO no servidor (startSimuladoGeneration + tarefa do agente):
  // apertar para gerar registra o trabalho lá, e sair da tela, trocar de aba
  // ou fechar o espaço não perde nem reinicia a geração — ao voltar, esta
  // tela lê o andamento e adota o simulado pronto. O servidor guarda o
  // histórico de questões já usadas e proíbe repetição; NÃO há reserva do
  // banco das lições (era ela que repetia as mesmas questões): se a geração
  // falhar, aparece o erro com "tentar de novo".
  const genStatus = useQuery({
    queryKey: ["simulado-gen"],
    queryFn: () => api.simuladoGenerationStatus({}),
    retry: 1,
    networkMode: "always",
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    refetchInterval: q => (q.state.data?.status === "running" ? 4000 : false),
  });
  const genState = genStatus.data;
  const generating = genState?.status === "running";
  const genError = genState?.status === "error" ? ((genState.message || "").split(" | ")[0] || "Não consegui gerar o simulado agora. Toque em tentar de novo.") : "";
  const startGen = useMutation({
    mutationFn: async (c: SimConfig) => await api.startSimuladoGeneration({
      count: c.count,
      subjects: c.subjects,
      // Banco das lições + simulado atual: entram no histórico
      // anti-repetição do servidor, para nunca voltarem num simulado novo.
      avoid: [...bank, ...(session?.quiz ?? [])].map(q => ({ q: q.q, subject: q.subject, topic: q.topic })).slice(0, 300),
    }),
    onSuccess: r => { setStartErr(""); qc.setQueryData(["simulado-gen"], r); },
    onError: e => setStartErr(e instanceof Error ? e.message : "Não consegui iniciar a geração. Toque em tentar de novo."),
  });
  const ackGen = useMutation({
    mutationFn: async (token: string) => await api.ackSimuladoGeneration({ token }),
    onSuccess: r => qc.setQueryData(["simulado-gen"], r),
  });
  const ackMutate = ackGen.mutate;
  // Adoção do simulado pronto: uma única vez por geração (genToken na
  // sessão). Se a sessão atual já é deste simulado, só confirma a adoção —
  // sair e voltar nunca reseta as respostas nem troca as questões no meio.
  const adoptedTokenRef = useRef("");
  useEffect(() => {
    if (!genState || genState.status !== "done" || !genState.token || genState.questions.length === 0) return;
    if (adoptedTokenRef.current === genState.token) return;
    adoptedTokenRef.current = genState.token;
    if (session?.genToken !== genState.token) {
      setSession({ quiz: genState.questions, idx: 0, answers: [], result: null, chats: {}, sketches: {}, genToken: genState.token });
    }
    ackMutate(genState.token);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [genState, ackMutate]);
  function updateCfg(next: SimConfig) { setCfg(next); saveSimConfig(next); }
  function toggleSubject(s: SubjectId) {
    const has = cfg.subjects.includes(s);
    if (has && cfg.subjects.length === 1) return;
    const subjects = has ? cfg.subjects.filter(x => x !== s) : SUBJECTS.filter(x => x.id === s || cfg.subjects.includes(x.id)).map(x => x.id);
    updateCfg({ ...cfg, subjects });
  }
  function start() { setEditing(false); setStartErr(""); startGen.mutate(cfg); }
  function setSketch(qi: number, v: SketchData | null) {
    setSession(prev => { if (!prev) return prev; const sketches = { ...prev.sketches }; if (v) sketches[qi] = v; else delete sketches[qi]; return { ...prev, sketches }; });
  }
  function appendQChat(qi: number, msg: QChatMsg) {
    setSession(prev => prev ? { ...prev, chats: { ...prev.chats, [qi]: [...(prev.chats[qi] ?? []), msg].slice(-30) } } : prev);
  }
  function abandon() { setSession(null); }
  function finish(finalAnswers: number[], qs: SimQ[]) {
    let correct = 0; const breakdown: Record<string, { total: number; correct: number }> = {}; const weak: string[] = []; const wrong: string[] = [];
    qs.forEach((q, i) => { const name = subjName(q.subject); breakdown[name] = breakdown[name] ?? { total: 0, correct: 0 }; breakdown[name].total++; if (finalAnswers[i] === q.answer) { correct++; breakdown[name].correct++; } else { if (!weak.includes(q.topic)) weak.push(q.topic); wrong.push(`${q.topic}: "${q.q}" — correto: ${q.options[q.answer]}`); } });
    save.mutate({ total: qs.length, correct, breakdown, weakTopics: weak, wrongDetails: wrong.slice(0, 12) });
  }
  if (result) return (
    <div className="bg-[var(--surface)] border border-[var(--border)] rounded-xl p-5 text-center">
      <p className="text-5xl font-extrabold font-display font-mono-tech" style={{ color: result.pct >= 70 ? "var(--accent)" : "var(--gold)" }}>{result.pct}%</p>
      <p className="font-mono-tech text-sm text-[var(--dim)] mt-1">{result.correct}/{quiz?.length ?? cfg.count}</p>
      <div className="text-sm mt-3 text-left"><Markdown text={result.evaluation} /></div>
      {(generating || startGen.isPending) && <p role="status" className="font-mono-tech text-xs bg-[var(--surface2)] rounded-lg px-3 py-2 mt-4">Gerando novo simulado em segundo plano… pode sair da tela, ele continua gerando e estará pronto quando você voltar.</p>}
      {(genError || startErr) && <p role="alert" className="text-sm text-[var(--danger)] mt-4">{genError || startErr}</p>}
      <div className="flex gap-2 mt-4 justify-center flex-wrap">
        <button onClick={goChat} className="bg-[var(--accent)] text-[var(--accent-text)] font-bold rounded-lg px-4 py-2 text-sm" aria-label="Chat">Chat</button>
        <button onClick={start} disabled={generating || startGen.isPending} className="border border-[var(--border)] font-bold rounded-lg px-4 py-2 text-sm disabled:opacity-40" aria-label="Outro simulado">{generating || startGen.isPending ? "Gerando…" : genError || startErr ? "Tentar de novo" : "Novo simulado"}</button>
      </div>
    </div>
  );
  if (quiz) { const q = quiz[idx]!; const isLast = idx === quiz.length - 1; const chosen = answers[idx]; const answered = chosen !== undefined; const isCorrect = answered && chosen === q.answer; return (
    <div>
      {generating && !result && <p role="status" className="font-mono-tech text-xs bg-[var(--surface2)] rounded-lg px-3 py-2 mb-3">Um novo simulado está gerando em segundo plano.</p>}
      <div className="flex justify-between font-mono-tech text-xs text-[var(--dim)]"><span>{idx + 1}/{quiz.length}</span><span style={{ color: subjColor(q.subject) }} className="font-semibold">{subjName(q.subject)} · {q.topic}</span></div>
      <div className="h-1 bg-[var(--surface2)] rounded-full mt-1.5 mb-4 overflow-hidden"><div className="h-full bg-[var(--accent)]" style={{ width: `${((idx) / quiz.length) * 100}%` }} /></div>
      <h2 className="font-bold text-[17px] leading-snug">{q.q}</h2>
      <div className="space-y-1.5 mt-3">
        {q.options.map((op, i) => { const sel = chosen === i; const isAnswer = i === q.answer;
          const cls = !answered
            ? "border-[var(--border)] bg-[var(--surface)]"
            : isAnswer
              ? "border-[var(--accent)] bg-[var(--accent-soft)] font-semibold"
              : sel
                ? "border-[var(--danger)] bg-[var(--surface)] font-semibold"
                : "border-[var(--border)] bg-[var(--surface)] opacity-50";
          return (
          <Fragment key={i}>
            <button onClick={() => { if (!session || answered) return; const na = [...answers]; na[idx] = i; setSession({ ...session, answers: na }); }} aria-label={`Alternativa ${String.fromCharCode(65 + i)}: ${op}`} aria-pressed={sel} disabled={answered && !sel}
              className={`w-full text-left rounded-lg px-3.5 py-2.5 border text-[15px] ${cls}`}>
              <span className="font-mono-tech font-bold mr-2 text-[var(--dim)]">{String.fromCharCode(65 + i)}</span>{op}
              {answered && isAnswer && <Check size={15} className="inline ml-2 text-[var(--accent)]" aria-hidden />}
              {answered && sel && !isAnswer && <X size={15} className="inline ml-2 text-[var(--danger)]" aria-hidden />}
            </button>
            {answered && sel && (
              <div role="status" className={`rounded-lg px-3.5 py-2.5 border ${isCorrect ? "border-[var(--accent)] bg-[var(--accent-soft)]" : "border-[var(--danger)] bg-[var(--surface)]"}`}>
                <p className="font-bold text-sm inline-flex items-center gap-1.5">{isCorrect ? <><Check size={15} aria-hidden /> Correto</> : <><X size={15} aria-hidden /> Incorreto · {String.fromCharCode(65 + q.answer)}</>}</p>
                <p className="text-sm leading-relaxed mt-0.5">{q.explain}</p>
              </div>
            )}
          </Fragment> ); })}
      </div>
      <SketchPad key={`sketch-${idx}`} sketch={session?.sketches[idx]} onChange={v => setSketch(idx, v)} />
      <QuestionChat key={idx} question={q} chosen={chosen} messages={session?.chats[idx] ?? []} onAppend={msg => appendQChat(idx, msg)} />
      <button disabled={answers[idx] === undefined || save.isPending} onClick={() => { if (!session) return; if (isLast) finish(answers, quiz); else setSession({ ...session, idx: idx + 1 }); }}
        className="mt-3 w-full bg-[var(--accent)] text-[var(--accent-text)] font-bold rounded-lg py-3 disabled:opacity-40 inline-flex items-center justify-center gap-2" aria-label={isLast ? "Finalizar" : "Próxima"}>
        {save.isPending ? "Avaliando…" : isLast ? "Finalizar" : <>Próxima <ArrowRight size={16} aria-hidden /></>}
      </button>
      <button onClick={abandon} disabled={save.isPending} className="mt-1.5 w-full text-xs text-[var(--dim)] disabled:opacity-40 py-1" aria-label="Desistir">Desistir</button>
    </div>
  ); }
  const dist = distribute(cfg.count, cfg.subjects);
  void examName;
  return (
    <div className="space-y-4">
      <section className="bg-[var(--surface)] border border-[var(--border)] rounded-xl p-4">
        <h2 className="font-extrabold text-lg">Simulado</h2>
        <p className="font-mono-tech text-xs text-[var(--dim)] mt-2">{cfg.count} questões · {dist.map(d => `${subjName(d.subject)} ${d.n}`).join(" · ")}</p>
        {(generating || startGen.isPending) && <p role="status" className="font-mono-tech text-xs bg-[var(--surface2)] rounded-lg px-3 py-2 mt-3">Gerando seu simulado em segundo plano… pode sair da tela ou fechar o espaço, ele continua gerando e estará pronto quando você voltar.</p>}
        {(genError || startErr) && <p role="alert" className="text-sm text-[var(--danger)] mt-3">{genError || startErr}</p>}
        <div className="flex gap-2 mt-3">
          <button onClick={start} disabled={generating || startGen.isPending} className="flex-1 bg-[var(--accent)] text-[var(--accent-text)] font-bold rounded-lg py-2.5 disabled:opacity-40 inline-flex items-center justify-center gap-2" aria-label="Começar simulado"><Play size={16} aria-hidden /> {generating || startGen.isPending ? "Gerando…" : genError || startErr ? "Tentar de novo" : "Começar"}</button>
          <button onClick={() => setEditing(!editing)} aria-expanded={editing} aria-label="Configurar simulado"
            className="border border-[var(--border)] rounded-lg px-3.5 bg-[var(--surface)] inline-flex items-center" ><Settings2 size={17} aria-hidden /></button>
        </div>
        {editing && (
          <div className="mt-4 border-t border-[var(--border)] pt-3">
            <p className="font-mono-tech text-[11px] uppercase tracking-widest text-[var(--dim)]">Questões</p>
            <div className="flex flex-wrap gap-1.5 mt-2" role="group" aria-label="Quantidade de questões">
              {[5, 10, 15, 20, 25, 30].map(n => (
                <button key={n} onClick={() => updateCfg({ ...cfg, count: n })} aria-pressed={cfg.count === n} aria-label={`${n} questões`}
                  className={`rounded-lg px-3.5 py-1.5 text-sm font-bold border font-mono-tech ${cfg.count === n ? "bg-[var(--accent)] text-[var(--accent-text)] border-transparent" : "border-[var(--border)] bg-[var(--surface)]"}`}>{n}</button>
              ))}
            </div>
            <div className="flex items-center gap-3 mt-2.5">
              <button onClick={() => updateCfg({ ...cfg, count: Math.max(5, cfg.count - 1) })} disabled={cfg.count <= 5} className="w-9 h-9 rounded-lg border border-[var(--border)] disabled:opacity-40 inline-flex items-center justify-center" aria-label="Diminuir"><Minus size={15} aria-hidden /></button>
              <span className="font-mono-tech font-bold w-10 text-center" aria-live="polite">{cfg.count}</span>
              <button onClick={() => updateCfg({ ...cfg, count: Math.min(30, cfg.count + 1) })} disabled={cfg.count >= 30} className="w-9 h-9 rounded-lg border border-[var(--border)] disabled:opacity-40 inline-flex items-center justify-center" aria-label="Aumentar"><Plus size={15} aria-hidden /></button>
            </div>
            <p className="font-mono-tech text-[11px] uppercase tracking-widest text-[var(--dim)] mt-4">Matérias</p>
            <div className="space-y-1.5 mt-2">
              {SUBJECTS.map(s => { const on = cfg.subjects.includes(s.id); const dn = dist.find(d => d.subject === s.id)?.n; return (
                <label key={s.id} className={`flex items-center gap-2.5 rounded-lg border px-3 py-2 cursor-pointer ${on ? "border-[var(--accent)] bg-[var(--accent-soft)]" : "border-[var(--border)] bg-[var(--surface)]"}`}>
                  <input type="checkbox" checked={on} onChange={() => toggleSubject(s.id)} className="w-4 h-4 shrink-0" aria-label={`Incluir ${s.name}`} />
                  <span className="w-1.5 h-5 rounded-full shrink-0" style={{ background: s.color }} aria-hidden />
                  <span className="flex-1 font-medium text-sm">{s.name}</span>
                  {on && <span className="font-mono-tech text-xs text-[var(--dim)]">{dn}</span>}
                </label> ); })}
            </div>
            <div className="flex gap-1.5 mt-3 flex-wrap">
              <button onClick={() => updateCfg({ ...cfg, subjects: examSubjects })} className="text-[13px] font-semibold border border-[var(--border)] rounded-lg px-3 py-1.5" aria-label="Matérias do concurso">Do concurso</button>
              <button onClick={() => updateCfg({ ...cfg, subjects: SUBJECTS.map(s => s.id) })} className="text-[13px] font-semibold border border-[var(--border)] rounded-lg px-3 py-1.5" aria-label="Todas">Todas</button>
              <button onClick={() => { setEditing(false); start(); }} disabled={generating || startGen.isPending} className="text-[13px] font-bold bg-[var(--accent)] text-[var(--accent-text)] rounded-lg px-3 py-1.5 disabled:opacity-40" aria-label="Começar">Começar</button>
            </div>
          </div>
        )}
      </section>
      {attempts.length > 0 && <section><h3 className="font-bold text-sm mb-2">Histórico</h3><div className="divide-y divide-[var(--border)] border border-[var(--border)] rounded-xl bg-[var(--surface)] overflow-hidden">{attempts.map(a => { let weak: string[] = []; try { weak = JSON.parse(a.weak_topics_json); } catch { weak = []; } return (
        <div key={a.id} className="px-3.5 py-2.5 flex gap-3 items-center">
          <span className="font-mono-tech font-bold" style={{ color: a.score_pct >= 70 ? "var(--accent)" : "var(--gold)" }}>{a.score_pct}%</span>
          <span className="flex-1 text-sm min-w-0"><span className="font-mono-tech text-xs">{a.correct}/{a.total} · {new Date(a.created_at).toLocaleDateString("pt-BR")}</span>{weak.length > 0 && <span className="text-[var(--dim)] block truncate">{weak.join(", ")}</span>}</span>
        </div> ); })}</div></section>}
    </div>
  );
}

type AnkiCard = { id: string; group: string; topic: string; front: string; back: string; image: string | null; image_back: string | null };
const ANKI_PAGE = 60;

// Imagem remota de um cartão importado: se o endereço não carregar, some sem
// quebrar o card (o texto continua valendo).
function CardImage({ src, alt }: { src: string; alt: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  return <img src={src} alt={alt} loading="lazy" onError={() => setFailed(true)} className="mt-3 max-h-64 w-auto max-w-full rounded-lg border border-[var(--border)] object-contain self-start" />;
}

function Flashcards({ status, cards }: { status: Map<string, string>; cards: Flashcard[] }) {
  const qc = useQueryClient();
  const [filter, setFilter] = useState<string>("todos");
  const [i, setI] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const set = useMutation({ mutationFn: async (v: { cardId: string; status: "known" | "review" }) => await api.setFlashcard(v), onSuccess: () => qc.invalidateQueries({ queryKey: ["bootstrap"] }) });
  const stats = useQuery({ queryKey: ["flashcard-stats"], queryFn: () => api.flashcardStats({}), refetchOnWindowFocus: false, refetchOnReconnect: false });
  const [impOpen, setImpOpen] = useState(false);
  const [impGroup, setImpGroup] = useState("");
  const [impMsg, setImpMsg] = useState("");
  const [impErr, setImpErr] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const imp = useMutation({
    mutationFn: async (v: { content: string; group: string }) => await api.importFlashcardsTxt(v),
    onSuccess: (r) => {
      setImpErr("");
      setImpMsg(`+${r.imported} importados · ${r.already_existed} já existiam${r.skipped ? ` · ${r.skipped} ignorados` : ""} · total ${r.total}`);
      qc.invalidateQueries({ queryKey: ["flashcard-stats"] });
      qc.invalidateQueries({ queryKey: ["fc-lessons-index"] });
    },
    onError: () => { setImpMsg(""); setImpErr("Não consegui importar esse arquivo. Confira se é um .txt exportado do Anki (frente e verso separados por tabulação)."); },
  });
  function onPickFile(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    if (f.size > 7_500_000) { setImpMsg(""); setImpErr("Arquivo muito grande (máx. ~7 MB). Divide a exportação e importa em partes."); return; }
    f.text()
      .then(content => { setImpErr(""); imp.mutate({ content, group: impGroup.trim() }); })
      .catch(() => setImpErr("Não consegui ler o arquivo."));
  }
  const ankiTotal = stats.data?.total ?? 0;
  const isAnki = filter.startsWith("anki:");
  const ankiGroup = filter.startsWith("anki:g:") ? filter.slice(7) : "";
  const ankiReview = filter === "anki:review";
  const page = Math.floor(i / ANKI_PAGE);
  const ankiQuery = useQuery({
    queryKey: ["anki-cards", ankiGroup, ankiReview, page],
    queryFn: () => api.listFlashcards({ group: ankiGroup, onlyReview: ankiReview, offset: page * ANKI_PAGE, limit: ANKI_PAGE }),
    enabled: isAnki,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  const ankiList: AnkiCard[] = ankiQuery.data?.cards ?? [];
  const ankiCount = ankiQuery.data?.total ?? 0;
  const ankiCard: AnkiCard | undefined = isAnki && i < ankiCount ? ankiList[i - page * ANKI_PAGE] : undefined;

  const list = cards.filter(c => filter === "todos" ? true : filter === "revisao" ? status.get(c.id) === "review" : c.subject === filter);
  const card = !isAnki ? list[Math.min(i, Math.max(0, list.length - 1))] : undefined;
  const known = cards.filter(c => status.get(c.id) === "known").length;
  const filterOptions = [{ v: "todos", l: "Todos" }, ...SUBJECTS.map(s => ({ v: s.id as string, l: s.name })), { v: "geral", l: "Geral" }, { v: "revisao", l: "Para revisar" }];
  const chipCls = (active: boolean) => `whitespace-nowrap rounded-full px-2.5 py-1 text-[13px] border ${active ? "bg-[var(--accent)] text-[var(--accent-text)] font-bold border-transparent" : "border-[var(--border)] bg-[var(--surface)]"}`;
  function pickFilter(v: string) { setFilter(v); setI(0); setFlipped(false); }
  const shownId = isAnki ? ankiCard?.id : card?.id;
  const shownTotal = isAnki ? ankiCount : list.length;

  return (
    <div>
      <div className="flex items-baseline justify-between">
        <h2 className="font-extrabold text-lg">Flashcards</h2>
        <span className="font-mono-tech text-xs text-[var(--dim)]">{known}/{cards.length}{ankiTotal > 0 ? ` · ${ankiTotal} imp.` : ""}</span>
      </div>
      <div className="mt-3">
        {!impOpen ? (
          <button onClick={() => setImpOpen(true)} className="text-[13px] font-semibold border border-[var(--border)] bg-[var(--surface)] rounded-lg px-3 py-1.5 inline-flex items-center gap-1.5" aria-label="Importar flashcards de arquivo .txt"><Upload size={14} aria-hidden /> Importar .txt</button>
        ) : (
          <div className="flex gap-1.5">
            <input {...FIELDS.importFlashcardsTxt.group} value={impGroup} onChange={e => setImpGroup(e.target.value)} placeholder="Grupo (se o arquivo não tiver baralho)" aria-label="Grupo dos flashcards importados" className="flex-1 min-w-0 bg-[var(--surface)] border border-[var(--border)] rounded-lg px-3 py-1.5 text-sm" />
            <button onClick={() => fileRef.current?.click()} disabled={imp.isPending} className="bg-[var(--accent)] text-[var(--accent-text)] font-bold rounded-lg px-3 py-1.5 text-sm disabled:opacity-40 whitespace-nowrap" aria-label="Escolher arquivo .txt">{imp.isPending ? "Importando…" : "Escolher arquivo"}</button>
          </div>
        )}
        <input ref={fileRef} type="file" accept=".txt,text/plain" className="hidden" onChange={onPickFile} aria-label="Arquivo .txt de flashcards" />
        {impMsg && <p role="status" className="font-mono-tech text-xs bg-[var(--surface2)] rounded-lg px-3 py-2 mt-2">{impMsg}</p>}
        {impErr && <p role="alert" className="text-sm text-[var(--danger)] mt-2">{impErr}</p>}
      </div>
      <div className="flex gap-1.5 mt-3 overflow-x-auto pb-1" role="group" aria-label="Filtrar por matéria">
        {filterOptions.map(({ v, l }) => (
          <button key={v} onClick={() => pickFilter(v)} aria-label={`Filtrar: ${l}`} aria-pressed={filter === v} className={chipCls(filter === v)}>{l}</button>
        ))}
      </div>
      {ankiTotal > 0 && (
        <div className="flex gap-1.5 mt-1.5 flex-wrap" role="group" aria-label="Grupos importados">
          <button onClick={() => pickFilter("anki:all")} aria-label={`Todos importados, ${ankiTotal}`} aria-pressed={filter === "anki:all"} className={chipCls(filter === "anki:all")}>Importados · {ankiTotal}</button>
          {(stats.data?.by_group ?? []).map(g => {
            const v = `anki:g:${g.group}`;
            return <button key={g.group} onClick={() => pickFilter(v)} aria-label={`${g.group}, ${g.count}`} aria-pressed={filter === v} className={chipCls(filter === v)}>{g.group} · {g.count}</button>;
          })}
          <button onClick={() => pickFilter("anki:review")} aria-label="Importados para revisar" aria-pressed={filter === "anki:review"} className={chipCls(filter === "anki:review")}>Revisar · imp.</button>
        </div>
      )}
      {!isAnki && !card && <p className="py-10 text-center text-[var(--dim)] text-sm">Sem cards aqui.</p>}
      {isAnki && ankiQuery.isPending && <p className="py-10 text-center text-[var(--dim)] text-sm">Carregando…</p>}
      {isAnki && !ankiQuery.isPending && ankiCount === 0 && <p className="py-10 text-center text-[var(--dim)] text-sm">Sem cards aqui.</p>}
      {isAnki && ankiCount > 0 && !ankiCard && <p className="py-10 text-center text-[var(--dim)] text-sm">Carregando…</p>}
      {!isAnki && card && <>
        <button onClick={() => setFlipped(!flipped)} aria-label={flipped ? `Resposta: ${card.back}` : `Pergunta: ${card.front}`} className="w-full mt-3 text-left" style={{ perspective: "800px" }}>
          <div className={`flip-inner ${flipped ? "flip-flipped" : ""}`} style={{ minHeight: 200 }}>
            <div className="flip-face bg-[var(--surface)] border border-[var(--border)] rounded-xl p-5 flex flex-col" style={{ minHeight: 200 }}>
              <span className="font-mono-tech text-[10px] uppercase tracking-widest font-semibold" style={{ color: subjColor(card.subject) }}>{card.subject === "geral" ? "Geral" : subjName(card.subject)}</span>
              <span className="font-display font-bold text-lg mt-2.5 leading-snug whitespace-pre-wrap">{card.front}</span>
              <span className="mt-auto pt-3 text-[var(--dim)]"><RotateCcw size={14} aria-hidden /></span>
            </div>
            <div className="flip-face flip-back bg-[var(--accent)] text-[var(--accent-text)] rounded-xl p-5 flex flex-col" style={{ minHeight: 200 }}>
              <span className="font-mono-tech text-[10px] uppercase tracking-widest opacity-70">Resposta</span>
              <span className="text-[16px] mt-2.5 leading-relaxed whitespace-pre-wrap">{card.back}</span>
              <span className="mt-auto pt-3 opacity-70"><RotateCcw size={14} aria-hidden /></span>
            </div>
          </div>
        </button>
      </>}
      {isAnki && ankiCard && <>
        <button onClick={() => setFlipped(!flipped)} aria-label={flipped ? `Resposta: ${ankiCard.back}` : `Pergunta: ${ankiCard.front}`} className="w-full mt-3 text-left" style={{ perspective: "800px" }}>
          <div className={`flip-inner ${flipped ? "flip-flipped" : ""}`} style={{ minHeight: 200 }}>
            <div className="flip-face bg-[var(--surface)] border border-[var(--border)] rounded-xl p-5 flex flex-col" style={{ minHeight: 200 }}>
              <span className="font-mono-tech text-[10px] uppercase tracking-widest font-semibold text-[var(--accent)]">{ankiCard.group}</span>
              {ankiCard.topic && <span className="font-mono-tech text-[11px] text-[var(--dim)] mt-0.5">{ankiCard.topic}</span>}
              <span className="font-display font-bold text-lg mt-2.5 leading-snug whitespace-pre-wrap">{ankiCard.front}</span>
              {ankiCard.image && <CardImage key={`f-${ankiCard.id}`} src={ankiCard.image} alt={`Imagem do card de ${ankiCard.group}`} />}
              <span className="mt-auto pt-3 text-[var(--dim)]"><RotateCcw size={14} aria-hidden /></span>
            </div>
            <div className="flip-face flip-back bg-[var(--accent)] text-[var(--accent-text)] rounded-xl p-5 flex flex-col overflow-y-auto" style={{ minHeight: 200 }}>
              <span className="font-mono-tech text-[10px] uppercase tracking-widest opacity-70">{ankiCard.group}</span>
              {ankiCard.topic && <span className="font-mono-tech text-[11px] opacity-60 mt-0.5">{ankiCard.topic}</span>}
              <span className="text-[16px] mt-2.5 leading-relaxed whitespace-pre-wrap">{ankiCard.back}</span>
              {ankiCard.image_back && <span className="[&_img]:border-white/40"><CardImage key={`b-${ankiCard.id}`} src={ankiCard.image_back} alt={`Imagem da resposta de ${ankiCard.group}`} /></span>}
              <span className="mt-auto pt-3 opacity-70"><RotateCcw size={14} aria-hidden /></span>
            </div>
          </div>
        </button>
      </>}
      {shownId && <>
        <div className="flex gap-2 mt-2.5">
          <button onClick={() => { set.mutate({ cardId: shownId, status: "review" }); setFlipped(false); setI(Math.min(i + 1, Math.max(0, shownTotal - 1))); }} className="flex-1 border border-[var(--gold)] text-[var(--gold)] font-bold rounded-lg py-2 text-sm inline-flex items-center justify-center gap-1.5" aria-label="Revisar depois"><RotateCcw size={14} aria-hidden /> Revisar</button>
          <button onClick={() => { set.mutate({ cardId: shownId, status: "known" }); setFlipped(false); setI(Math.min(i + 1, Math.max(0, shownTotal - 1))); }} className="flex-1 bg-[var(--accent)] text-[var(--accent-text)] font-bold rounded-lg py-2 text-sm inline-flex items-center justify-center gap-1.5" aria-label="Já sei"><Check size={15} aria-hidden /> Já sei</button>
        </div>
        <div className="flex items-center justify-between mt-2.5">
          <button disabled={i === 0} onClick={() => { setI(i - 1); setFlipped(false); }} className="p-2 border border-[var(--border)] rounded-lg disabled:opacity-40" aria-label="Anterior"><ArrowLeft size={16} aria-hidden /></button>
          <span className="font-mono-tech text-xs text-[var(--dim)]">{Math.min(i + 1, shownTotal)}/{shownTotal}{status.get(shownId) ? (status.get(shownId) === "known" ? " · ✓" : " · ↻") : ""}</span>
          <button disabled={i >= shownTotal - 1} onClick={() => { setI(i + 1); setFlipped(false); }} className="p-2 border border-[var(--border)] rounded-lg disabled:opacity-40" aria-label="Próximo"><ArrowRight size={16} aria-hidden /></button>
        </div>
      </>}
    </div>
  );
}

function Trilha({ subject, done, lessons, exam, go, open, setOpen, onExit, onRestoredFallback, restored, bootPending, bootError }: { subject: SubjectId; done: Set<string>; lessons: Lesson[]; exam: ExamState; go: (t: Tab) => void; open: string | null; setOpen: Dispatch<SetStateAction<string | null>>; onExit: () => void; onRestoredFallback: () => void; restored: boolean; bootPending: boolean; bootError: boolean }) {
  const qc = useQueryClient();
  const toggle = useMutation({ mutationFn: async (v: { lessonId: string; completed: boolean }) => await api.toggleLesson(v), onSuccess: () => qc.invalidateQueries({ queryKey: ["bootstrap"] }) });
  const subjectLessons = lessons.filter(l => l.subject === subject);
  const meta = SUBJECTS.find(s => s.id === subject)!;
  void exam;
  // Aula aberta = tela inteira, no topo da página (mesma correção das aulas
  // dos flashcards): como acordeão dentro da lista, ela só aparecia se a
  // rolagem automática levasse a página até ela — no celular, não levava.
  // As aulas de Conhecimentos Específicos vêm do pacote salvo no servidor:
  // enquanto o bootstrap não chega, a aula restaurada "não existe" ainda —
  // isso é espera com saída, não tela morta; se o bootstrap falhar, a
  // restauração cai para a tela inicial.
  const openLesson = open ? subjectLessons.find(l => l.id === open) : undefined;
  const waitingPack = !!open && !openLesson && bootPending;
  const slowWait = useSlow(waitingPack, 7000);
  const tooSlowWait = useSlow(waitingPack, 12000);
  const [userStayed, setUserStayed] = useState(false);
  const exitedRef = useRef(false);
  // Aula restaurada que não aparece (bootstrap falhou ou passou de 12s
  // carregando) cai para a tela inicial sozinho, igual às aulas dos
  // flashcards — abrir o espaço nunca prende o aluno numa aula que não
  // carrega. Tocar em "Tentar de novo" cancela a queda automática.
  useEffect(() => {
    if (!restored || userStayed || exitedRef.current) return;
    if (open && !openLesson && (bootError || tooSlowWait)) { exitedRef.current = true; onRestoredFallback(); }
  }, [restored, userStayed, open, openLesson, bootError, tooSlowWait, onRestoredFallback]);
  if (open && !openLesson) return (
    <div>
      <LessonTopBar backLabel={meta.name} onBack={() => setOpen(null)} onExit={onExit} />
      {waitingPack && !slowWait && <p className="text-sm text-[var(--dim)] py-8 text-center" role="status">Carregando a aula…</p>}
      {waitingPack && slowWait && <LoadProblem message="A aula está demorando para carregar." onRetry={() => { setUserStayed(true); qc.invalidateQueries({ queryKey: ["bootstrap"] }); }} onExit={onExit} />}
      {!bootPending && <p className="text-sm text-[var(--dim)] py-8 text-center" role="status">Esta aula não foi encontrada.</p>}
    </div>
  );
  if (openLesson) {
    const isDone = done.has(openLesson.id);
    return (
      <div>
        <LessonTopBar backLabel={meta.name} onBack={() => setOpen(null)} onExit={onExit} />
        <p className="font-mono-tech text-[10px] uppercase tracking-widest font-semibold" style={{ color: meta.color }}>{meta.name}</p>
        <h2 className="font-extrabold text-lg leading-snug mt-1">{openLesson.title}</h2>
        <p className="font-mono-tech text-[11px] text-[var(--dim)] mt-1">{openLesson.minutes} min · {openLesson.questions.length} questões</p>
        {openLesson.body.length === 0 ? (
          <p className="text-sm text-[var(--dim)] py-8 text-center" role="status">Esta aula ainda não tem conteúdo.</p>
        ) : (
          <LessonContent key={openLesson.id} lessonKey={openLesson.id} subjectLabel={subjName(openLesson.subject)} title={openLesson.title} body={openLesson.body} keyPoints={openLesson.keyPoints} questions={openLesson.questions} baseQuality={openLesson.questionsQuality} isDone={isDone} onToggle={() => toggle.mutate({ lessonId: openLesson.id, completed: !isDone })} />
        )}
      </div>
    );
  }
  return (
    <div>
      <LessonTopBar backLabel="Matérias" onBack={() => go("materias")} onExit={onExit} />
      <h2 className="font-extrabold text-lg mb-3" style={{ color: meta.color }}>{meta.name}</h2>
      {subjectLessons.length === 0 && (
        <div className="bg-[var(--surface)] border border-[var(--border)] rounded-xl p-4 text-center">
          <p className="font-semibold text-sm">Sem lições ainda</p>
          <button onClick={() => go("concurso")} className="mt-2.5 bg-[var(--accent)] text-[var(--accent-text)] font-bold rounded-lg px-4 py-2 text-sm" aria-label="Ir para Concurso">Concurso</button>
        </div>
      )}
      <div className="space-y-2">
        {subjectLessons.map((l: Lesson, n: number) => { const isDone = done.has(l.id); return (
          <button key={l.id} onClick={() => setOpen(l.id)} className={`w-full text-left bg-[var(--surface)] border rounded-xl px-3.5 py-3 flex gap-3 items-center ${isDone ? "border-[var(--accent)]" : "border-[var(--border)]"}`} aria-label={`Abrir: ${l.title}`}>
            <span className={`w-7 h-7 rounded-md flex items-center justify-center font-mono-tech text-xs font-bold shrink-0 ${isDone ? "bg-[var(--accent)] text-[var(--accent-text)]" : "bg-[var(--surface2)]"}`}>{isDone ? <Check size={14} aria-hidden /> : n + 1}</span>
            <span className="flex-1 min-w-0"><span className="font-semibold block leading-snug text-[15px]">{l.title}</span><span className="font-mono-tech text-[11px] text-[var(--dim)]">{l.minutes} min · {l.questions.length} questões</span></span>
            <ChevronRight size={16} className="text-[var(--dim)] shrink-0" aria-hidden />
          </button> ); })}
      </div>
    </div>
  );
}

// Questões sobre frases: cada questão gira em torno de uma frase de
// português e pergunta algo sobre ela (verbo, tipo de oração, sujeito,
// crase...), com os temas em rotação a cada pack. Tocar numa alternativa
// responde na hora: mostra a correta, a explicação da resposta e por que
// cada alternativa errada está errada. Questões, respostas e explicações
// ficam no servidor; o botão de apagar remove da lista só as já resolvidas
// (arquivadas no servidor para a exportação ao repositório). O pack novo
// gera em SEGUNDO PLANO no servidor (generatePhrasePack só inicia o
// trabalho): sair da tela, trocar de aba ou fechar o espaço não interrompe
// nada — ao voltar, o andamento (gerando/pronto/erro) vem em
// listPhraseQuestions e as questões novas já estão somadas à lista.
type PhraseQuestion = Awaited<ReturnType<typeof api.listPhraseQuestions>>["questions"][number];

function Frases() {
  const qc = useQueryClient();
  const list = useQuery({
    queryKey: ["phrase-questions"],
    queryFn: () => api.listPhraseQuestions({}),
    retry: 1,
    networkMode: "always",
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    refetchInterval: (q) => (q.state.data?.generation.status === "running" ? 4000 : false),
  });
  const [filter, setFilter] = useState<"todas" | "pendentes" | "resolvidas">("todas");
  const [expanded, setExpanded] = useState<Set<number>>(new Set());
  // Questões respondidas nesta visita à aba: continuam visíveis mesmo no
  // filtro "Pendentes" (para onde a tela vai sozinha quando um pack novo
  // fica pronto) — responder nunca faz a questão sumir antes de o aluno
  // ler o gabarito e a explicação. Trocar de filtro na mão limpa os pinos.
  const [answeredHere, setAnsweredHere] = useState<Set<number>>(new Set());
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const generation = list.data?.generation;
  const generating = generation?.status === "running";
  const genError = generation?.status === "error"
    ? ((generation.message || "").split(" | ")[0] || "Não consegui gerar o pack agora. Toque em tentar de novo.")
    : "";
  const generate = useMutation({
    mutationFn: async () => await api.generatePhrasePack({}),
    onSuccess: () => {
      setErr("");
      setMsg("");
      qc.invalidateQueries({ queryKey: ["phrase-questions"] });
    },
    onError: (e) => { setMsg(""); setErr(e instanceof Error ? e.message : "Falha ao iniciar a geração do pack. Tente novamente."); },
  });
  const ackGeneration = useMutation({
    mutationFn: async (token: string) => await api.ackPhrasePackGeneration({ token }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["phrase-questions"] }),
  });
  // Pack que ficou pronto com a tela aberta: mostra as pendentes (as novas
  // entram somadas no fim da lista). Se já estava pronto ao voltar, o aviso
  // de pronto aparece sem mexer no filtro escolhido.
  const prevGenStatusRef = useRef("");
  useEffect(() => {
    const status = generation?.status ?? "";
    if (prevGenStatusRef.current === "running" && status === "done") { setFilter("pendentes"); setAnsweredHere(new Set()); }
    if (status) prevGenStatusRef.current = status;
  }, [generation?.status]);
  const answer = useMutation({
    mutationFn: async (v: { id: number; selected: number }) => await api.answerPhraseQuestion(v),
    onSuccess: (_r, v) => {
      setErr("");
      setExpanded(prev => new Set(prev).add(v.id));
      setAnsweredHere(prev => new Set(prev).add(v.id));
      qc.invalidateQueries({ queryKey: ["phrase-questions"] });
    },
    onError: (e) => setErr(e instanceof Error ? e.message : "Falha ao registrar a resposta."),
  });
  const deleteAnswered = useMutation({
    mutationFn: async () => await api.deleteAnsweredPhraseQuestions({}),
    onSuccess: (r) => {
      setConfirmDelete(false);
      setAnsweredHere(new Set());
      setErr("");
      setMsg(r.deleted > 0 ? `${r.deleted} ${r.deleted === 1 ? "questão resolvida apagada" : "questões resolvidas apagadas"}` : "");
      qc.invalidateQueries({ queryKey: ["phrase-questions"] });
    },
    onError: () => setErr("Falha ao apagar. Tente novamente."),
  });
  const data = list.data;
  const questions = data?.questions ?? [];
  const pending = questions.filter(q => q.selected === null).length;
  const shown = questions.filter(q => filter === "todas" ? true : filter === "pendentes" ? (q.selected === null || answeredHere.has(q.id)) : q.selected !== null);
  // Ao (re)abrir a aba, a última questão respondida já vem com a explicação
  // aberta: recarregar no meio da leitura não esconde o gabarito.
  const seededExpandedRef = useRef(false);
  useEffect(() => {
    if (seededExpandedRef.current || !list.data) return;
    seededExpandedRef.current = true;
    const answered = list.data.questions.filter(q => q.selected !== null && q.answered_at);
    const last = answered.reduce<PhraseQuestion | null>((acc, q) => (!acc || (q.answered_at ?? "") > (acc.answered_at ?? "") ? q : acc), null);
    if (last) setExpanded(prev => new Set(prev).add(last.id));
  }, [list.data]);
  const chipCls = (active: boolean) => `whitespace-nowrap rounded-full px-2.5 py-1 text-[13px] border ${active ? "bg-[var(--accent)] text-[var(--accent-text)] font-bold border-transparent" : "border-[var(--border)] bg-[var(--surface)]"}`;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="font-extrabold text-lg">Questões de frases</h2>
        {data && data.total > 0 && (
          <span className="font-mono-tech text-[11px] text-[var(--dim)] whitespace-nowrap">
            {pending} pendentes · {data.answered} resolvidas{data.answered > 0 ? ` · ${data.correct} acertos` : ""}
          </span>
        )}
      </div>
      <p className="text-sm text-[var(--dim)] mt-1">Uma frase por questão, todos os temas de português.</p>
      <button onClick={() => generate.mutate()} disabled={generate.isPending || generating}
        className="w-full mt-3 bg-[var(--accent)] text-[var(--accent-text)] font-bold rounded-xl px-4 py-3 disabled:opacity-50 inline-flex items-center justify-center gap-2"
        aria-label={genError ? "Tentar de novo criar novo pack de questões" : "Criar novo pack de questões"}>
        <Sparkles size={16} aria-hidden /> {generating || generate.isPending ? "Gerando pack em segundo plano…" : genError ? "Tentar de novo" : "Criar novo pack de questões"}
      </button>
      {generating && (
        <p role="status" className="font-mono-tech text-xs bg-[var(--surface2)] rounded-lg px-3 py-2 mt-2">
          Gerando o pack {generation.pack} em segundo plano… pode sair da tela ou fechar o espaço — as questões aparecem aqui quando ficarem prontas.
        </p>
      )}
      {generation?.status === "done" && (
        <div role="status" className="flex items-center gap-2 bg-[var(--surface2)] rounded-lg px-3 py-2 mt-2">
          <p className="font-mono-tech text-xs flex-1">Pack {generation.pack} criado · +{generation.created} questões</p>
          <button onClick={() => ackGeneration.mutate(generation.token)} disabled={ackGeneration.isPending}
            className="font-bold text-xs px-2 py-1 disabled:opacity-50" aria-label="Entendi, fechar aviso de pack pronto">
            Entendi
          </button>
        </div>
      )}
      {genError && <p role="alert" className="text-sm text-[var(--danger)] mt-2">{genError}</p>}
      {data && data.answered > 0 && (
        confirmDelete ? (
          <div className="flex gap-2 mt-2">
            <button onClick={() => deleteAnswered.mutate()} disabled={deleteAnswered.isPending}
              className="flex-1 bg-[var(--danger)] text-white font-bold rounded-xl px-4 py-2.5 text-sm disabled:opacity-50 inline-flex items-center justify-center gap-1.5"
              aria-label={`Confirmar apagar ${data.answered} questões resolvidas`}>
              <Trash2 size={15} aria-hidden /> {deleteAnswered.isPending ? "Apagando…" : `Apagar ${data.answered} resolvidas`}
            </button>
            <button onClick={() => setConfirmDelete(false)} className="border border-[var(--border)] bg-[var(--surface)] font-bold rounded-xl px-4 py-2.5 text-sm" aria-label="Cancelar apagar resolvidas">Cancelar</button>
          </div>
        ) : (
          <button onClick={() => setConfirmDelete(true)}
            className="w-full mt-2 border border-[var(--border)] bg-[var(--surface)] font-bold rounded-xl px-4 py-2.5 text-sm inline-flex items-center justify-center gap-1.5"
            aria-label="Apagar questões já resolvidas">
            <Trash2 size={15} aria-hidden /> Apagar questões resolvidas · {data.answered}
          </button>
        )
      )}
      {msg && <p role="status" className="font-mono-tech text-xs bg-[var(--surface2)] rounded-lg px-3 py-2 mt-2">{msg}</p>}
      {err && <p role="alert" className="text-sm text-[var(--danger)] mt-2">{err}</p>}
      {list.isPending && <p className="text-sm text-[var(--dim)] py-8 text-center">Carregando…</p>}
      {list.error && <p className="text-sm text-[var(--danger)] py-8 text-center">Falha ao carregar as questões.</p>}
      {data && data.total === 0 && !generating && !generate.isPending && (
        <p className="text-sm text-[var(--dim)] py-8 text-center">Nenhuma questão ainda. Crie um pack para começar.</p>
      )}
      {data && data.total > 0 && (
        <div className="flex gap-1.5 mt-4" role="group" aria-label="Filtrar questões">
          {([["todas", `Todas · ${data.total}`], ["pendentes", `Pendentes · ${pending}`], ["resolvidas", `Resolvidas · ${data.answered}`]] as const).map(([v, l]) => (
            <button key={v} onClick={() => { setFilter(v); setAnsweredHere(new Set()); }} aria-label={`Filtrar: ${l}`} aria-pressed={filter === v} className={chipCls(filter === v)}>{l}</button>
          ))}
        </div>
      )}
      <div className="space-y-3 mt-3">
        {shown.map(q => (
          <PhraseQuestionCard key={q.id} q={q}
            expanded={expanded.has(q.id)}
            onToggleExpand={() => setExpanded(prev => { const next = new Set(prev); if (next.has(q.id)) next.delete(q.id); else next.add(q.id); return next; })}
            answering={answer.isPending && answer.variables?.id === q.id}
            onAnswer={(selected) => answer.mutate({ id: q.id, selected })} />
        ))}
        {data && data.total > 0 && shown.length === 0 && (
          <p className="text-sm text-[var(--dim)] py-6 text-center">
            {filter === "pendentes" ? "Nenhuma pendente — crie um novo pack." : "Nenhuma resolvida ainda."}
          </p>
        )}
      </div>
    </div>
  );
}

function PhraseQuestionCard({ q, expanded, onToggleExpand, answering, onAnswer }: {
  q: PhraseQuestion;
  expanded: boolean;
  onToggleExpand: () => void;
  answering: boolean;
  onAnswer: (selected: number) => void;
}) {
  const answered = q.selected !== null;
  const isCorrect = answered && q.selected === q.answer;
  return (
    <article className={`bg-[var(--surface)] border rounded-xl p-4 ${answered ? (isCorrect ? "border-[var(--accent)]" : "border-[var(--danger)]") : "border-[var(--border)]"}`}>
      <div className="flex items-center gap-2">
        <span className="font-mono-tech text-[10px] uppercase tracking-widest text-[var(--accent)] font-semibold">{q.topic}</span>
        <span className="font-mono-tech text-[10px] text-[var(--dim)]">pack {q.pack}</span>
        {answered && (
          <span className={`ml-auto font-mono-tech text-[10px] font-bold uppercase tracking-wider ${isCorrect ? "text-[var(--accent)]" : "text-[var(--danger)]"}`}>
            {isCorrect ? "✓ acerto" : "✗ erro"}
          </span>
        )}
      </div>
      <p className="font-semibold text-[17px] leading-snug mt-2">“{q.phrase}”</p>
      <p className="text-[15px] mt-2">{q.question}</p>
      <div className="space-y-1.5 mt-3">
        {q.options.map((op, oi) => {
          const isSel = q.selected === oi;
          const isAnswer = oi === q.answer;
          return (
            <button key={oi} disabled={answered || answering} onClick={() => onAnswer(oi)}
              aria-label={`Alternativa ${String.fromCharCode(65 + oi)}: ${op.text}`}
              className={`w-full text-left rounded-lg px-3 py-2.5 text-sm border ${answered && isAnswer ? "border-[var(--accent)] bg-[var(--accent-soft)] font-semibold" : answered && isSel ? "border-[var(--danger)] font-semibold" : answered ? "border-[var(--border)] opacity-60" : "border-[var(--border)]"}`}>
              <span className="font-mono-tech font-bold mr-1.5 text-[var(--dim)]">{String.fromCharCode(65 + oi)}</span>
              {op.text}
              {answered && isAnswer ? " ✓" : answered && isSel ? " ✗" : ""}
            </button>
          );
        })}
      </div>
      {answering && <p className="font-mono-tech text-[11px] text-[var(--dim)] mt-2">Registrando…</p>}
      {answered && !expanded && (
        <button onClick={onToggleExpand} className="mt-2.5 text-sm font-bold text-[var(--accent)] inline-flex items-center gap-1" aria-label={`Ver explicação da questão sobre ${q.topic}`} aria-expanded={false}>
          Ver explicação <ChevronDown size={15} aria-hidden />
        </button>
      )}
      {answered && expanded && (
        <div className="mt-3">
          <div className="bg-[var(--surface2)] rounded-lg p-3">
            <p className="font-mono-tech text-[10px] uppercase tracking-widest font-semibold mb-1.5">
              {isCorrect ? "✓ Você acertou" : `✗ Resposta certa: ${String.fromCharCode(65 + q.answer)}`}
            </p>
            <div className="text-sm leading-relaxed"><Markdown text={q.explanation} /></div>
          </div>
          <p className="font-mono-tech text-[10px] uppercase tracking-widest font-semibold mt-3 mb-1.5">Por que as outras estão erradas</p>
          <ul className="space-y-2">
            {q.options.map((op, oi) => oi === q.answer ? null : (
              <li key={oi} className="text-sm leading-relaxed">
                <span className="font-mono-tech font-bold text-[var(--danger)] mr-1">{String.fromCharCode(65 + oi)}</span>
                <span className="font-semibold">{op.text}</span>
                {q.selected === oi && <span className="font-mono-tech text-[10px] text-[var(--danger)] font-bold uppercase tracking-wider"> · sua resposta</span>}
                <span className="block text-[var(--dim)] mt-0.5">{op.why}</span>
              </li>
            ))}
          </ul>
          <button onClick={onToggleExpand} className="mt-2.5 text-sm font-bold text-[var(--accent)] inline-flex items-center gap-1" aria-label={`Ocultar explicação da questão sobre ${q.topic}`} aria-expanded={true}>
            Ocultar explicação <ChevronDown size={15} className="rotate-180" aria-hidden />
          </button>
        </div>
      )}
    </article>
  );
}
