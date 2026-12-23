import { defineAction, z, type ActionsModule, type Ctx } from "@hatch/space-sdk";
import { and, asc, desc, eq, inArray, isNotNull, isNull, sql } from "drizzle-orm";
import * as schema from "./schema";

export const SUBJECT_IDS = [
  "portugues", "matematica", "logica", "informatica",
  "constitucional", "administrativo", "atualidades", "especificos",
] as const;
const subjectEnum = z.enum(SUBJECT_IDS);
type SubjectId = (typeof SUBJECT_IDS)[number];

const SUBJECT_NAMES: Record<SubjectId, string> = {
  portugues: "Português",
  matematica: "Matemática",
  logica: "Raciocínio Lógico",
  informatica: "Informática",
  constitucional: "Direito Constitucional",
  administrativo: "Direito Administrativo",
  atualidades: "Atualidades",
  especificos: "Conhecimentos Específicos",
};

function tutorSystem(examName: string | null): string {
  const focus = examName
    ? `O aluno está se preparando para o concurso: ${examName}. Direcione exemplos, prioridades e questões para esse concurso e para as matérias que caem nele.`
    : `O aluno está se preparando para concursos públicos brasileiros e ainda não escolheu um concurso específico dentro do espaço — ajude de forma geral e, quando fizer sentido, sugira que ele escolha o concurso na aba Concurso para personalizar o conteúdo.`;
  return `Você é o tutor pessoal do Marcos para concursos públicos brasileiros. ${focus} Responda em português brasileiro, de forma didática, direta e encorajadora. Domine as matérias clássicas de concurso: Língua Portuguesa (interpretação, gramática, concordância, ortografia, pontuação, coesão), Matemática (operações, frações, porcentagem, regra de três, medidas, médias, gráficos), Raciocínio Lógico (proposições, conectivos, tabelas-verdade, sequências, conjuntos, probabilidade básica), Informática (sistemas operacionais, pacote Office/LibreOffice, internet, segurança da informação, computação em nuvem), Direito Constitucional (CF/88: princípios fundamentais, direitos e garantias fundamentais, organização do Estado e da Administração, organização dos Poderes), Direito Administrativo (princípios, poderes administrativos, atos administrativos, Lei 8.112/90 quando aplicável, licitações — Lei 14.133/2021, improbidade — Lei 8.429/92), Atualidades e os Conhecimentos Específicos do cargo. Nunca invente datas de edital, salários, número de vagas ou resultados que não foram confirmados oficialmente: se não souber, diga que ainda não há informação oficial. Use exemplos práticos e questões de prova quando ajudar. Formate suas respostas em Markdown simples: **negrito** para termos-chave e respostas, *itálico* para observações, títulos curtos com ## quando a resposta tiver seções, e listas com "- " ao enumerar pontos — sem exagerar na formatação.`;
}

const generatedQuestion = z.object({
  q: z.string().min(10).max(700),
  options: z.array(z.string().min(1).max(320)).length(4),
  answer: z.number().int().min(0).max(3),
  explain: z.string().min(10).max(700),
  topic: z.string().min(2).max(80),
  subject: subjectEnum,
});

const packLesson = z.object({
  title: z.string().min(5).max(140),
  minutes: z.number().int().min(5).max(40),
  // Blocos curtos como nas aulas dos flashcards (ver fcLessonGen): a tela
  // formata subtítulos, negrito e listas; parágrafos longos viram texto
  // "embolado" e ficam fora do formato.
  body: z.array(z.string().min(3).max(900)).min(4).max(9),
  keyPoints: z.array(z.string().min(3).max(240)).min(2).max(5),
  questions: z.array(generatedQuestion.omit({ subject: true })).length(3),
  // 1 = questões já regeneradas no padrão difícil (distratores plausíveis);
  // ausente/0 = ainda aguardando a melhoria em segundo plano.
  questionsQuality: z.number().int().min(0).max(1).optional(),
});
const examPack = z.object({
  overview: z.string().min(50).max(3000),
  specificTopics: z.array(z.string().min(3).max(120)).min(3).max(10),
  subjects: z.array(subjectEnum).min(3).max(8),
  lessons: z.array(packLesson).length(3),
  flashcards: z.array(z.object({ front: z.string().min(5).max(300), back: z.string().min(5).max(600) })).length(8),
});
type ExamPack = z.infer<typeof examPack>;

const IBGE_PACK: ExamPack = {
  overview: "Para o cargo de Recenseador do IBGE no 12º Censo Agropecuário, Florestal e Aquícola (coleta em 2027, referência 2026), a prova cobra Português, Matemática e Conhecimentos Específicos da apostila oficial \"Conhecimentos Básicos para o Censo Agro\" (IBGE/ENCE/CTA) — que já está inteira neste espaço: as lições e os flashcards de Conhecimentos Específicos seguem a apostila ponto a ponto. Priorize dominar o conceito de estabelecimento agropecuário, a estrutura censitária (a quem você se reporta), os instrumentos de trabalho, o endereço no padrão CNEFE e as situações especiais, que são o coração da prova. Datas de edital e de prova ainda não foram publicadas oficialmente.",
  specificTopics: [
    "O IBGE e o Censo Agropecuário (missão, pesquisa censitária, histórico)",
    "Estrutura organizacional censitária (CNQ, CEQ, postos, ACR, ACS, Recenseador)",
    "Instrumentos de trabalho e setor censitário (mapa, descritivo, MME, DMC, lista prévia)",
    "Navegação em campo: legenda, escala, descritivo do setor em 5 partes",
    "Divisão político-administrativa, geocódigo e tipos de setores",
    "Povos e Comunidades Tradicionais (PCTs), autodeclaração e AIOs",
    "Endereço no padrão CNEFE e sigilo estatístico",
    "Estabelecimento agropecuário: conceito e unidades recenseáveis",
    "Produtores sem área e situações especiais (sede, áreas não contínuas, partilha)",
  ],
  subjects: ["portugues", "matematica", "especificos"],
  lessons: [],
  flashcards: [],
};

async function getSelection(ctx: Ctx) {
  const db = ctx.db<typeof schema>();
  const rows = await db.select().from(schema.examSelection);
  return rows.find(r => r.id === 1) ?? null;
}

async function flashcardGroupCounts(ctx: Ctx): Promise<{ total: number; byGroup: { group: string; count: number }[] }> {
  const db = ctx.db<typeof schema>();
  const rows = await db.select({ group: schema.ankiFlashcards.groupName, n: sql<number>`count(*)` })
    .from(schema.ankiFlashcards)
    .groupBy(schema.ankiFlashcards.groupName);
  const byGroup = rows
    .map(r => ({ group: r.group, count: Number(r.n) }))
    .sort((a, b) => b.count - a.count || a.group.localeCompare(b.group, "pt-BR"));
  return { total: byGroup.reduce((s, g) => s + g.count, 0), byGroup };
}

// ---------- Aulas geradas a partir dos flashcards importados ----------
// Uma aula por tópico (grupo + topic dos cartões Anki). A ordem de geração é
// determinística: grupos pelo total de cartões (maior primeiro — começa por
// ENEM · Biologia) e, dentro do grupo, tópicos pelo número inicial do nome
// ("01 -", "02 -", ...) e depois alfabeticamente. O id da aula deriva de
// grupo+tópico e há índice único (grupo, tópico): regerar nunca duplica.
const lessonQuestion = generatedQuestion.omit({ subject: true });
// O modelo escreve só o texto da aula (corpo e pontos-chave). As questões são
// montadas deterministicamente a partir dos cartões (buildFcQuestions), para
// o gabarito ser sempre exatamente o verso de um cartão do tópico.
// O corpo é uma lista de BLOCOS CURTOS (subtítulo "## ", parágrafo de até 3
// frases ou lista "- "): parágrafos longos com muitos fatos encadeados foram
// a causa das aulas "emboladas" — o teto de 900 caracteres por bloco e o
// mínimo de 4 blocos forçam a estrutura que a tela formata com Markdown.
const fcLessonGen = z.object({
  minutes: z.number().int().min(5).max(30),
  body: z.array(z.string().min(3).max(900)).min(4).max(9),
  keyPoints: z.array(z.string().min(3).max(240)).min(3).max(5),
});

const fcLessonReformat = z.object({
  body: z.array(z.string().min(3).max(900)).min(4).max(9),
  keyPoints: z.array(z.string().min(3).max(240)).min(3).max(5),
});

// Uma aula está no formato ANTIGO ("embolado") quando nenhum bloco tem
// marcação: as aulas no formato novo sempre têm **negrito** (o prompt de
// geração exige e o corpo reserva monta listas "- **...**"), subtítulo
// "## " ou lista. A quebra de parágrafos só na exibição NÃO bastou — o
// aluno continuou vendo as aulas antigas praticamente iguais — por isso a
// correção é nos dados salvos (reformatFlashcardLessons), preservando o
// conteúdo de cada aula.
function isLegacyLessonBody(body: string[]): boolean {
  if (!body.length) return false;
  return !body.some(b => b.includes("**") || /^\s*#{1,3}\s/m.test(b) || /^\s*[-•]\s/m.test(b));
}

// Reestrutura o corpo de uma aula antiga nos blocos curtos do formato novo,
// preservando TODOS os fatos do texto original (nada de conteúdo novo nem
// removido): o modelo só reorganiza — quebra parágrafos longos e fatos
// encadeados por "; " em blocos curtos, subtítulos, negrito e listas.
// Devolve null se a reestruturação falhar ou perder conteúdo demais, e a
// aula fica intacta para uma próxima tentativa.
async function reformatLessonBody(ctx: Ctx, title: string, body: string[], keyPoints: string[]): Promise<{ body: string[]; keyPoints: string[] }> {
  const original = body.join("\n\n");
  if (original.length < 200) throw new Error("Texto curto demais para reformatar.");
  const system = "Você é um professor experiente de cursos preparatórios (ENEM, vestibulares e concursos) e editor de material didático. Você reestrutura textos de aula em blocos curtos e formatados, preservando integralmente o conteúdo original. Responda em português brasileiro.";
  // Duas tentativas: se a primeira falhar (bloco acima do teto do schema,
  // validação ou rede de segurança), a segunda reforça os limites. A causa
  // da última falha é propagada para a resposta da ação (last_error).
  let lastError = "falha desconhecida";
  for (const strict of [false, true]) {
    try {
      const gen = await ctx.inference.complete(
        `Reestruture o texto da aula "${title}" abaixo no formato de blocos curtos, SEM mudar o conteúdo: preserve todos os fatos, definições e exemplos do texto original, na mesma ordem geral, sem acrescentar informação nova e sem resumir a ponto de perder fatos.\n\nTexto original:\n${original}\n\nFormato de saída:\n- body: de 5 a 9 BLOCOS CURTOS e separados: parágrafo de abertura curto (2 a 3 frases); subtítulos no formato "## Nome do subtema" separando os assuntos; cada parágrafo com no máximo 3 frases (até 350 caracteres); enumerações e sequências de fatos curtos viram blocos de lista, um item por linha começando com "- "; fatos hoje encadeados por "; " dentro de uma frase viram frases ou itens separados. Marque os termos e fatos mais importantes com **negrito**.${strict ? "\n- ATENÇÃO AOS LIMITES: nenhum bloco pode passar de 700 caracteres (se um assunto não couber, quebre em mais blocos) e cada ponto-chave tem no máximo 200 caracteres." : ""}\n- keyPoints: 3 a 5 pontos-chave curtos com os fatos centrais da aula.`,
        { system, schema: fcLessonReformat, timeout_secs: 120 }
      );
      const joined = gen.body.join("\n");
      // Rede de segurança: a versão nova precisa ter estrutura de verdade e
      // manter o conteúdo (nem metade perdida, nem texto inflado).
      if (isLegacyLessonBody(gen.body)) { lastError = "O resultado veio sem estrutura (sem negrito, subtítulo ou lista)."; continue; }
      if (joined.length < original.length * 0.5 || joined.length > original.length * 1.9) { lastError = `Tamanho fora da faixa: ${joined.length} caracteres contra ${original.length} do original.`; continue; }
      return { body: gen.body, keyPoints: gen.keyPoints.length >= 3 ? gen.keyPoints : keyPoints };
    } catch (e) {
      lastError = (e instanceof Error ? `${e.name}: ${e.message}` : String(e)).slice(0, 300);
    }
  }
  throw new Error(lastError);
}

// ---------- Mapa mental das aulas ----------
// Cada aula (das trilhas, do pacote do concurso e das geradas dos flashcards)
// ganha um mapa mental no padrão clássico: um centro e ramos coloridos com os
// tópicos da aula e seus pontos. O mapa é gerado UMA vez a partir do corpo da
// aula e fica salvo em lesson_mindmaps (chave = id da aula + hash do
// conteúdo): abrir a aula de novo nunca regera, e se o conteúdo mudar o mapa
// é refeito. As cores são atribuídas pela tela, por índice do ramo.
const mindMapSchema = z.object({
  center: z.string().min(2).max(80),
  branches: z.array(z.object({
    title: z.string().min(2).max(60),
    points: z.array(z.string().min(2).max(90)).min(1).max(5),
  })).min(2).max(7),
});
type MindMap = z.infer<typeof mindMapSchema>;

function mindMapContentHash(title: string, body: string[], keyPoints: string[]): string {
  return fnv36(`${title}\n${body.join("\n")}\n${keyPoints.join("\n")}`);
}

// Mapa reserva, derivado só da estrutura da própria aula (subtítulos viram
// ramos, itens de lista e primeiras frases viram pontos, pontos-chave fecham
// o mapa): a aula nunca fica sem mapa se a geração por modelo falhar.
function fallbackMindMap(title: string, body: string[], keyPoints: string[]): MindMap {
  const clean = (s: string) => s.replace(/\*\*/g, "").replace(/[`*_]/g, "").trim();
  const branches: { title: string; points: string[] }[] = [];
  let current: { title: string; points: string[] } | null = null;
  const pushPoint = (raw: string) => {
    const t = clean(raw).replace(/^[-•]\s*/, "").trim();
    if (t.length < 2) return;
    if (!current) { current = { title: "Conteúdo", points: [] }; branches.push(current); }
    if (current.points.length < 5 && !current.points.includes(t.slice(0, 90))) current.points.push(t.slice(0, 90));
  };
  for (const block of body) {
    for (const rawLine of block.split("\n")) {
      const line = rawLine.trim();
      if (!line) continue;
      const h = /^#{1,3}\s+(.*)$/.exec(line);
      if (h) { current = { title: clean(h[1]!).slice(0, 60) || "Conteúdo", points: [] }; branches.push(current); continue; }
      if (/^[-•]\s/.test(line)) { pushPoint(line); continue; }
      const firstSentence = clean(line).split(/(?<=[.!?])\s+/)[0] ?? clean(line);
      pushPoint(firstSentence);
    }
  }
  const usable = branches.filter(b => b.points.length > 0).slice(0, 6);
  const kp = keyPoints.map(k => clean(k).slice(0, 90)).filter(k => k.length >= 2).slice(0, 5);
  if (kp.length) usable.push({ title: "Pontos-chave", points: kp });
  if (usable.length < 2) usable.push({ title: "Revisão", points: [title.slice(0, 90)] });
  return { center: title.slice(0, 80), branches: usable.slice(0, 7) };
}

async function buildMindMap(ctx: Ctx, title: string, body: string[], keyPoints: string[]): Promise<MindMap> {
  try {
    const gen = await ctx.inference.complete(
      `Monte o mapa mental da aula "${title}" a partir do conteúdo dela, no padrão dos mapas mentais didáticos: um tema central e ramos que cobrem TODOS os tópicos ensinados na aula, cada ramo com os pontos essenciais daquele tópico.\n\nConteúdo da aula:\n${body.join("\n\n")}\n\nPontos-chave da aula: ${keyPoints.join("; ")}\n\nRegras:\n- center: o tema central, curto (2 a 6 palavras, pode resumir o título).\n- branches: de 4 a 7 ramos, um para cada tópico/subtema da aula, na ordem em que aparecem; título do ramo curto (1 a 4 palavras).\n- points: de 2 a 5 pontos por ramo, cada um uma frase curta e memorizável (no máximo ~10 palavras) com o fato essencial — sem repetir o título do ramo e sem inventar conteúdo fora da aula.`,
      { system: "Você é um professor experiente de cursos preparatórios (ENEM, vestibulares e concursos) e especialista em mapas mentais didáticos. Você resume aulas em mapas mentais fiéis ao conteúdo recebido, sem inventar fatos. Responda em português brasileiro.", schema: mindMapSchema, timeout_secs: 60 }
    );
    return gen;
  } catch {
    return fallbackMindMap(title, body, keyPoints);
  }
}

interface FcCard { front: string; back: string }

// Monta até 3 questões de múltipla escolha a partir dos cartões válidos do
// tópico: enunciado = frente do cartão, correta = verso, distratores =
// versos de outros cartões (do tópico; se faltar, do mesmo grupo). A ordem
// das alternativas é embaralhada com semente estável (id da aula).
function buildFcQuestions(valid: FcCard[], groupPool: FcCard[], seedBase: string, topic: string): z.infer<typeof lessonQuestion>[] {
  const clean = (s: string) => s.trim().replace(/\s+/g, " ");
  const usableBack = (b: string) => { const t = clean(b); return t.length >= 2 && t.length <= 280; };
  const badBack = (b: string) => /^(verdadeiro|falso)\b/i.test(clean(b));
  const seedOk = (c: FcCard, strict: boolean) => {
    const f = clean(c.front);
    if (/^v ou f\b/i.test(f)) return false;
    if (!usableBack(c.back) || badBack(c.back)) return false;
    return strict ? f.length >= 15 && clean(c.back).length <= 160 : f.length >= 8;
  };
  const seeds: FcCard[] = [];
  const seenFronts = new Set<string>();
  for (const strict of [true, false]) {
    for (const c of valid) {
      if (seeds.length >= 3) break;
      const key = clean(c.front).toLowerCase();
      if (seenFronts.has(key) || !seedOk(c, strict)) continue;
      seenFronts.add(key);
      seeds.push(c);
    }
    if (seeds.length >= 3) break;
  }
  if (!seeds.length && valid.length) seeds.push(valid[0]!);
  const hash = (s: string) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return h >>> 0; };
  const questions: z.infer<typeof lessonQuestion>[] = [];
  seeds.forEach((seed, si) => {
    const correct = clean(seed.back).slice(0, 300);
    // Distratores: versos de outros cartões, preferindo os de tamanho mais
    // parecido com o da resposta certa (alternativas visualmente homogêneas).
    const seenOpts = new Set([correct.toLowerCase()]);
    const candidates: string[] = [];
    for (const c of [...valid, ...groupPool]) {
      if (!usableBack(c.back) || badBack(c.back)) continue;
      const b = clean(c.back).slice(0, 300);
      if (seenOpts.has(b.toLowerCase())) continue;
      seenOpts.add(b.toLowerCase());
      candidates.push(b);
    }
    candidates.sort((a, b) => Math.abs(Math.log(a.length / correct.length)) - Math.abs(Math.log(b.length / correct.length)));
    const distractPool = sampleEvenly(candidates.slice(0, 9), 3);
    if (distractPool.length < 3) return;
    const options = [correct, ...distractPool];
    let s = hash(`${seedBase}|${si}`);
    for (let i = options.length - 1; i > 0; i--) { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; const j = s % (i + 1); const tmp = options[i]!; options[i] = options[j]!; options[j] = tmp; }
    let q = clean(seed.front);
    if (q.length < 10) q = `${topic} — ${q}`;
    questions.push({
      q: q.slice(0, 700),
      options,
      answer: options.indexOf(correct),
      explain: `Resposta do cartão: ${correct}`.slice(0, 700),
      topic: topic.slice(0, 80),
    });
  });
  return questions;
}

// ---------- Questões difíceis das aulas (distratores plausíveis) ----------
// As questões antigas das aulas dos flashcards eram montadas com versos de
// OUTROS cartões como alternativas erradas: só a correta fazia sentido e a
// questão se resolvia por eliminação, sem dominar o conteúdo. Agora as
// questões de cada aula são escritas pelo modelo a partir do conteúdo dela,
// em nível difícil de prova: as três alternativas erradas são plausíveis e
// relacionadas ao tema — conceitos vizinhos confundíveis, afirmações
// parcialmente verdadeiras, relações invertidas, exceções trocadas, erros
// típicos de quem estudou pela metade — e só quem domina a aula acerta.
// buildFcQuestions continua existindo só como reserva quando a geração por
// modelo falha (a aula nasce mesmo assim, com questions_quality=0, e a
// melhoria em segundo plano troca as questões depois).
type LessonQuestion = z.infer<typeof lessonQuestion>;

function lessonContentHash(title: string, body: string[]): string {
  return fnv36(`${title}\n${body.join("\n")}`);
}

const normQ = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");

async function generateHardLessonQuestions(ctx: Ctx, input: {
  title: string;
  contextText: string;
  count: number;
  avoid: string[];
  topicLabel: string;
}): Promise<LessonQuestion[]> {
  const avoidText = input.avoid.length
    ? `\n\nQuestões que o aluno JÁ tem nesta aula — as novas precisam ser INÉDITAS: nada de repetir estas nem fazer variação trivial (trocar uma palavra ou um número não vale); cobre outros ângulos, combinações e aplicações do conteúdo:\n${input.avoid.slice(0, 30).map((q, i) => `${i + 1}. ${q.slice(0, 300)}`).join("\n")}`
    : "";
  const system = "Você é um elaborador de questões de bancas de concurso e vestibular (FGV, Cebraspe, FCC, Vunesp, ENEM) com décadas de experiência. Suas questões são difíceis porque os distratores são excelentes: cada alternativa errada é o erro que um aluno que estudou pela metade cometeria. Você nunca usa alternativa absurda, cômica ou fora do assunto. Responda em português brasileiro, com rigor absoluto: confira cada fato contra o material da aula duas vezes antes de marcar a alternativa correta.";
  let lastError = "falha desconhecida";
  for (const strict of [false, true]) {
    try {
      const out = await ctx.inference.complete(
        `Crie exatamente ${input.count} questões de múltipla escolha DIFÍCEIS, em padrão de prova de concurso, sobre a aula "${input.title}". A ÚNICA fonte é o conteúdo da aula abaixo: a resposta correta de cada questão precisa ser fiel a ele, sem trazer fato de fora.\n\nConteúdo da aula:\n${input.contextText.slice(0, 14000)}\n\nComo as questões devem ser:\n- Exigem DOMINAR o conteúdo, não reconhecer a única alternativa que faz sentido: prefira enunciados de aplicação e análise (situação-problema curta, comparação entre dois conceitos da aula, consequência de uma regra, exceção, relação de causa e efeito, combinação de dois fatos da aula). Evite pergunta de definição decorada cuja resposta salta aos olhos.\n- Cada questão tem 4 alternativas (options) e UMA única correta (answer = índice de 0 a 3). Varie a posição da correta entre as questões.\n- AS ALTERNATIVAS ERRADAS SÃO O PONTO CENTRAL: cada uma precisa ser PLAUSÍVEL e do mesmo assunto da pergunta — conceito vizinho confundível com o certo, afirmação parcialmente verdadeira com um detalhe trocado (condição, exceção, ordem, agente, número, prazo, direção da relação), inversão de uma relação da aula, ou o erro clássico de quem confundiu dois tópicos parecidos. Quem não domina a aula deve hesitar entre pelo menos duas alternativas. É PROIBIDO: alternativa absurda, cômica, genérica ("nenhuma das anteriores", "todas estão corretas"), fora do tema, gramaticalmente quebrada ou que se elimine sem conhecer o conteúdo.\n- Todas as alternativas com o mesmo estilo, tamanho parecido e encaixe gramatical no enunciado — nada de a correta ser a única longa, detalhada ou bem escrita.\n- Cada alternativa errada precisa estar DEFINITIVAMENTE errada pelo conteúdo da aula (sem segunda leitura defensável); se uma questão admitir duas respostas, reescreva a questão.\n- explain: 2 a 3 frases dizendo por que a correta está certa E por que a alternativa errada mais tentadora está errada (o erro conceitual de quem a escolhe).\n- topic: tópico curto da aula ao qual a questão pertence (ex.: "${input.topicLabel.slice(0, 60)}").${strict ? "\n- ATENÇÃO: a tentativa anterior saiu fora do formato. Confira: exatamente o número de questões pedido, 4 alternativas diferentes por questão, nenhuma questão repetida ou igual às que o aluno já tem, e cada alternativa dentro dos limites de tamanho." : ""}${avoidText}`,
        { system, schema: z.object({ questions: z.array(lessonQuestion).length(input.count) }), timeout_secs: 180 }
      );
      const seen = new Set(input.avoid.map(normQ));
      const questions: LessonQuestion[] = [];
      for (const q of out.questions) {
        const key = normQ(q.q);
        if (seen.has(key)) throw new Error("questão repetida");
        seen.add(key);
        if (new Set(q.options.map(normQ)).size !== q.options.length) throw new Error("alternativa repetida");
        // Embaralha as alternativas no servidor: a posição da correta nunca
        // segue um padrão do modelo.
        const order = q.options.map((text, i) => ({ text: text.trim(), correct: i === q.answer }));
        for (let i = order.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          const tmp = order[i]!; order[i] = order[j]!; order[j] = tmp;
        }
        questions.push({
          q: q.q.trim(),
          options: order.map(o => o.text),
          answer: order.findIndex(o => o.correct),
          explain: q.explain.trim(),
          topic: q.topic.trim() || input.topicLabel.slice(0, 80),
        });
      }
      return questions;
    } catch (e) {
      lastError = (e instanceof Error ? `${e.name}: ${e.message}` : String(e)).slice(0, 300);
      if (lastError.includes("deadline is too close")) break;
    }
  }
  throw new Error(lastError);
}

// Contexto de uma aula dos flashcards para gerar questões: corpo, pontos-chave
// e uma amostra dos cartões do tópico (a fonte original da aula).
function fcLessonContextText(title: string, body: string[], keyPoints: string[], cards: FcCard[]): string {
  const sample = sampleEvenly(cards.filter(c => c.front.trim() && c.back.trim()), 30);
  const cardsText = sample.length
    ? `\n\nFatos do tópico (pergunta → resposta), que são a fonte da aula:\n${sample.map((c, i) => `${i + 1}. ${c.front.trim().slice(0, 400)} → ${c.back.trim().slice(0, 400)}`).join("\n")}`
    : "";
  return `Aula: ${title}\n\n${body.join("\n\n")}\n\nPontos-chave: ${keyPoints.join("; ")}${cardsText}`;
}

function parseLessonQuestions(json: string): LessonQuestion[] {
  try {
    const v = JSON.parse(json) as unknown;
    if (!Array.isArray(v)) return [];
    return z.array(lessonQuestion).catch([]).parse(v);
  } catch { return []; }
}

// ---------- Trabalhos de questões em segundo plano (por aula) ----------
// O botão "Criar novas questões" (kind=extra) e a melhoria das questões
// atuais (kind=improve) registram o trabalho em lesson_question_jobs com todo
// o contexto da aula e disparam uma tarefa do agente que chama
// generateLessonQuestionsStep. A geração continua mesmo se o aluno sair da
// aula, trocar de aba ou fechar o espaço; ao voltar, a tela lê o status e as
// questões prontas de lessonQuestionsState.
const lessonJobContext = z.object({
  title: z.string().min(1).max(200),
  body: z.array(z.string().max(8000)).min(1).max(40),
  keyPoints: z.array(z.string().max(600)).max(12),
  existing: z.array(lessonQuestion).max(60),
  contentHash: z.string().max(40),
});
type LessonJobContext = z.infer<typeof lessonJobContext>;

const lessonJobStatusOut = z.object({
  status: z.enum(["idle", "running", "done", "error"]),
  message: z.string(),
});
const lessonQuestionsStateOut = z.object({
  base_questions: z.array(lessonQuestion).nullable(),
  extra_questions: z.array(lessonQuestion),
  extra_job: lessonJobStatusOut,
  improve_job: lessonJobStatusOut,
  // Respostas já dadas nesta aula (chave da questão -> alternativa marcada /
  // já conferida), salvas no servidor para recarregar a página ou sair e
  // voltar nunca apagar o que o aluno já respondeu.
  answers: z.record(z.string(), z.number()),
  revealed: z.record(z.string(), z.boolean()),
});
type LessonQuestionsStateOut = z.infer<typeof lessonQuestionsStateOut>;

async function getLessonQuestionStateRow(ctx: Ctx, lessonKey: string) {
  const db = ctx.db<typeof schema>();
  const rows = await db.select().from(schema.lessonQuestionState).where(eq(schema.lessonQuestionState.lessonKey, lessonKey));
  return rows[0] ?? null;
}

async function saveLessonQuestionState(ctx: Ctx, lessonKey: string, patch: {
  contentHash?: string;
  baseQuestionsJson?: string;
  extraQuestionsJson?: string;
}): Promise<void> {
  const db = ctx.db<typeof schema>();
  const cur = await getLessonQuestionStateRow(ctx, lessonKey);
  const next = {
    contentHash: patch.contentHash ?? cur?.contentHash ?? "",
    baseQuestionsJson: patch.baseQuestionsJson ?? cur?.baseQuestionsJson ?? "",
    extraQuestionsJson: patch.extraQuestionsJson ?? cur?.extraQuestionsJson ?? "[]",
    updatedAt: new Date(),
  };
  if (cur) await db.update(schema.lessonQuestionState).set(next).where(eq(schema.lessonQuestionState.lessonKey, lessonKey));
  else await db.insert(schema.lessonQuestionState).values({ lessonKey, ...next });
}

async function getLessonQuestionJob(ctx: Ctx, lessonKey: string, kind: "extra" | "improve") {
  const db = ctx.db<typeof schema>();
  const rows = await db.select().from(schema.lessonQuestionJobs)
    .where(and(eq(schema.lessonQuestionJobs.lessonKey, lessonKey), eq(schema.lessonQuestionJobs.kind, kind)));
  return rows[0] ?? null;
}

async function saveLessonQuestionJob(ctx: Ctx, lessonKey: string, kind: "extra" | "improve", patch: {
  status?: "idle" | "running" | "done" | "error";
  token?: string;
  taskId?: string;
  message?: string;
  contextJson?: string;
  startedAt?: Date;
}): Promise<void> {
  const db = ctx.db<typeof schema>();
  const cur = await getLessonQuestionJob(ctx, lessonKey, kind);
  const next = {
    status: patch.status ?? cur?.status ?? ("idle" as const),
    token: patch.token ?? cur?.token ?? "",
    taskId: patch.taskId ?? cur?.taskId ?? "",
    message: patch.message ?? cur?.message ?? "",
    contextJson: patch.contextJson ?? cur?.contextJson ?? "",
    startedAt: patch.startedAt ?? cur?.startedAt ?? new Date(),
    updatedAt: new Date(),
  };
  if (cur) {
    await db.update(schema.lessonQuestionJobs).set(next)
      .where(and(eq(schema.lessonQuestionJobs.lessonKey, lessonKey), eq(schema.lessonQuestionJobs.kind, kind)));
  } else {
    await db.insert(schema.lessonQuestionJobs).values({ lessonKey, kind, ...next });
  }
}

// Status de um trabalho para a tela; trabalho "running" cuja tarefa já
// terminou sem concluir vira erro visível com caminho para tentar de novo —
// nunca um "gerando…" eterno.
async function lessonJobStatus(ctx: Ctx, lessonKey: string, kind: "extra" | "improve"): Promise<z.infer<typeof lessonJobStatusOut>> {
  const job = await getLessonQuestionJob(ctx, lessonKey, kind);
  if (!job) return { status: "idle", message: "" };
  if (job.status === "running" && job.taskId && Date.now() - job.startedAt.getTime() > 3 * 60 * 1000) {
    try {
      const st = await ctx.agent.status(job.taskId);
      if (st.status === "failed" || st.status === "completed" || st.status === "not_found") {
        const message = "A geração em segundo plano parou antes de terminar. Toque para tentar de novo.";
        await saveLessonQuestionJob(ctx, lessonKey, kind, { status: "error", message });
        return { status: "error", message };
      }
    } catch { /* checagem oportunista: o trabalho pode seguir rodando */ }
  }
  return { status: job.status, message: job.message };
}

function parseAnswerRecord(json: string): Record<string, number> {
  try {
    const o = JSON.parse(json) as unknown;
    if (!o || typeof o !== "object" || Array.isArray(o)) return {};
    const out: Record<string, number> = {};
    Object.entries(o as Record<string, unknown>).forEach(([k, v]) => {
      if (typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= 7) out[k] = v;
    });
    return out;
  } catch { return {}; }
}
function parseRevealedRecord(json: string): Record<string, boolean> {
  try {
    const o = JSON.parse(json) as unknown;
    if (!o || typeof o !== "object" || Array.isArray(o)) return {};
    const out: Record<string, boolean> = {};
    Object.entries(o as Record<string, unknown>).forEach(([k, v]) => { if (v === true) out[k] = true; });
    return out;
  } catch { return {}; }
}

async function lessonQuestionsState(ctx: Ctx, lessonKey: string, contentHash: string): Promise<LessonQuestionsStateOut> {
  const db = ctx.db<typeof schema>();
  const [row, answerRows] = await Promise.all([
    getLessonQuestionStateRow(ctx, lessonKey),
    db.select().from(schema.lessonAnswerState).where(eq(schema.lessonAnswerState.lessonKey, lessonKey)),
  ]);
  // Estado de outro conteúdo da aula (ex.: pacote regenerado) não vale para
  // a aula atual: volta vazio e a melhoria/geração recomeça para este conteúdo.
  // As respostas, não: as chaves incluem o texto da questão, então elas só
  // reaparecem nas questões idênticas — trocar o conteúdo nunca apaga nem
  // transfere resposta para questão diferente.
  const valid = row && (!contentHash || row.contentHash === contentHash);
  const base = valid && row.baseQuestionsJson ? parseLessonQuestions(row.baseQuestionsJson) : [];
  const answerRow = answerRows[0];
  return {
    base_questions: base.length ? base : null,
    extra_questions: valid ? parseLessonQuestions(row.extraQuestionsJson) : [],
    extra_job: await lessonJobStatus(ctx, lessonKey, "extra"),
    improve_job: await lessonJobStatus(ctx, lessonKey, "improve"),
    answers: answerRow ? parseAnswerRecord(answerRow.answersJson) : {},
    revealed: answerRow ? parseRevealedRecord(answerRow.revealedJson) : {},
  };
}

// Corpo reserva, montado só com os cartões, para a aula nascer mesmo se a
// geração por modelo falhar: mesmos blocos curtos do formato normal — abertura
// curta, listas de fatos (um por linha, frente em negrito) e fechamento —
// em vez de parágrafos únicos com os fatos encadeados por "; ".
function fallbackFcBody(valid: FcCard[], topic: string): { body: string[]; keyPoints: string[] } {
  const clean = (s: string) => s.trim().replace(/\s+/g, " ");
  const facts = valid.map(c => ({ f: clean(c.front), b: clean(c.back) })).filter(x => x.f && x.b);
  const items = facts.slice(0, 10).map(x => `- **${x.f.replace(/[?.\s]+$/, "")}** — ${x.b.replace(/\s+$/, "")}`);
  const body: string[] = [`Nesta aula de ${topic}, você revisa os fatos centrais do tópico um a um, no formato pergunta e resposta.`];
  for (let i = 0; i < items.length; i += 5) body.push(items.slice(i, i + 5).join("\n"));
  if (facts.length > items.length) body.push(`O tópico tem ${facts.length} cartões no total; os demais fatos seguem o mesmo padrão dos itens acima e aparecem nas questões desta aula.`);
  body.push("Revise os itens acima até responder cada um sem olhar a resposta.");
  const keyPoints = facts.slice(0, 5).map(x => `${x.f.replace(/[?.\s]+$/, "")}: ${x.b}`.slice(0, 240));
  return { body, keyPoints: keyPoints.length >= 3 ? keyPoints : [...keyPoints, ...Array(3 - keyPoints.length).fill(topic)].slice(0, 5) };
}

function fcLessonId(group: string, topic: string): string {
  const s = `${group}|${topic}`;
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return `fl-${(h >>> 0).toString(36)}`;
}

function topicSortKey(topic: string): [number, string] {
  const m = /^(\d+)\s*-/.exec(topic.trim());
  return [m ? parseInt(m[1]!, 10) : 9999, topic.toLocaleLowerCase("pt-BR")];
}

interface TopicRef { group: string; topic: string; cards: number; validCards: number }

async function orderedFlashcardTopics(ctx: Ctx): Promise<TopicRef[]> {
  const db = ctx.db<typeof schema>();
  const rows = await db.select({
    group: schema.ankiFlashcards.groupName,
    topic: schema.ankiFlashcards.topic,
    n: sql<number>`count(*)`,
    valid: sql<number>`sum(case when trim(front) <> '' and trim(back) <> '' then 1 else 0 end)`,
  }).from(schema.ankiFlashcards).groupBy(schema.ankiFlashcards.groupName, schema.ankiFlashcards.topic);
  const groupTotals = new Map<string, number>();
  rows.forEach(r => groupTotals.set(r.group, (groupTotals.get(r.group) ?? 0) + Number(r.n)));
  const groupRank = new Map([...groupTotals.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "pt-BR")).map(([g], i) => [g, i]));
  return rows
    .map(r => ({ group: r.group, topic: r.topic, cards: Number(r.n), validCards: Number(r.valid) }))
    .sort((a, b) => {
      const gr = (groupRank.get(a.group) ?? 0) - (groupRank.get(b.group) ?? 0);
      if (gr !== 0) return gr;
      const [an, at] = topicSortKey(a.topic);
      const [bn, bt] = topicSortKey(b.topic);
      return an - bn || at.localeCompare(bt, "pt-BR");
    });
}

function sampleEvenly<T>(arr: T[], max: number): T[] {
  if (arr.length <= max) return arr;
  const out: T[] = [];
  const step = arr.length / max;
  for (let i = 0; i < max; i++) out.push(arr[Math.floor(i * step)]!);
  return out;
}

function parseSubjects(json: string): SubjectId[] {
  try {
    const arr = JSON.parse(json) as unknown;
    if (!Array.isArray(arr)) return [];
    return arr.filter((s): s is SubjectId => typeof s === "string" && (SUBJECT_IDS as readonly string[]).includes(s));
  } catch { return []; }
}

// ---------- Lote de aulas dos flashcards em segundo plano ----------
// O lote NÃO roda na requisição da tela: startFcLessonBatch registra o lote
// em fc_gen_job e dispara uma tarefa do agente (ctx.agent.spawnTask) que
// chama generateFlashcardLessons em passos até cobrir o lote. Sair da tela
// ou fechar o espaço não interrompe nada — cada aula é salva na hora e o
// andamento é derivado do que já está em flashcard_lessons.
const fcBatchStatusResponse = z.object({
  status: z.enum(["idle", "running", "done", "error"]),
  requested: z.number(),
  generated: z.number(),
  message: z.string(),
  total_generated: z.number(),
  total_topics: z.number(),
  remaining: z.number(),
});
type FcBatchStatus = z.infer<typeof fcBatchStatusResponse>;

interface FcGenJobPatch {
  status?: "idle" | "running" | "done" | "error";
  requested?: number;
  baseline?: number;
  taskId?: string;
  message?: string;
  startedAt?: Date;
  updatedAt?: Date;
}

async function getFcGenJob(ctx: Ctx) {
  const db = ctx.db<typeof schema>();
  const rows = await db.select().from(schema.fcGenJob);
  return rows.find(r => r.id === 1) ?? null;
}

async function saveFcGenJob(ctx: Ctx, patch: FcGenJobPatch): Promise<void> {
  const db = ctx.db<typeof schema>();
  const cur = await getFcGenJob(ctx);
  const next = {
    status: patch.status ?? cur?.status ?? ("idle" as const),
    requested: patch.requested ?? cur?.requested ?? 0,
    baseline: patch.baseline ?? cur?.baseline ?? 0,
    taskId: patch.taskId ?? cur?.taskId ?? "",
    message: patch.message ?? cur?.message ?? "",
    startedAt: patch.startedAt ?? cur?.startedAt ?? new Date(),
    updatedAt: patch.updatedAt ?? new Date(),
  };
  if (cur) await db.update(schema.fcGenJob).set(next).where(eq(schema.fcGenJob.id, 1));
  else await db.insert(schema.fcGenJob).values({ id: 1, ...next });
}

async function fcBatchStatus(ctx: Ctx): Promise<FcBatchStatus> {
  const db = ctx.db<typeof schema>();
  const topics = await orderedFlashcardTopics(ctx);
  const lessonRows = await db.select({ id: schema.flashcardLessons.id }).from(schema.flashcardLessons);
  const totalGenerated = lessonRows.length;
  const totalTopics = topics.length;
  const remaining = totalTopics - totalGenerated;
  const job = await getFcGenJob(ctx);
  if (!job) return { status: "idle", requested: 0, generated: 0, message: "", total_generated: totalGenerated, total_topics: totalTopics, remaining };
  let status = job.status;
  let message = job.message;
  const generated = Math.max(0, totalGenerated - job.baseline);
  if (status === "running") {
    if (remaining <= 0 || generated >= job.requested) {
      status = "done";
      message = "";
      await saveFcGenJob(ctx, { status, message, updatedAt: new Date() });
    } else if (job.taskId && Date.now() - job.startedAt.getTime() > 3 * 60 * 1000) {
      // A tarefa devia estar chamando generateFlashcardLessons em passos; se
      // ela já terminou (ou sumiu) e o lote não fechou, marca erro para o
      // aluno poder continuar de onde parou — as aulas geradas ficam salvas.
      try {
        const st = await ctx.agent.status(job.taskId);
        if (st.status === "failed" || st.status === "completed" || st.status === "not_found") {
          status = "error";
          message = "A geração em segundo plano parou antes de terminar. Toque em gerar para continuar de onde parou.";
          await saveFcGenJob(ctx, { status, message, updatedAt: new Date() });
        }
      } catch { /* checagem oportunista: o lote pode seguir rodando */ }
    }
  }
  return { status, requested: job.requested, generated, message, total_generated: totalGenerated, total_topics: totalTopics, remaining };
}

// ---------- Importação de flashcards em .txt (exportação de texto do Anki) ----------
// Formato: um cartão por linha, campos separados por tabulação (padrão do
// Anki) ou ; | , — com suporte às diretivas do topo (#separator, #deck
// column, #tags column), campos entre aspas (com delimitador/quebra dentro)
// e HTML nos campos (removido; a primeira imagem vira a imagem do cartão).
// A coluna do baralho ("ENEM::Biologia::01 - Origem") vira grupo + tópico.
function fnv36(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(36);
}

function stripHtmlToText(html: string): string {
  return html
    .replace(/\[sound:[^\]]*\]/gi, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|tr|h[1-6])>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;|&apos;/gi, "'")
    .replace(/&amp;/gi, "&")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function extractImgSrc(html: string): string | null {
  const m = /<img[^>]*\ssrc=["']([^"']+)["']/i.exec(html);
  const src = m?.[1]?.trim() ?? "";
  return /^https?:\/\//i.test(src) ? src.slice(0, 2000) : null;
}

function splitDelimitedRecords(content: string, delim: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cur = "";
  let inQ = false;
  const pushRow = () => { row.push(cur); cur = ""; if (row.some(f => f.trim() !== "")) rows.push(row); row = []; };
  for (let i = 0; i < content.length; i++) {
    const ch = content[i]!;
    if (inQ) {
      if (ch === '"') { if (content[i + 1] === '"') { cur += '"'; i++; } else inQ = false; }
      else cur += ch;
    } else if (ch === '"') inQ = true;
    else if (ch === delim) { row.push(cur); cur = ""; }
    else if (ch === "\n") pushRow();
    else cur += ch;
  }
  if (cur !== "" || row.length > 0) pushRow();
  return rows;
}

interface ParsedTxtCard { id: string; deck: string; group: string; topic: string; front: string; back: string; image: string | null; imageBack: string | null; tags: string }

function parseAnkiTxt(content: string, fallbackGroup: string): { cards: ParsedTxtCard[]; skipped: number } {
  const rawLines = content.replace(/\r\n?/g, "\n").split("\n");
  let sep: string | null = null;
  let deckCol = -1;
  let tagsCol = -1;
  let firstData = 0;
  while (firstData < rawLines.length) {
    const line = rawLines[firstData]!.trim();
    if (!line.startsWith("#")) break;
    const sm = /^#separator:\s*(\w+)/i.exec(line);
    if (sm) { const v = sm[1]!.toLowerCase(); if (v === "tab") sep = "\t"; else if (v === "comma") sep = ","; else if (v === "semicolon") sep = ";"; else if (v === "pipe") sep = "|"; }
    const dm = /^#deck column:\s*(\d+)/i.exec(line);
    if (dm) deckCol = parseInt(dm[1]!, 10) - 1;
    const tm = /^#tags column:\s*(\d+)/i.exec(line);
    if (tm) tagsCol = parseInt(tm[1]!, 10) - 1;
    firstData++;
  }
  const bodyText = rawLines.slice(firstData).join("\n");
  if (sep === null) {
    const firstLine = rawLines.slice(firstData).find(l => l.trim() !== "") ?? "";
    const counts: [string, number][] = [["\t", 0], [";", 0], ["|", 0], [",", 0]];
    for (const c of counts) c[1] = firstLine.split(c[0]).length - 1;
    counts.sort((a, b) => b[1] - a[1]);
    sep = counts[0]![1] > 0 ? counts[0]![0] : "\t";
  }
  const rows = splitDelimitedRecords(bodyText, sep);
  const cards: ParsedTxtCard[] = [];
  let skipped = Math.max(0, rows.length - 20000);
  for (const row of rows.slice(0, 20000)) {
    const fields = row.map(f => f.trim());
    let deck = "";
    let tags = tagsCol >= 0 ? (fields[tagsCol] ?? "") : "";
    const rest: string[] = [];
    fields.forEach((f, i) => { if (i !== deckCol && i !== tagsCol) rest.push(f); });
    if (deckCol >= 0) deck = fields[deckCol] ?? "";
    if (!deck && deckCol < 0) {
      const di = rest.findIndex((f, i) => i <= 1 && f.includes("::") && f.length <= 200);
      if (di >= 0) { deck = rest[di]!; rest.splice(di, 1); }
    }
    const rawFront = rest[0] ?? "";
    const rawBack = rest[1] ?? "";
    if (rest.length > 2 && !tags) tags = rest.slice(2).join(" ");
    const front = stripHtmlToText(rawFront).slice(0, 6000);
    const back = stripHtmlToText(rawBack).slice(0, 6000);
    if (!front) { skipped++; continue; }
    let group = fallbackGroup;
    let topic = "";
    if (deck) {
      const parts = deck.split("::").map(p => p.trim()).filter(p => p !== "");
      if (parts.length >= 2) { topic = parts[parts.length - 1]!; group = parts.slice(0, -1).join(" · "); }
      else if (parts.length === 1) group = parts[0]!;
    }
    group = group.slice(0, 120) || fallbackGroup;
    topic = topic.slice(0, 200);
    cards.push({
      id: `txt-${fnv36(`${group}|${topic}|${front.toLowerCase()}`)}`,
      deck, group, topic, front, back,
      image: extractImgSrc(rawFront), imageBack: extractImgSrc(rawBack),
      tags: tags.slice(0, 500),
    });
  }
  return { cards, skipped };
}

// ---------- Questões sobre frases (aba Frases) ----------
// Cada questão gira em torno de UMA frase e pergunta algo sobre ela. Os temas
// de português entram em rotação: cada pack de 10 pega os próximos 10 temas
// da lista (a partir do total já gerado), então packs seguidos cobrem a
// matéria inteira sem repetir tema dentro do mesmo pack. O tema é atribuído
// pelo servidor e gravado como rótulo da questão; o modelo só escreve a
// frase, a pergunta, as alternativas e as explicações — inclusive por que
// CADA alternativa errada está errada (campo why de cada opção).
const PHRASE_TOPICS: { label: string; focus: string }[] = [
  { label: "Classes gramaticais", focus: "identificar a classe gramatical de uma palavra destacada da frase (verbo, substantivo, adjetivo, advérbio, pronome, preposição, conjunção, artigo, numeral ou interjeição)" },
  { label: "Verbo: tempo e modo", focus: "identificar o tempo e o modo do verbo da frase, ou o que a forma verbal indica (certeza, hipótese, ordem, ação em curso etc.)" },
  { label: "Sujeito", focus: "identificar o sujeito da frase e o seu tipo (simples, composto, oculto/desinencial, indeterminado ou inexistente)" },
  { label: "Predicado", focus: "identificar o tipo de predicado (verbal, nominal ou verbo-nominal) e o seu núcleo" },
  { label: "Transitividade e complementos", focus: "classificar o verbo quanto à transitividade e identificar o objeto direto e/ou indireto" },
  { label: "Adjuntos", focus: "identificar um adjunto adnominal ou adjunto adverbial e a circunstância ou relação que ele expressa" },
  { label: "Aposto e vocativo", focus: "identificar o aposto ou o vocativo da frase e a função dele" },
  { label: "Predicativo e agente da passiva", focus: "identificar o predicativo do sujeito, o predicativo do objeto ou o agente da passiva" },
  { label: "Orações coordenadas", focus: "classificar a oração coordenada (aditiva, adversativa, alternativa, conclusiva ou explicativa) pelo valor da conjunção" },
  { label: "Orações subordinadas substantivas", focus: "classificar a oração subordinada substantiva (subjetiva, objetiva direta/indireta, completiva nominal, predicativa ou apositiva)" },
  { label: "Orações subordinadas adjetivas", focus: "distinguir oração subordinada adjetiva restritiva de explicativa e o efeito da vírgula no sentido" },
  { label: "Orações subordinadas adverbiais", focus: "identificar o valor semântico da oração subordinada adverbial (causa, consequência, condição, concessão, finalidade, tempo, comparação, conformidade, proporção)" },
  { label: "Concordância verbal", focus: "apontar a forma verbal que concorda corretamente com o sujeito, ou por que a concordância da frase está certa/errada" },
  { label: "Concordância nominal", focus: "apontar a forma que concorda corretamente (adjetivo, particípio, pronomes como mesmo/próprio/obrigado, é proibido/é necessário etc.)" },
  { label: "Regência verbal", focus: "identificar a preposição exigida pelo verbo no sentido usado na frase (assistir, aspirar, visar, preferir, obedecer, chegar/ir a etc.)" },
  { label: "Regência nominal", focus: "identificar a preposição exigida por um nome (substantivo, adjetivo ou advérbio) da frase" },
  { label: "Crase", focus: "explicar por que há ou não há crase em um trecho, ou completar a lacuna com a, à, as ou às" },
  { label: "Pontuação: vírgula", focus: "explicar o uso da vírgula na frase (separar aposto, vocativo, adjunto deslocado, orações, enumeração) ou onde ela deve/não deve entrar" },
  { label: "Pontuação: outros sinais", focus: "explicar o uso de dois-pontos, ponto e vírgula, travessão, parênteses ou reticências na frase" },
  { label: "Acentuação gráfica", focus: "explicar por que uma palavra da frase é (ou não é) acentuada, pela regra das oxítonas, paroxítonas, proparoxítonas, hiatos ou ditongos" },
  { label: "Ortografia", focus: "escolher a grafia correta no contexto da frase (por que/porque/por quê/porquê, mau/mal, a/há, mas/mais, onde/aonde, senão/se não etc.)" },
  { label: "Vozes verbais", focus: "identificar a voz verbal (ativa, passiva analítica, passiva sintética ou reflexiva) ou a reescrita correta em outra voz" },
  { label: "Pronomes", focus: "identificar a função de um pronome na frase ou a colocação pronominal correta (próclise, ênclise, mesóclise)" },
  { label: "Semântica", focus: "o sentido de uma palavra ou expressão no contexto da frase (sinônimo adequado, polissemia, sentido denotativo × conotativo, ambiguidade)" },
  { label: "Figuras de linguagem", focus: "identificar a figura de linguagem presente na frase (metáfora, comparação, hipérbole, eufemismo, ironia, personificação/prosopopeia, antítese, pleonasmo etc.)" },
  { label: "Coesão e conectivos", focus: "o valor do conectivo que liga as partes da frase, ou qual conectivo mantém o sentido ao ligar duas ideias" },
  { label: "Formação de palavras", focus: "identificar o processo de formação ou o sentido do prefixo/sufixo de uma palavra da frase" },
  { label: "Reescrita e norma culta", focus: "apontar a reescrita da frase que mantém o sentido e segue a norma culta, ou identificar o desvio presente nela" },
];
const phraseQuestionGen = z.object({
  phrase: z.string().min(8).max(280),
  question: z.string().min(12).max(320),
  options: z.array(z.object({
    text: z.string().min(1).max(180),
    why: z.string().min(12).max(420),
  })).length(4),
  answer: z.number().int().min(0).max(3),
  explanation: z.string().min(30).max(800),
});
const phraseQuestionOut = z.object({
  id: z.number(),
  pack: z.number(),
  topic: z.string(),
  phrase: z.string(),
  question: z.string(),
  options: z.array(z.object({ text: z.string(), why: z.string() })),
  answer: z.number(),
  explanation: z.string(),
  selected: z.number().nullable(),
  created_at: z.string(),
  answered_at: z.string().nullable(),
});
type PhraseQuestionRow = typeof schema.phraseQuestions.$inferSelect;
function phraseQuestionToOut(r: PhraseQuestionRow): z.infer<typeof phraseQuestionOut> {
  let options: { text: string; why: string }[] = [];
  try { options = z.array(z.object({ text: z.string(), why: z.string() })).parse(JSON.parse(r.optionsJson)); } catch { options = []; }
  return {
    id: r.id, pack: r.pack, topic: r.topic, phrase: r.phrase, question: r.question,
    options, answer: r.answer, explanation: r.explanation,
    selected: r.selected, created_at: r.createdAt.toISOString(),
    answered_at: r.answeredAt ? r.answeredAt.toISOString() : null,
  };
}

// Geração do pack em SEGUNDO PLANO (mesmo padrão do simulado e das questões
// de aula): antes a inferência rodava dentro da requisição do botão, então
// sair da tela/fechar o espaço matava a geração no meio. Agora o botão só
// registra o trabalho (phrase_pack_gen_job, com token idempotente e o número
// do pack reservado) e dispara uma tarefa do agente que chama
// generatePhrasePackStep; as questões prontas somam direto em
// phrase_questions. Ao voltar, a tela lê o andamento em listPhraseQuestions
// (campo generation): gerando / pronto / erro com tentar de novo — falha
// nunca vira pack repetido silencioso.
const phrasePackGenStatusOut = z.object({
  status: z.enum(["idle", "running", "done", "error"]),
  token: z.string(),
  message: z.string(),
  pack: z.number(),
  created: z.number(),
});
type PhrasePackGenStatus = z.infer<typeof phrasePackGenStatusOut>;

async function getPhrasePackGenJob(ctx: Ctx) {
  const db = ctx.db<typeof schema>();
  const rows = await db.select().from(schema.phrasePackGenJob);
  return rows.find(r => r.id === 1) ?? null;
}

async function savePhrasePackGenJob(ctx: Ctx, patch: {
  status?: "idle" | "running" | "done" | "error";
  token?: string;
  taskId?: string;
  message?: string;
  pack?: number;
  created?: number;
  startedAt?: Date;
}): Promise<void> {
  const db = ctx.db<typeof schema>();
  const cur = await getPhrasePackGenJob(ctx);
  const next = {
    status: patch.status ?? cur?.status ?? ("idle" as const),
    token: patch.token ?? cur?.token ?? "",
    taskId: patch.taskId ?? cur?.taskId ?? "",
    message: patch.message ?? cur?.message ?? "",
    pack: patch.pack ?? cur?.pack ?? 0,
    created: patch.created ?? cur?.created ?? 0,
    startedAt: patch.startedAt ?? cur?.startedAt ?? new Date(),
    updatedAt: new Date(),
  };
  if (cur) await db.update(schema.phrasePackGenJob).set(next).where(eq(schema.phrasePackGenJob.id, 1));
  else await db.insert(schema.phrasePackGenJob).values({ id: 1, ...next });
}

// Andamento para a tela; trabalho "running" cuja tarefa já terminou sem
// concluir vira erro visível com caminho para tentar de novo — nunca um
// "gerando…" eterno nem uma geração reiniciada por sair da tela.
async function phrasePackGenStatus(ctx: Ctx): Promise<PhrasePackGenStatus> {
  const job = await getPhrasePackGenJob(ctx);
  if (!job) return { status: "idle", token: "", message: "", pack: 0, created: 0 };
  if (job.status === "running" && job.taskId && Date.now() - job.startedAt.getTime() > 3 * 60 * 1000) {
    try {
      const st = await ctx.agent.status(job.taskId);
      if (st.status === "failed" || st.status === "completed" || st.status === "not_found") {
        const message = "A geração em segundo plano parou antes de terminar. Toque em tentar de novo.";
        await savePhrasePackGenJob(ctx, { status: "error", message });
        return { status: "error", token: job.token, message, pack: job.pack, created: 0 };
      }
    } catch { /* checagem oportunista: a geração pode seguir rodando */ }
  }
  return { status: job.status, token: job.token, message: job.message, pack: job.pack, created: job.created };
}

// Gera as 10 questões do pack reservado e grava somando às existentes, na
// mesma transação que marca o trabalho como pronto (batch): ou o pack entra
// inteiro e o status vira done, ou nada entra — a segunda chamada do passo
// (retry da tarefa) nunca duplica o pack. A rotação de temas e a lista
// anti-repetição consideram TODAS as questões já geradas, inclusive as
// resolvidas apagadas da lista (arquivadas): tema/frase não volta só porque
// o aluno limpou a tela. Lança erro com detalhe se as duas tentativas
// falharem; quem chama grava o status error.
async function generatePhrasePackQuestions(ctx: Ctx, pack: number): Promise<number> {
  const db = ctx.db<typeof schema>();
  const sel = await getSelection(ctx);
  const existing = await db.select({ phrase: schema.phraseQuestions.phrase })
    .from(schema.phraseQuestions).orderBy(desc(schema.phraseQuestions.id)).limit(200);
  const totalRows = await db.select({ n: sql<number>`count(*)` }).from(schema.phraseQuestions);
  const total = Number(totalRows[0]?.n ?? 0);
  const COUNT = 10;
  const topics = Array.from({ length: COUNT }, (_, i) => PHRASE_TOPICS[(total + i) % PHRASE_TOPICS.length]!);
  const avoid = existing.slice(0, 80).map(r => r.phrase);
  const existingKeys = new Set(existing.map(r => r.phrase.trim().toLowerCase()));
  const topicsText = topics.map((t, i) => `${i + 1}. Tema "${t.label}": ${t.focus}.`).join("\n");
  const avoidText = avoid.length
    ? `\n\nFrases que o aluno JÁ tem na lista — NÃO repita nenhuma delas nem crie frases quase iguais (trocar só um nome ou uma palavra não vale):\n${avoid.map((p, i) => `${i + 1}. ${p}`).join("\n")}`
    : "";
  const system = "Você é um professor de Língua Portuguesa especializado em concursos públicos brasileiros (FGV, Cebraspe, FCC, Vunesp). Você cria questões de gramática e interpretação em que cada questão gira em torno de uma frase. Responda em português brasileiro, com rigor gramatical: confira a análise de cada frase duas vezes antes de marcar a alternativa correta.";
  let lastError = "falha desconhecida";
  for (const strict of [false, true]) {
    try {
      const out = await ctx.inference.complete(
        `Crie um pack NOVO com exatamente ${COUNT} questões de Língua Portuguesa${sel ? `, no nível da prova do concurso "${sel.examName}"` : ", no nível de concursos públicos de nível médio/superior"}. Cada questão gira em torno de UMA frase (phrase) e faz UMA pergunta (question) sobre essa frase.\n\nA questão de cada número é OBRIGATORIAMENTE sobre o tema indicado:\n${topicsText}\n\nEstrutura de cada questão:\n- phrase: uma frase completa e natural em português (pode ser um período com mais de uma oração quando o tema pedir; nos temas de crase, ortografia e concordância, a frase pode trazer uma lacuna indicada por ___ para completar, ou um trecho entre aspas para julgar). Varie os contextos das frases (cotidiano, trabalho, natureza, cidade, estudo) e não use frases de livros didáticos decoradas.\n- question: a pergunta sobre a frase, citando a palavra ou trecho analisado entre aspas quando fizer sentido (ex.: "Na frase, qual palavra é o verbo?", "Que tipo de oração é a destacada?").\n- options: exatamente 4 alternativas, cada uma com text (a alternativa) e why. Na alternativa CORRETA, why explica por que ela está certa; em CADA alternativa errada, why explica especificamente por que ELA está errada naquela frase (o erro conceitual de quem a escolhe) — nunca um genérico "está errada".\n- answer: índice de 0 a 3 da alternativa correta. Varie a posição da correta ao longo do pack.\n- explanation: a explicação da resposta certa (2 a 4 frases), ensinando a regra ou o raciocínio para reconhecer o caso em outras frases.\n\nRegras: UMA única alternativa correta por questão; alternativas erradas plausíveis (erros reais de quem estuda o tema), nunca absurdas ou cômicas; nenhuma alternativa repetida dentro da questão; nenhuma frase repetida dentro do pack; a análise gramatical precisa estar impecável — se uma frase admitir duas leituras defensáveis, troque a frase.${strict ? "\nATENÇÃO: a tentativa anterior saiu fora do formato. Confira: exatamente 10 questões, na ordem dos temas, 4 alternativas por questão sem repetição, frases todas diferentes e explanation/why dentro dos limites de tamanho." : ""}${avoidText}`,
        { system, schema: z.object({ questions: z.array(phraseQuestionGen).length(COUNT) }), timeout_secs: 240 }
      );
      const seen = new Set<string>();
      for (const q of out.questions) {
        const key = q.phrase.trim().toLowerCase();
        if (seen.has(key) || existingKeys.has(key)) throw new Error("frase repetida");
        seen.add(key);
        if (new Set(q.options.map(o => o.text.trim().toLowerCase())).size !== q.options.length) {
          throw new Error("alternativa repetida");
        }
      }
      const now = new Date();
      await db.batch([
        db.insert(schema.phraseQuestions).values(out.questions.map((q, i) => ({
          pack,
          topic: topics[i]!.label,
          phrase: q.phrase.trim(),
          question: q.question.trim(),
          optionsJson: JSON.stringify(q.options),
          answer: q.answer,
          explanation: q.explanation.trim(),
          createdAt: now,
        }))),
        db.update(schema.phrasePackGenJob)
          .set({ status: "done", message: "", created: out.questions.length, updatedAt: now })
          .where(eq(schema.phrasePackGenJob.id, 1)),
      ]);
      return out.questions.length;
    } catch (e) {
      lastError = (e instanceof Error ? `${e.name}: ${e.message}` : String(e)).slice(0, 300);
    }
  }
  throw new Error(lastError);
}

// ---------- Simulado novo: histórico anti-repetição + geração em 2º plano ----------
// Causa do bug "gerar outro simulado repete as questões": a tela mandava o
// banco inteiro de questões das lições na lista "avoid", que passava do teto
// da ação (80) — a geração falhava na validação TODA vez e a tela caía no
// banco fixo das lições, sorteando sempre do mesmo conjunto pequeno. Agora:
// (1) o servidor guarda o histórico de questões já usadas (simulados feitos
// + banco das lições) e a geração é instruída a não repetir nenhuma, com
// validação anti-repetição (enunciado igual ou quase igual é rejeitado e a
// geração tenta de novo); (2) sem reserva do banco — se a geração falhar, a
// tela mostra o erro com "tentar de novo", nunca questões repetidas; (3) a
// geração roda em segundo plano no servidor (simulado_gen_job + tarefa do
// agente, mesmo padrão do botão "Criar novas questões" das aulas): sair da
// tela, trocar de aba ou fechar o espaço não perde nem reinicia nada.
type SimQuestion = z.infer<typeof generatedQuestion>;

function questionKeyOf(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().replace(/\s+/g, " ");
}
function questionTokens(s: string): Set<string> {
  return new Set(questionKeyOf(s).split(" ").filter(w => w.length > 2));
}
function tokenSimilarity(a: Set<string>, b: Set<string>): number {
  if (!a.size || !b.size) return 0;
  let inter = 0;
  a.forEach(w => { if (b.has(w)) inter++; });
  return inter / (a.size + b.size - inter);
}

async function recordUsedSimQuestions(ctx: Ctx, items: { q: string; subject?: string; topic?: string }[]): Promise<void> {
  const db = ctx.db<typeof schema>();
  const byKey = new Map<string, { q: string; subject: string; topic: string }>();
  for (const it of items) {
    const q = it.q.trim();
    if (q.length < 10) continue;
    const key = questionKeyOf(q);
    if (key && !byKey.has(key)) byKey.set(key, { q: q.slice(0, 700), subject: (it.subject ?? "").slice(0, 40), topic: (it.topic ?? "").slice(0, 80) });
  }
  if (!byKey.size) return;
  const keys = [...byKey.keys()];
  const existing = new Set<string>();
  for (let i = 0; i < keys.length; i += 200) {
    const rows = await db.select({ k: schema.simuladoUsedQuestions.questionKey })
      .from(schema.simuladoUsedQuestions)
      .where(inArray(schema.simuladoUsedQuestions.questionKey, keys.slice(i, i + 200)));
    rows.forEach(r => existing.add(r.k));
  }
  const fresh = keys.filter(k => !existing.has(k));
  for (let i = 0; i < fresh.length; i += 100) {
    await db.insert(schema.simuladoUsedQuestions).values(fresh.slice(i, i + 100).map(k => {
      const it = byKey.get(k)!;
      return { questionKey: k, subject: it.subject, topic: it.topic, question: it.q };
    }));
  }
}

const simGenStatusOut = z.object({
  status: z.enum(["idle", "running", "done", "error"]),
  token: z.string(),
  message: z.string(),
  questions: z.array(generatedQuestion),
});
type SimGenStatus = z.infer<typeof simGenStatusOut>;

async function getSimGenJob(ctx: Ctx) {
  const db = ctx.db<typeof schema>();
  const rows = await db.select().from(schema.simuladoGenJob);
  return rows.find(r => r.id === 1) ?? null;
}

async function saveSimGenJob(ctx: Ctx, patch: {
  status?: "idle" | "running" | "done" | "error";
  token?: string;
  taskId?: string;
  message?: string;
  configJson?: string;
  questionsJson?: string;
  startedAt?: Date;
}): Promise<void> {
  const db = ctx.db<typeof schema>();
  const cur = await getSimGenJob(ctx);
  const next = {
    status: patch.status ?? cur?.status ?? ("idle" as const),
    token: patch.token ?? cur?.token ?? "",
    taskId: patch.taskId ?? cur?.taskId ?? "",
    message: patch.message ?? cur?.message ?? "",
    configJson: patch.configJson ?? cur?.configJson ?? "",
    questionsJson: patch.questionsJson ?? cur?.questionsJson ?? "",
    startedAt: patch.startedAt ?? cur?.startedAt ?? new Date(),
    updatedAt: new Date(),
  };
  if (cur) await db.update(schema.simuladoGenJob).set(next).where(eq(schema.simuladoGenJob.id, 1));
  else await db.insert(schema.simuladoGenJob).values({ id: 1, ...next });
}

// Status da geração para a tela; trabalho "running" cuja tarefa já terminou
// sem concluir vira erro visível com caminho para tentar de novo — nunca um
// "gerando…" eterno nem uma geração reiniciada por sair da tela.
async function simGenStatus(ctx: Ctx): Promise<SimGenStatus> {
  const job = await getSimGenJob(ctx);
  if (!job) return { status: "idle", token: "", message: "", questions: [] };
  if (job.status === "running" && job.taskId && Date.now() - job.startedAt.getTime() > 3 * 60 * 1000) {
    try {
      const st = await ctx.agent.status(job.taskId);
      if (st.status === "failed" || st.status === "completed" || st.status === "not_found") {
        const message = "A geração em segundo plano parou antes de terminar. Toque em tentar de novo.";
        await saveSimGenJob(ctx, { status: "error", message });
        return { status: "error", token: job.token, message, questions: [] };
      }
    } catch { /* checagem oportunista: a geração pode seguir rodando */ }
  }
  let questions: SimQuestion[] = [];
  if (job.status === "done" && job.questionsJson) {
    try { questions = z.array(generatedQuestion).catch([]).parse(JSON.parse(job.questionsJson) as unknown); } catch { questions = []; }
  }
  return { status: job.status, token: job.token, message: job.message, questions };
}

// ---------- Concursos disponíveis (pesquisa diária + botão na tela) ----------
// A pesquisa roda como tarefa do agente em segundo plano (mesmo padrão do
// simulado): startExamSearch registra o trabalho e dispara a tarefa, que
// pesquisa na web, abre as fontes oficiais (edital, prefeitura, banca) e
// salva o resultado com saveAvailableExams. Data que a fonte não informa
// fica null ("não localizado" na tela) e link direto de inscrição não
// localizado também fica null (o cartão mostra só a fonte) — o servidor
// valida formato de data e URL e nunca completa o que a pesquisa não
// confirmou.
const NEARBY_CITIES = [
  "Ubaí", "Icaraí de Minas", "Montes Claros", "Brasília de Minas", "São Francisco",
  "Januária", "Pirapora", "Bocaiúva", "Francisco Sá", "Coração de Jesus",
  "Porteirinha", "Janaúba", "Salinas",
];

function todaySaoPaulo(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(new Date());
}

function normalizeKeyText(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, " ").trim().replace(/\s+/g, " ");
}

function validIsoDate(s: string | null | undefined): string | null {
  if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const d = new Date(`${s}T00:00:00Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s ? null : s;
}

const availableExamOut = z.object({
  id: z.string(),
  org: z.string(),
  role: z.string(),
  city: z.string(),
  uf: z.string(),
  scope: z.enum(["prefeitura", "estadual", "federal", "outro"]),
  registration_start: z.string().nullable(),
  registration_end: z.string().nullable(),
  exam_date: z.string().nullable(),
  registration_url: z.string().nullable(),
  source_url: z.string(),
  source_name: z.string(),
  state: z.enum(["abertas", "anunciado", "encerrado", "sem_data"]),
});
const examSearchOut = z.object({
  status: z.enum(["idle", "running", "done", "error"]),
  message: z.string(),
  last_searched_at: z.string().nullable(),
  exams: z.array(availableExamOut),
});
type ExamSearchOut = z.infer<typeof examSearchOut>;

async function getExamSearchJob(ctx: Ctx) {
  const db = ctx.db<typeof schema>();
  const rows = await db.select().from(schema.examSearchJob);
  return rows.find(r => r.id === 1) ?? null;
}

async function saveExamSearchJob(ctx: Ctx, patch: {
  status?: "idle" | "running" | "done" | "error";
  token?: string;
  taskId?: string;
  message?: string;
  lastSearchedAt?: Date | null;
  startedAt?: Date;
}): Promise<void> {
  const db = ctx.db<typeof schema>();
  const cur = await getExamSearchJob(ctx);
  const next = {
    status: patch.status ?? cur?.status ?? ("idle" as const),
    token: patch.token ?? cur?.token ?? "",
    taskId: patch.taskId ?? cur?.taskId ?? "",
    message: patch.message ?? cur?.message ?? "",
    lastSearchedAt: patch.lastSearchedAt !== undefined ? patch.lastSearchedAt : cur?.lastSearchedAt ?? null,
    startedAt: patch.startedAt ?? cur?.startedAt ?? new Date(),
    updatedAt: new Date(),
  };
  if (cur) await db.update(schema.examSearchJob).set(next).where(eq(schema.examSearchJob.id, 1));
  else await db.insert(schema.examSearchJob).values({ id: 1, ...next });
}

// Lista para a tela: inscrições abertas primeiro (encerrando antes no topo),
// depois anunciados, sem data localizada e encerrados por último; encerrado
// há mais de 60 dias sai da lista. Pesquisa "running" cuja tarefa já morreu
// vira erro visível, nunca um "pesquisando…" eterno.
async function examSearchState(ctx: Ctx): Promise<ExamSearchOut> {
  const db = ctx.db<typeof schema>();
  let job = await getExamSearchJob(ctx);
  if (job && job.status === "running" && job.taskId && Date.now() - job.startedAt.getTime() > 5 * 60 * 1000) {
    try {
      const st = await ctx.agent.status(job.taskId);
      if (st.status === "failed" || st.status === "completed" || st.status === "not_found") {
        await saveExamSearchJob(ctx, { status: "error", message: "A pesquisa em segundo plano parou antes de terminar. Toque em Pesquisar concursos para tentar de novo." });
        job = await getExamSearchJob(ctx);
      }
    } catch { /* checagem oportunista: a pesquisa pode seguir rodando */ }
  }
  const today = todaySaoPaulo();
  const cutoff = new Date(`${today}T00:00:00Z`);
  cutoff.setUTCDate(cutoff.getUTCDate() - 60);
  const cutoffIso = cutoff.toISOString().slice(0, 10);
  const rows = await db.select().from(schema.availableExams);
  const scopeRank = { prefeitura: 0, estadual: 1, federal: 2, outro: 3 } as const;
  const exams = rows
    .filter(r => !(r.registrationEnd && r.registrationEnd < cutoffIso))
    .map(r => {
      const state = r.registrationEnd && r.registrationEnd < today
        ? "encerrado" as const
        : r.registrationStart && r.registrationStart > today
          ? "anunciado" as const
          : r.registrationEnd || r.registrationStart
            ? "abertas" as const
            : "sem_data" as const;
      return {
        id: r.id, org: r.org, role: r.role, city: r.city, uf: r.uf, scope: r.scope,
        registration_start: r.registrationStart, registration_end: r.registrationEnd,
        exam_date: r.examDate, registration_url: r.registrationUrl,
        source_url: r.sourceUrl, source_name: r.sourceName, state,
      };
    })
    .sort((a, b) => {
      const rank = { abertas: 0, anunciado: 1, sem_data: 2, encerrado: 3 } as const;
      if (rank[a.state] !== rank[b.state]) return rank[a.state] - rank[b.state];
      const endA = a.registration_end ?? "9999-12-31";
      const endB = b.registration_end ?? "9999-12-31";
      if (endA !== endB) return endA < endB ? -1 : 1;
      if (scopeRank[a.scope] !== scopeRank[b.scope]) return scopeRank[a.scope] - scopeRank[b.scope];
      return a.org.localeCompare(b.org, "pt-BR");
    });
  return {
    status: job?.status ?? "idle",
    message: job?.message ?? "",
    last_searched_at: job?.lastSearchedAt ? job.lastSearchedAt.toISOString() : null,
    exams,
  };
}

async function generateSimuladoQuestions(ctx: Ctx, count: number, subjectsIn: SubjectId[]): Promise<SimQuestion[]> {
  const db = ctx.db<typeof schema>();
  const sel = await getSelection(ctx);
  const subjects = [...new Set(subjectsIn)];
  const n = subjects.length;
  const base = Math.floor(count / n);
  const rest = count % n;
  const perSubject = subjects.map((s, i) => ({ subject: s, count: base + (i < rest ? 1 : 0) })).filter(p => p.count > 0);
  // Histórico anti-repetição: cada chamada recebe os enunciados proibidos
  // da sua matéria (últimos simulados + banco das lições) e a validação
  // confere contra um histórico bem maior — enunciado igual ou quase igual
  // (só trocar número, nome ou uma palavra) é rejeitado e a chamada tenta
  // de novo com reforço.
  const history = await db.select({
    k: schema.simuladoUsedQuestions.questionKey,
    q: schema.simuladoUsedQuestions.question,
    subject: schema.simuladoUsedQuestions.subject,
    topic: schema.simuladoUsedQuestions.topic,
  }).from(schema.simuladoUsedQuestions).orderBy(desc(schema.simuladoUsedQuestions.id)).limit(2000);
  const historyKeys = new Set(history.map(h => h.k));
  const historyTokens = history.map(h => questionTokens(h.q));
  const examText = sel
    ? `para o concurso "${sel.examName}"`
    : "para concursos públicos brasileiros, no padrão das provas do IBGE (cargos de nível médio, como Recenseador e Agente Censitário)";
  const system = "Você é um elaborador de questões no padrão das provas do IBGE para cargos de nível médio (Recenseador, Agente Censitário e similares): enunciado direto e objetivo, cobrança do conteúdo do edital sem pegadinha de banca de elite, situações práticas do trabalho de campo e do cotidiano, e alternativas plausíveis que só quem estudou o tema distingue. Responda em português brasileiro, com rigor absoluto: confira cada conta, cada regra gramatical e cada fato duas vezes antes de marcar a alternativa correta.";
  const guidelines: Record<SubjectId, string> = {
    portugues: "interpretação de texto (ideia central, inferência, referência de pronomes), classes gramaticais, concordância verbal e nominal, ortografia/acentuação, pontuação, coesão, regência e crase — sempre aplicadas a frases e trechos, não só definição",
    matematica: "operações, frações, porcentagem, razão e proporção, regra de três, medidas e área, médias, leitura de gráficos e tabelas, noções de juros simples — contas com contexto prático (produção, área de terra, coleta, prazos) e distratores que são o resultado de um passo errado",
    logica: "proposições e conectivos, negações, equivalências, sequências, conjuntos, porcentagem lógica e probabilidade básica",
    informatica: "Windows e Linux (conceitos), Word/Excel e LibreOffice, internet e navegadores, e-mail, segurança da informação (malware, phishing, senhas, backup), computação em nuvem, uso de dispositivos móveis de coleta",
    constitucional: "CF/88 — princípios fundamentais (arts. 1º a 4º), direitos e garantias fundamentais (art. 5º e seguintes), direitos sociais, nacionalidade, direitos políticos, organização do Estado e da Administração Pública",
    administrativo: "princípios, poderes administrativos, atos administrativos, Lei 8.112/90 quando fizer sentido para o cargo, licitações (Lei 14.133/2021) e improbidade (Lei 8.429/92) nos pontos centrais, sem detalhe obscuro",
    atualidades: "temas amplamente conhecidos dos últimos anos (meio ambiente e clima, economia, tecnologia, sociedade brasileira) — sem perguntas que dependam de notícia de um dia específico",
    especificos: `os temas centrais da função do cargo${sel ? ` do concurso "${sel.examName}"` : ""}, com as rotinas e os conceitos próprios da área${sel && sel.examId === "ibge-recenseador" ? " (apostila oficial do Censo Agro: estabelecimento agropecuário e unidades recenseáveis, estrutura censitária e a quem o recenseador se reporta, setor censitário, mapa e descritivo, DMC/MME e lista prévia, endereço no padrão CNEFE, sigilo estatístico, povos e comunidades tradicionais, situações especiais de coleta)" : ""}, em situações práticas do trabalho`,
  };
  // Uma chamada por matéria (em blocos de até 8 questões), até 3 em
  // paralelo: uma chamada única com o simulado inteiro era lenta e instável
  // (estourava o prazo ou saía fora do formato e o simulado inteiro
  // falhava). Blocos menores geram mais rápido e, se um falhar, só ele é
  // tentado de novo.
  interface Chunk { subject: SubjectId; count: number }
  const chunks: Chunk[] = [];
  for (const p of perSubject) {
    let left = p.count;
    while (left > 0) { const c = Math.min(8, left); chunks.push({ subject: p.subject, count: c }); left -= c; }
  }
  async function generateChunk(chunk: Chunk): Promise<SimQuestion[]> {
    const avoidList = history.filter(h => h.subject === chunk.subject || h.subject === "").slice(0, 60);
    const avoidText = avoidList.length
      ? `\n\nQuestões que o aluno JÁ FEZ em simulados anteriores ou já conhece das lições — é PROIBIDO repetir qualquer uma delas, e também é proibido fazer variação trivial (mesmo enunciado trocando só números, nomes ou uma palavra, ou a mesma pergunta com outras palavras). Se um tema voltar, a questão precisa ser outra: outro enunciado, outro ângulo, outra situação e outras alternativas:\n${avoidList.map((h, i) => `${i + 1}. [${h.topic || SUBJECT_NAMES[chunk.subject]}] ${h.q.slice(0, 240)}`).join("\n")}`
      : "";
    let lastError = "falha desconhecida";
    for (const strict of [false, true]) {
      try {
        const out = await ctx.inference.complete(
          `Monte exatamente ${chunk.count} questões INÉDITAS de ${SUBJECT_NAMES[chunk.subject]} para um simulado ${examText}, com dificuldade NO NÍVEL DAS PROVAS DO IBGE para o cargo e o nível desse concurso — nem fácil demais (nada de definição decorada cuja resposta salta aos olhos), nem acima do nível da banca (nada de pegadinha jurídica fina, exceção obscura ou conta longa de prova de nível superior).\n\nUse no campo subject EXATAMENTE "${chunk.subject}" em todas as questões. Cada questão tem 4 alternativas (options), UMA única correta (answer = índice de 0 a 3 da alternativa correta), uma explicação curta (explain, 1 a 2 frases, dizendo por que a correta está certa e, quando houver uma alternativa errada tentadora, por que ela está errada) e um tópico curto (topic, ex.: "Concordância", "Porcentagem", "Estabelecimento agropecuário").\n\nCalibragem de dificuldade (padrão IBGE):\n- Enunciado direto, claro e objetivo, como nas provas do IBGE: a questão testa se o aluno sabe o conteúdo e sabe aplicá-lo, não se ele decifra um enunciado confuso.\n- A maioria das questões é de nível médio de prova: exige domínio do tema e um raciocínio de aplicação (situação prática curta, interpretação de um trecho, cálculo com contexto, comparação entre dois conceitos). Algumas questões um pouco mais exigentes, para discriminar quem estudou bem; nenhuma questão trivial de reconhecimento.\n- Alternativas erradas PLAUSÍVEIS e do mesmo assunto: o erro típico de quem estudou pela metade, conceito vizinho confundível, afirmação parcialmente verdadeira com um detalhe trocado, resultado de um passo errado da conta. É PROIBIDO: alternativa absurda, cômica, genérica ("nenhuma das anteriores"), fora do tema ou eliminável sem conhecer o conteúdo. Quem não domina o tema deve hesitar entre pelo menos duas alternativas.\n- Todas as alternativas com tamanho e estilo parecidos e o mesmo encaixe gramatical no enunciado; varie a posição da alternativa correta; no máximo 2 questões sobre o mesmo tema.\n\nConteúdo de ${SUBJECT_NAMES[chunk.subject]} típico de prova do IBGE: ${guidelines[chunk.subject]}.\n\nRegras: questões originais; confira cada conta e cada artigo de lei duas vezes; não invente datas de edital, salários ou número de vagas.${strict ? "\nATENÇÃO: a tentativa anterior saiu fora do formato ou repetiu questão já feita. Confira: exatamente o número de questões pedido, 4 alternativas diferentes por questão, enunciados e explicações curtos, e NENHUMA questão igual ou parecida com as da lista de proibidas abaixo." : ""}${avoidText}`,
          { system, schema: z.object({ questions: z.array(generatedQuestion).length(chunk.count) }), timeout_secs: 180 }
        );
        const seen = new Set<string>();
        const seenTokens: Set<string>[] = [];
        const questions: SimQuestion[] = [];
        for (const q of out.questions) {
          const key = questionKeyOf(q.q);
          if (seen.has(key)) throw new Error("questão repetida dentro do simulado");
          if (historyKeys.has(key)) throw new Error("questão repetida de simulado anterior");
          const toks = questionTokens(q.q);
          if (seenTokens.some(t => tokenSimilarity(toks, t) >= 0.8)) throw new Error("questão quase igual a outra do simulado");
          if (historyTokens.some(t => tokenSimilarity(toks, t) >= 0.82)) throw new Error("questão quase igual a uma já feita");
          seen.add(key);
          seenTokens.push(toks);
          // Alternativas: compara com acento (em crase/acentuação, "a" e "à"
          // são alternativas diferentes e válidas).
          if (new Set(q.options.map(o => o.trim().toLowerCase().replace(/\s+/g, " "))).size !== q.options.length) throw new Error("alternativa repetida");
          // Embaralha as alternativas no servidor: a posição da correta
          // nunca segue um padrão do modelo.
          const order = q.options.map((text, i) => ({ text: text.trim(), correct: i === q.answer }));
          for (let i = order.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            const tmp = order[i]!; order[i] = order[j]!; order[j] = tmp;
          }
          questions.push({
            q: q.q.trim(),
            options: order.map(o => o.text),
            answer: order.findIndex(o => o.correct),
            explain: q.explain.trim(),
            topic: q.topic.trim(),
            subject: chunk.subject,
          });
        }
        return questions;
      } catch (e) {
        lastError = (e instanceof Error ? `${e.name}: ${e.message}` : String(e)).slice(0, 300);
        if (lastError.includes("deadline is too close")) break;
      }
    }
    throw new Error(`${SUBJECT_NAMES[chunk.subject]}: ${lastError}`);
  }
  const results: SimQuestion[][] = chunks.map(() => []);
  let nextChunk = 0;
  async function worker(): Promise<void> {
    while (nextChunk < chunks.length) {
      const i = nextChunk++;
      results[i] = await generateChunk(chunks[i]!);
    }
  }
  await Promise.all(Array.from({ length: Math.min(3, chunks.length) }, () => worker()));
  const questions = results.flat();
  if (questions.length !== count) throw new Error("quantidade de questões fora do pedido");
  // Duplicata entre blocos da mesma matéria (cada bloco só se confere por
  // dentro): enunciado igual ou quase igual entre blocos derruba a geração
  // para tentar de novo, em vez de entregar simulado com repetição.
  const seenKeys = new Set<string>();
  const seenToks: Set<string>[] = [];
  for (const q of questions) {
    const key = questionKeyOf(q.q);
    const toks = questionTokens(q.q);
    if (seenKeys.has(key) || seenToks.some(t => tokenSimilarity(toks, t) >= 0.8)) {
      throw new Error("questão repetida entre blocos do simulado");
    }
    seenKeys.add(key);
    seenToks.push(toks);
  }
  // Mistura as matérias na ordem do simulado (não vem bloco de uma matéria
  // só atrás do outro).
  for (let i = questions.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = questions[i]!; questions[i] = questions[j]!; questions[j] = tmp;
  }
  return questions;
}

// ---------- Aulas em voz (voz neural, padrão Podcasts) ----------
// O roteiro é escrito pelo modelo no servidor (prepareVoiceLesson) e a
// narração usa a MESMA voz neural do podcast Geopolítica pragmática
// (avocado_v2:MAI_01), sintetizada pela tarefa do agente em segundo plano
// com a ferramenta de fala do Muse — nunca a voz do aparelho. A tarefa
// salva o MP3 com saveVoiceLessonAudio (arquivo em base64 via $file), que
// grava os bytes em ctx.blobs. Token idempotente + status na linha seguem
// o padrão dos outros trabalhos em segundo plano do espaço: sair da tela,
// trocar de aba ou fechar o espaço não perde nem reinicia a geração, e
// falha vira erro visível com "tentar de novo".
const voiceLessonOut = z.object({
  id: z.string(),
  lessonKey: z.string(),
  subject: z.string(),
  topic: z.string(),
  title: z.string(),
  script: z.string(),
  audioUrl: z.string().nullable(),
  durationSeconds: z.number().nullable(),
  status: z.enum(["generating", "ready", "error"]),
  message: z.string(),
  listened: z.boolean(),
  createdAt: z.string(),
});
type VoiceLessonOut = z.infer<typeof voiceLessonOut>;
const voiceListOut = z.object({ lessons: z.array(voiceLessonOut) });

// As aulas em voz são impessoais e falam SÓ da matéria/tema que estão
// explicando (pedidos do aluno — o áudio vai junto das aulas, inclusive
// para o repositório): nunca cumprimentam nem se dirigem ao aluno pelo
// nome e NUNCA mencionam um concurso específico — nada de nome de
// concurso, órgão ou cargo, nada de IBGE, Censo Agro, recenseador, banca
// ou edital, nem exemplos amarrados a um concurso; no máximo, de forma
// genérica, "provas de concurso" e o que costuma ser cobrado nelas. Por
// isso o roteiro NÃO usa o tutorSystem (que apresenta o tutor como "tutor
// pessoal do Marcos" e fazia o modelo abrir com "Olá, Marcos") nem recebe
// o concurso escolhido no prompt: sistema próprio, sem nome e sem
// concurso, abertura direta no tema. O concurso escolhido só é lido para
// a conferência abaixo saber o que NÃO pode aparecer. A conferência é a
// rede de segurança: roteiro ou título com o nome, com cumprimento de
// abertura ou com menção a concurso específico é refeito uma vez e, se
// ainda vier assim, a menção é removida do texto antes de salvar e narrar.
function voiceLessonSystem(): string {
  return `Você escreve roteiros de aulas em voz sobre matérias de estudo: Língua Portuguesa, Matemática, Raciocínio Lógico, Informática, Direito Constitucional, Direito Administrativo, Atualidades e os temas específicos de cada aula. A aula fala APENAS da matéria e do tema que está explicando, de forma genérica, válida para qualquer concurso: NUNCA mencione um concurso específico, NUNCA cite nome de concurso, de órgão ou de cargo — nada de IBGE, Censo Agro, Censo Agropecuário, recenseador, agente censitário, banca organizadora ou edital, e nenhum exemplo amarrado a um concurso, a um órgão ou a um cargo (exemplos são situações genéricas do cotidiano, do trabalho ou da natureza). Se o material de origem mencionar algum concurso, órgão ou cargo, ignore essa parte e explique só o conteúdo da matéria. No máximo, fale de forma genérica em "provas de concurso" e no que costuma ser cobrado nelas. Escreva em português brasileiro, de forma didática e impessoal, como uma aula gravada para qualquer pessoa que estuda a matéria: NUNCA cumprimente o ouvinte (nada de "olá", "oi", "bem-vindo" ou equivalente), NUNCA use o nome do aluno nem qualquer vocativo com nome próprio dirigido a quem ouve, em nenhuma parte do roteiro — nem na abertura, nem no meio, nem no fechamento, nem como personagem de exemplo. A abertura é direta no tema.`;
}

const STUDENT_NAME_RE = /\bMarcos\b/i;
const GREETING_OPENING_RE = /^\s*(olá|oi|e aí|bem-vindo|bem-vinda|bem vindo|bem vinda|fala|hey)\b/i;

// Menções a concurso específico proibidas no roteiro e no título: nomes
// conhecidos de concurso/órgão/cargo/banca e padrões que amarram o texto
// a um concurso ("seu concurso", "cargo de...", "edital", "a banca").
// Termos genéricos da matéria continuam livres ("cargo público", "órgão
// público", "provas de concurso", o conceito de censo como levantamento).
const SPECIFIC_EXAM_RE = new RegExp(
  [
    String.raw`\b(IBGE|Instituto Brasileiro de Geografia e Estatística|INSS|Instituto Nacional do Seguro Social|ENEM|Exame Nacional do Ensino Médio|Fuvest|Unicamp|Censo Agro(?:pecuário)?|censo\s+20\d\d|recenseador(?:a|es|as)?|agentes?\s+censitários?|FGV|Cebraspe|Cespe|FCC|Vunesp|IBFC|IADES|Quadrix|Consulplan|Fundatec|Idecan|AOCP|Correios|Banco do Brasil|Caixa Econômica(?: Federal)?|Receita Federal|Polícia Federal|Polícia Militar|Polícia Civil|Tribunal de Justiça|Ministério Público|Defensoria Pública|Câmara Municipal|Assembleia Legislativa)\b`,
    String.raw`\bPrefeitura\s+(?:de|do|da)\s+[A-ZÁÉÍÓÚÂÊÔÃÕÇ]`,
    String.raw`\b(?:seu|sua|teu|tua)\s+(?:concurso|prova|cargo|edital)\b`,
    String.raw`\bconcurso\s+(?:escolhido|selecionado)\b`,
    String.raw`\bcargo\s+de\s+[a-záéíóúâêôãõç]`,
    String.raw`\bpara\s+(?:o|a)\s+cargo\b`,
    String.raw`\bedital\b`,
    String.raw`\bbanca\b`,
  ].join("|"),
  "i"
);

// Termos do concurso escolhido que também não podem aparecer (siglas como
// IBGE/CRF-MG e o nome do órgão/cargo antes do travessão, ex.:
// "Prefeitura de Ubaí", "Analista de Sistemas"). Só para a conferência —
// o nome do concurso nunca entra no prompt do roteiro.
function examNameBannedTerms(examName: string | null): string[] {
  if (!examName) return [];
  const terms = new Set<string>();
  for (const m of examName.matchAll(/\b[A-ZÁÉÍÓÚ]{2,}(?:-[A-Z]{2})?\b/g)) terms.add(m[0]);
  const head = (examName.split(/\s+[—–-]\s+/)[0] ?? "").trim();
  if (head.length >= 4 && !/^(concurso|prova)\b/i.test(head)) terms.add(head);
  return [...terms];
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function mentionsSpecificExam(text: string, examName: string | null = null): boolean {
  if (SPECIFIC_EXAM_RE.test(text)) return true;
  return examNameBannedTerms(examName).some(term =>
    new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(term)}(?![\\p{L}\\p{N}])`, "iu").test(text)
  );
}

function voiceScriptNeedsRewrite(script: string, examName: string | null = null): boolean {
  return STUDENT_NAME_RE.test(script)
    || GREETING_OPENING_RE.test(script.trim())
    || mentionsSpecificExam(script, examName);
}

function voiceTitleNeedsRewrite(title: string, examName: string | null = null): boolean {
  return STUDENT_NAME_RE.test(title) || mentionsSpecificExam(title, examName);
}

function voiceRowNeedsRewrite(
  row: typeof schema.voiceLessons.$inferSelect,
  examName: string | null = null
): boolean {
  return voiceScriptNeedsRewrite(row.script, examName) || voiceTitleNeedsRewrite(row.title, examName);
}

// Última rede de segurança, aplicada só se o modelo insistir no nome ou no
// cumprimento depois da segunda tentativa: remove a frase de cumprimento da
// abertura e os vocativos com o nome; um nome restante (personagem de
// exemplo) vira um nome genérico para a frase continuar fazendo sentido.
function stripStudentNameFromScript(script: string): string {
  let out = script.trim();
  for (let i = 0; i < 3 && GREETING_OPENING_RE.test(out); i++) {
    const firstParagraph = out.split(/\n\s*\n/)[0] ?? "";
    if (firstParagraph.length < 80 && GREETING_OPENING_RE.test(firstParagraph.trim())) {
      // Cumprimento como parágrafo curto solto (com ou sem pontuação).
      out = out.slice(firstParagraph.length).trim();
    } else {
      out = out.replace(/^\s*(olá|oi|e aí|bem-vindo|bem-vinda|bem vindo|bem vinda|fala|hey)\b[^.!?\n]*[.!?]\s*/i, "").trim();
    }
  }
  out = out
    .replace(/\b(olá|oi|e aí|bem-vindo|bem-vinda|fala|hey)[^.!?\n]*\bMarcos\b[^.!?\n]*[.!?]\s*/gi, "")
    .replace(/,\s*Marcos\s*,/gi, ",")
    .replace(/,\s*Marcos(?=\s*[.!?])/gi, "")
    .replace(/(^|[.!?]\s+)Marcos\s*,\s*/g, "$1")
    .replace(/\bMarcos\b/g, "Carlos")
    .replace(/\bmarcos\b/g, "Carlos");
  return out.trim();
}

// Última rede de segurança para concurso específico, no mesmo padrão da
// limpeza do nome: se o modelo insistir depois da segunda tentativa, as
// frases que mencionam concurso/órgão/cargo/banca/edital saem do roteiro
// antes de salvar e narrar — a aula continua só com a matéria.
function stripSpecificExamMentions(script: string, examName: string | null = null): string {
  return script
    .split(/\n\s*\n/)
    .map(paragraph =>
      paragraph
        .split(/(?<=[.!?])\s+/)
        .filter(sentence => !mentionsSpecificExam(sentence, examName))
        .join(" ")
        .trim()
    )
    .filter(Boolean)
    .join("\n\n")
    .trim();
}

function cleanVoiceScript(script: string, examName: string | null = null): string {
  let out = stripStudentNameFromScript(script);
  if (mentionsSpecificExam(out, examName)) out = stripSpecificExamMentions(out, examName);
  return stripStudentNameFromScript(out);
}

// Título da aula em voz também fala só da matéria: remove o trecho amarrado
// a concurso ("Porcentagem e frações no Censo Agro" vira "Porcentagem e
// frações"); se ainda sobrar menção, volta ao tema limpo e, em último
// caso, a um título genérico da matéria.
const TITLE_EXAM_PHRASES = [
  "Censo Agropecuário", "Censo Agro", "IBGE", "INSS", "ENEM",
  "recenseadores", "recenseadoras", "recenseador", "recenseadora",
  "agente censitário", "agentes censitários",
];

function cleanVoiceTitle(
  title: string,
  topic: string,
  subject: string,
  examName: string | null = null
): string {
  const phrases = [...TITLE_EXAM_PHRASES, ...examNameBannedTerms(examName)]
    .sort((a, b) => b.length - a.length);
  const clean = (text: string): string => {
    let out = stripStudentNameFromScript(text);
    for (const phrase of phrases) {
      const escaped = escapeRegExp(phrase);
      out = out
        .replace(new RegExp(`\\s+(?:no|na|nos|nas|para o|para a|para os|para as|do|da|dos|das|de|em|ao|à)\\s+${escaped}\\b[^,;:]*`, "gi"), "")
        .replace(new RegExp(`\\b${escaped}\\b`, "gi"), "");
    }
    return out
      .replace(/\s{2,}/g, " ")
      .replace(/\s+([,;:])/g, "$1")
      .replace(/^[\s,;:·—–-]+/g, "")
      .replace(/[\s,;:·—–-]+$/g, "")
      .trim();
  };
  const fromTitle = clean(title);
  if (fromTitle.length >= 5 && !voiceTitleNeedsRewrite(fromTitle, examName)) return fromTitle;
  const fromTopic = clean(topic);
  if (fromTopic.length >= 5 && !voiceTitleNeedsRewrite(fromTopic, examName)) return fromTopic;
  const cleanSubject = clean(subject);
  return cleanSubject && !voiceTitleNeedsRewrite(cleanSubject, examName)
    ? `Aula de ${cleanSubject}`
    : "Aula de estudos";
}

const VOICE_SEEDS: { lessonKey: string; subject: string; topic: string }[] = [
  { lessonKey: "pt-1", subject: "Português", topic: "Interpretação de texto: ideia central e inferência" },
  { lessonKey: "mt-1", subject: "Matemática", topic: "Porcentagem e frações" },
  { lessonKey: "lg-1", subject: "Raciocínio Lógico", topic: "Proposições e conectivos lógicos" },
  { lessonKey: "inf-1", subject: "Informática", topic: "Sistemas operacionais e arquivos" },
  { lessonKey: "dc-1", subject: "Direito Constitucional", topic: "Direitos e garantias fundamentais (art. 5º da CF)" },
  { lessonKey: "da-1", subject: "Direito Administrativo", topic: "Atos administrativos: requisitos, atributos e extinção" },
];

function base64ToBytes(base64: string): Uint8Array {
  const chunks: Uint8Array[] = [];
  const SLICE = 1 << 18;
  for (let i = 0; i < base64.length; i += SLICE) {
    const binary = atob(base64.slice(i, i + SLICE));
    const bytes = new Uint8Array(binary.length);
    for (let j = 0; j < binary.length; j++) bytes[j] = binary.charCodeAt(j);
    chunks.push(bytes);
  }
  const total = chunks.reduce((sum, c) => sum + c.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { out.set(chunk, offset); offset += chunk.length; }
  return out;
}

async function voiceLessonToOut(ctx: Ctx, row: typeof schema.voiceLessons.$inferSelect): Promise<VoiceLessonOut> {
  return {
    id: row.id,
    lessonKey: row.lessonKey,
    subject: row.subject,
    topic: row.topic,
    title: row.title || row.topic,
    script: row.script,
    audioUrl: row.audioBlobKey ? await ctx.blobs.getUrl(row.audioBlobKey) : null,
    durationSeconds: row.durationSeconds,
    status: row.status,
    message: row.message,
    listened: row.listened === 1,
    createdAt: row.createdAt.toISOString(),
  };
}

async function listVoiceLessonsOut(ctx: Ctx): Promise<{ lessons: VoiceLessonOut[] }> {
  const db = ctx.db<typeof schema>();
  const rows = await db.select().from(schema.voiceLessons).orderBy(asc(schema.voiceLessons.createdAt));
  // Trabalho cuja tarefa morreu (falhou ou terminou sem salvar o áudio)
  // vira erro com "tentar de novo", em vez de ficar "gerando" para sempre.
  for (const row of rows) {
    if (row.status === "generating" && row.taskId && Date.now() - row.updatedAt.getTime() > 3 * 60 * 1000) {
      try {
        const st = await ctx.agent.status(row.taskId);
        if (st.status === "failed" || st.status === "completed" || st.status === "not_found") {
          const message = "A geração em segundo plano parou antes de terminar. Toque em tentar de novo.";
          await db.update(schema.voiceLessons)
            .set({ status: "error", message, updatedAt: new Date() })
            .where(eq(schema.voiceLessons.id, row.id));
          row.status = "error";
          row.message = message;
        }
      } catch { /* checagem oportunista: a geração pode seguir rodando */ }
    }
  }
  const lessons: VoiceLessonOut[] = [];
  for (const row of rows) lessons.push(await voiceLessonToOut(ctx, row));
  return { lessons };
}

async function spawnVoiceLessonTask(ctx: Ctx, id: string, token: string): Promise<boolean> {
  const spawn = await ctx.agent.spawnTask(
    `Tarefa em segundo plano do espaço Estudos para Concursos: narrar uma aula em voz para o aluno, com a mesma qualidade de fala do espaço Podcasts. Faça SOMENTE isto, nesta ordem:\n` +
    `1. Chame a ação prepareVoiceLesson com o argumento {"id": "${id}", "token": "${token}"}. Ela devolve o roteiro pronto no campo ttsScript (já com o rótulo do narrador em cada parágrafo) e o título da aula.\n` +
    `2. Salve o conteúdo de ttsScript EXATAMENTE como veio, sem alterar nenhuma palavra, num arquivo de texto temporário (por exemplo /tmp/aula-voz-${id}.txt).\n` +
    `3. Sintetize o áudio com a ferramenta de fala do Muse, usando a mesma voz neural do podcast: /opt/hatch/bin/tts synthesize-script --script /tmp/aula-voz-${id}.txt --speaker Muse=avocado_v2:MAI_01 --language pt_BR --output /tmp/aula-voz-${id}.mp3\n` +
    `4. Chame a ação saveVoiceLessonAudio com {"id": "${id}", "token": "${token}", "audio": {"$file": "/tmp/aula-voz-${id}.mp3"}, "durationSeconds": <duração em segundos que a ferramenta de fala retornou, arredondada>}.\n` +
    `Se qualquer passo falhar, tente esse passo mais uma vez; se ainda assim falhar, chame a ação failVoiceLesson com {"id": "${id}", "token": "${token}", "message": "<resumo curto do erro>"} e encerre. Não pesquise nada, não envie mensagens e não chame nenhuma outra ação.`,
    { expectsAction: "saveVoiceLessonAudio", dedupeKey: `voice-lesson-${id}-${token}` }
  );
  const db = ctx.db<typeof schema>();
  if (!spawn.ok) {
    await db.update(schema.voiceLessons)
      .set({ status: "error", message: "Não consegui iniciar a geração em segundo plano. Toque em tentar de novo.", updatedAt: new Date() })
      .where(eq(schema.voiceLessons.id, id));
    return false;
  }
  await db.update(schema.voiceLessons)
    .set({ taskId: spawn.taskId, updatedAt: new Date() })
    .where(eq(schema.voiceLessons.id, id));
  return true;
}

async function startVoiceLessonGeneration(ctx: Ctx, row: typeof schema.voiceLessons.$inferSelect): Promise<void> {
  const db = ctx.db<typeof schema>();
  const token = `${Date.now().toString(36)}-${Math.floor(Math.random() * 1e9).toString(36)}`;
  await db.update(schema.voiceLessons)
    .set({ status: "generating", message: "", token, taskId: "", updatedAt: new Date() })
    .where(eq(schema.voiceLessons.id, row.id));
  await spawnVoiceLessonTask(ctx, row.id, token);
}

// Reinicia uma aula em voz fora das regras (cumprimento/nome ou menção a
// concurso específico): limpa roteiro/transcrição antigos na hora — a
// menção some da tela —, volta o título ao tema limpo (só a matéria) e
// gera roteiro e áudio novos em segundo plano. O áudio antigo, a duração
// e o selo OUVIDA ficam até o áudio novo substituir o arquivo; o token
// novo torna qualquer trabalho antigo inofensivo.
async function restartVoiceLesson(
  ctx: Ctx,
  row: typeof schema.voiceLessons.$inferSelect,
  examName: string | null = null
): Promise<void> {
  const db = ctx.db<typeof schema>();
  const title = cleanVoiceTitle(row.topic, row.topic, row.subject, examName);
  await db.update(schema.voiceLessons)
    .set({ script: "", title, status: "generating", message: "", updatedAt: new Date() })
    .where(eq(schema.voiceLessons.id, row.id));
  await startVoiceLessonGeneration(ctx, { ...row, script: "", title });
}

// Regeneração das aulas em voz já existentes que estão fora das regras
// (cumprimento/nome ou menção a concurso específico no roteiro ou no
// título): cada uma é reiniciada em segundo plano, substituindo título,
// roteiro, transcrição e áudio e preservando o selo OUVIDA. Idempotente:
// aula já dentro das regras não é tocada, e aula já regenerando nelas
// (roteiro vazio/limpo, trabalho recente) não é reiniciada — gerando com
// roteiro antigo fora das regras é reiniciada, pois o token novo torna o
// trabalho antigo inofensivo. As seis pré-geradas são garantidas (se
// alguma tiver sido apagada, volta já no formato certo) e as que ainda
// não ficaram prontas são (re)iniciadas.
async function regenerateVoiceLessons(
  ctx: Ctx
): Promise<{ started: number; checked: number; total: number }> {
  const db = ctx.db<typeof schema>();
  const sel = await getSelection(ctx);
  const examName = sel?.examName ?? null;
  for (const seed of VOICE_SEEDS) {
    const rows = await db.select().from(schema.voiceLessons).where(eq(schema.voiceLessons.lessonKey, seed.lessonKey));
    if (!rows[0]) {
      const now = new Date();
      await db.insert(schema.voiceLessons).values({
        id: `voz-${seed.lessonKey}`, lessonKey: seed.lessonKey,
        subject: seed.subject, topic: seed.topic, title: seed.topic,
        status: "generating", createdAt: now, updatedAt: now,
      }).onConflictDoNothing();
    }
  }
  const seedKeys = new Set(VOICE_SEEDS.map(s => s.lessonKey));
  const rows = await db.select().from(schema.voiceLessons).orderBy(asc(schema.voiceLessons.createdAt));
  let started = 0;
  for (const row of rows) {
    const needsRewrite = voiceRowNeedsRewrite(row, examName);
    const seedNotReady = seedKeys.has(row.lessonKey) && row.status !== "ready";
    if (!needsRewrite && !seedNotReady) continue;
    const recentlyGenerating = row.status === "generating" && !!row.taskId
      && Date.now() - row.updatedAt.getTime() < 40 * 60 * 1000;
    if (recentlyGenerating && !needsRewrite) continue;
    if (needsRewrite) {
      await restartVoiceLesson(ctx, row, examName);
    } else {
      await startVoiceLessonGeneration(ctx, row);
    }
    started++;
  }
  ctx.invalidateQueries();
  return { started, checked: rows.length, total: rows.length };
}

export const Actions = {
  getBootstrap: defineAction({
    description: "Retorna chat, progresso de lições, flashcards, histórico de simulados, simulado em andamento e o concurso escolhido com seu pacote prático.",
    request: z.object({}),
    response: z.object({
      messages: z.array(z.object({ id: z.number(), role: z.string(), content: z.string(), created_at: z.string() })),
      lessons: z.array(z.object({ lesson_id: z.string(), completed: z.number() })),
      flashcards: z.array(z.object({ card_id: z.string(), status: z.string() })),
      attempts: z.array(z.object({ id: z.number(), total: z.number(), correct: z.number(), score_pct: z.number(), breakdown_json: z.string(), weak_topics_json: z.string(), evaluation: z.string(), created_at: z.string() })),
      sim_session: z.string().nullable(),
      exam: z.object({ exam_id: z.string(), exam_name: z.string(), custom: z.number(), subjects_json: z.string(), pack_json: z.string() }).nullable(),
      ui_nav: z.string().nullable(),
    }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const [msgs, lessons, cards, attempts, sessionRows, examRows, uiRows] = await Promise.all([
        db.select().from(schema.chatMessages).orderBy(asc(schema.chatMessages.id)).limit(200),
        db.select().from(schema.lessonProgress),
        db.select().from(schema.flashcardProgress),
        db.select().from(schema.simuladoAttempts).orderBy(desc(schema.simuladoAttempts.id)).limit(20),
        db.select().from(schema.simuladoSession),
        db.select().from(schema.examSelection),
        db.select().from(schema.uiState),
      ]);
      const sessionRow = sessionRows.find(r => r.id === 1);
      const examRow = examRows.find(r => r.id === 1);
      const uiRow = uiRows.find(r => r.id === 1);
      return {
        messages: msgs.map(m => ({ id: m.id, role: m.role, content: m.content, created_at: m.createdAt.toISOString() })),
        lessons: lessons.map(l => ({ lesson_id: l.lessonId, completed: l.completed })),
        flashcards: cards.map(c => ({ card_id: c.cardId, status: c.status })),
        attempts: attempts.map(a => ({ id: a.id, total: a.total, correct: a.correct, score_pct: a.scorePct, breakdown_json: a.breakdownJson, weak_topics_json: a.weakTopicsJson, evaluation: a.evaluation, created_at: a.createdAt.toISOString() })),
        sim_session: sessionRow && sessionRow.sessionJson ? sessionRow.sessionJson : null,
        exam: examRow ? { exam_id: examRow.examId, exam_name: examRow.examName, custom: examRow.custom, subjects_json: examRow.subjectsJson, pack_json: examRow.packJson } : null,
        ui_nav: uiRow && uiRow.navJson ? uiRow.navJson : null,
      };
    },
  }),

  selectExam: defineAction({
    description: "Salva qual concurso o aluno está estudando (do catálogo ou personalizado) e indica se o pacote prático dele ainda precisa ser gerado.",
    request: z.object({
      examId: z.string().min(1).max(80),
      examName: z.string().trim().min(3).max(160),
      custom: z.boolean(),
      subjects: z.array(subjectEnum).max(8),
    }),
    response: z.object({ ok: z.literal(true), needs_pack: z.boolean() }),
    async handler(ctx, args): Promise<{ ok: true; needs_pack: boolean }> {
      const db = ctx.db<typeof schema>();
      const existing = await db.select().from(schema.examSelection);
      const found = existing.find(r => r.id === 1);
      const sameExam = found && found.examId === args.examId && found.examName === args.examName;
      const packJson = sameExam ? found.packJson : "";
      const subjectsJson = JSON.stringify(args.subjects.length ? args.subjects : parseSubjects(found?.subjectsJson ?? "[]"));
      if (found) {
        await db.update(schema.examSelection)
          .set({ examId: args.examId, examName: args.examName, custom: args.custom ? 1 : 0, subjectsJson: sameExam ? found.subjectsJson : subjectsJson, packJson, updatedAt: new Date() })
          .where(eq(schema.examSelection.id, 1));
      } else {
        await db.insert(schema.examSelection).values({ id: 1, examId: args.examId, examName: args.examName, custom: args.custom ? 1 : 0, subjectsJson, packJson });
      }
      ctx.invalidateQueries();
      return { ok: true as const, needs_pack: !packJson };
    },
  }),

  clearExam: defineAction({
    description: "Remove o concurso escolhido, voltando o espaço ao modo geral de concursos.",
    request: z.object({}),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx): Promise<{ ok: true }> {
      const db = ctx.db<typeof schema>();
      await db.delete(schema.examSelection);
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),

  generateExamPack: defineAction({
    description: "Gera automaticamente o pacote prático do concurso escolhido: visão geral, tópicos e lições/flashcards de Conhecimentos Específicos, salvos no servidor.",
    request: z.object({ specificsFocus: z.string().max(500).default("") }),
    response: examPack,
    async handler(ctx, args): Promise<ExamPack> {
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.examSelection);
      const sel = rows.find(r => r.id === 1);
      if (!sel) throw new Error("Escolhe um concurso primeiro, na aba Concurso.");
      if (sel.examId === "ibge-recenseador") {
        await db.update(schema.examSelection)
          .set({ packJson: JSON.stringify(IBGE_PACK), subjectsJson: JSON.stringify(IBGE_PACK.subjects), updatedAt: new Date() })
          .where(eq(schema.examSelection.id, 1));
        ctx.invalidateQueries();
        return IBGE_PACK;
      }
      const focus = args.specificsFocus.trim();
      const out = await ctx.inference.complete(
        `Monte o pacote prático de estudos para o concurso "${sel.examName}".${focus ? `\nFoco dos Conhecimentos Específicos deste cargo: ${focus}.` : ""}\n\nEntregue:\n1) overview: texto de 2 a 4 parágrafos curtos (em Markdown simples, sem título) explicando o que cai neste concurso, quais matérias merecem prioridade e como estudar — sem inventar datas de edital, salários, vagas ou banca que não sejam amplamente conhecidos; se a banca for amplamente conhecida pelo histórico do órgão, pode mencioná-la como referência histórica, deixando claro que o edital vigente é o que vale.\n2) specificTopics: de 6 a 10 tópicos curtos dos Conhecimentos Específicos deste cargo (a legislação e os temas centrais da função).\n3) subjects: as matérias deste concurso dentre os ids: ${SUBJECT_IDS.join(", ")} — inclua sempre "especificos" e apenas matérias que realmente caem neste tipo de prova.\n4) lessons: exatamente 3 lições completas de Conhecimentos Específicos sobre os tópicos mais cobrados, cada uma com título, tempo estimado (minutes), corpo (body: de 5 a 8 blocos CURTOS — parágrafos de no máximo 3 frases com exemplos práticos da função, subtítulos "## " separando subtemas, **negrito** nos termos-chave e listas "- " para enumerações; nunca parágrafos longos com muitos fatos encadeados), pontos-chave (keyPoints: 3) e 3 questões de múltipla escolha DIFÍCEIS no padrão de prova de concurso (q, options com 4 alternativas, answer = índice da correta, explain curta, topic): enunciado de aplicação/análise do conteúdo da lição e as 3 alternativas erradas PLAUSÍVEIS e do mesmo assunto — conceito vizinho confundível, afirmação parcialmente verdadeira com um detalhe trocado (condição, exceção, prazo, agente), relação invertida — nunca alternativa absurda, genérica ou fora do tema que se elimine sem dominar a lição; todas as alternativas com tamanho e estilo parecidos.\n5) flashcards: exatamente 8 cards de Conhecimentos Específicos (front = pergunta curta, back = resposta direta e memorável).\n\nRegras: conteúdo correto e verificável (legislação vigente: CF/88, Lei 14.133/2021, Lei 8.429/92 com a redação da Lei 14.230/2021, e a legislação específica do cargo); questões com UMA única alternativa correta e distratores plausíveis; varie a posição da alternativa correta; confira contas e artigos de lei duas vezes.`,
        { system: tutorSystem(sel.examName), schema: examPack, timeout_secs: 240 }
      );
      const keptSubjects = parseSubjects(sel.subjectsJson);
      const subjects = keptSubjects.length ? keptSubjects : out.subjects;
      const pack: ExamPack = { ...out, subjects };
      await db.update(schema.examSelection)
        .set({ packJson: JSON.stringify(pack), subjectsJson: JSON.stringify(subjects), updatedAt: new Date() })
        .where(eq(schema.examSelection.id, 1));
      ctx.invalidateQueries();
      return pack;
    },
  }),

  saveSimSession: defineAction({
    description: "Salva (ou apaga, com session nula) o simulado em andamento no servidor, para ele sobreviver a sair do espaço.",
    request: z.object({ session: z.string().max(2_000_000).nullable() }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      const db = ctx.db<typeof schema>();
      if (args.session !== null) {
        let parsed: unknown;
        try { parsed = JSON.parse(args.session); } catch { throw new Error("Sessão do simulado inválida."); }
        const o = parsed as { quiz?: unknown; idx?: unknown } | null;
        if (!o || typeof o !== "object" || !Array.isArray(o.quiz) || o.quiz.length === 0 || typeof o.idx !== "number") {
          throw new Error("Sessão do simulado inválida.");
        }
      }
      const existing = await db.select().from(schema.simuladoSession);
      const found = existing.find(r => r.id === 1);
      if (args.session === null) {
        if (found) await db.delete(schema.simuladoSession).where(eq(schema.simuladoSession.id, 1));
      } else if (found) {
        await db.update(schema.simuladoSession).set({ sessionJson: args.session, updatedAt: new Date() }).where(eq(schema.simuladoSession.id, 1));
      } else {
        await db.insert(schema.simuladoSession).values({ id: 1, sessionJson: args.session });
      }
      return { ok: true as const };
    },
  }),

  saveUiNav: defineAction({
    description: "Salva no servidor onde o aluno está no espaço (aba, aula aberta e rolagem), para recarregar a página ou o WebView limpar o armazenamento do aparelho nunca jogar a tela de volta para o Início no meio das questões.",
    request: z.object({ nav: z.string().min(2).max(2000) }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      let parsed: unknown;
      try { parsed = JSON.parse(args.nav); } catch { throw new Error("Lugar salvo inválido."); }
      const o = parsed as { tab?: unknown; savedAt?: unknown } | null;
      if (!o || typeof o !== "object" || typeof o.tab !== "string" || typeof o.savedAt !== "number") {
        throw new Error("Lugar salvo inválido.");
      }
      const db = ctx.db<typeof schema>();
      const existing = await db.select().from(schema.uiState);
      const found = existing.find(r => r.id === 1);
      // Nunca deixa uma gravação atrasada (debounce de uma tela antiga)
      // sobrescrever um lugar mais novo já salvo.
      if (found && found.navJson) {
        try {
          const cur = JSON.parse(found.navJson) as { savedAt?: unknown };
          if (typeof cur.savedAt === "number" && cur.savedAt > o.savedAt) return { ok: true as const };
        } catch { /* salvo ilegível: sobrescreve */ }
      }
      if (found) {
        await db.update(schema.uiState).set({ navJson: args.nav, updatedAt: new Date() }).where(eq(schema.uiState.id, 1));
      } else {
        await db.insert(schema.uiState).values({ id: 1, navJson: args.nav });
      }
      return { ok: true as const };
    },
  }),

  sendChat: defineAction({
    description: "Envia uma pergunta ao tutor de concursos e salva a conversa.",
    request: z.object({ text: z.string().trim().min(1).max(4000) }),
    response: z.object({ reply: z.string() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const sel = await getSelection(ctx);
      await db.insert(schema.chatMessages).values({ role: "user", content: args.text });
      const history = await db.select().from(schema.chatMessages).orderBy(desc(schema.chatMessages.id)).limit(12);
      const convo = history.reverse().map(m => `${m.role === "user" ? "Aluno" : "Tutor"}: ${m.content}`).join("\n\n");
      let reply = "";
      try {
        reply = await ctx.inference.complete(
          `Conversa até aqui:\n\n${convo}\n\nResponda à última pergunta do aluno como tutor, continuando a conversa de forma natural.`,
          { system: tutorSystem(sel?.examName ?? null), schema: z.string(), timeout_secs: 60 }
        );
      } catch {
        reply = "Não consegui responder agora — tenta de novo em alguns segundos. Enquanto isso, revisa o tópico nas trilhas da aba Matérias: é lá que está o conteúdo organizado por matéria.";
      }
      if (!reply || !reply.trim()) reply = "Boa pergunta! Esse tema está detalhado nas trilhas da aba Matérias. Quer que eu explique com um exemplo de questão de prova?";
      await db.insert(schema.chatMessages).values({ role: "assistant", content: reply.trim() });
      ctx.invalidateQueries();
      return { reply: reply.trim() };
    },
  }),

  askQuestion: defineAction({
    description: "Responde uma dúvida do aluno sobre uma questão específica do simulado, com o contexto da questão.",
    request: z.object({
      question: z.string().trim().min(1).max(2000),
      options: z.array(z.string().max(600)).min(2).max(8),
      answer: z.number().int().min(0).max(7),
      explanation: z.string().max(2000),
      topic: z.string().max(160),
      subject: z.string().max(80),
      userAnswer: z.number().int().min(-1).max(7),
      text: z.string().trim().min(1).max(2000),
      history: z.array(z.object({ role: z.string().max(20), content: z.string().max(2000) })).max(12),
    }),
    response: z.object({ reply: z.string() }),
    async handler(ctx, args) {
      const sel = await getSelection(ctx);
      const letters = ["A", "B", "C", "D", "E", "F", "G", "H"];
      const optionsText = args.options.map((op, i) => `${letters[i]}) ${op}`).join("\n");
      const correctText = `${letters[args.answer]}) ${args.options[args.answer] ?? ""}`;
      const userText = args.userAnswer >= 0 ? `${letters[args.userAnswer]}) ${args.options[args.userAnswer] ?? ""}` : "ainda não respondeu";
      const historyText = args.history.length
        ? args.history.map(m => `${m.role === "user" ? "Aluno" : "Tutor"}: ${m.content}`).join("\n\n")
        : "(primeira dúvida sobre esta questão)";
      let reply = "";
      try {
        reply = await ctx.inference.complete(
          `O aluno está fazendo um simulado e quer tirar uma dúvida sobre ESTA questão específica. Responda focado nela, sem mudar de assunto.\n\nMatéria: ${args.subject}\nTópico: ${args.topic}\n\nQuestão: ${args.question}\n\nAlternativas:\n${optionsText}\n\nResposta correta: ${correctText}\nExplicação oficial da questão: ${args.explanation}\nO aluno marcou: ${userText}\n\nConversa até aqui sobre esta questão:\n${historyText}\n\nNova dúvida do aluno: ${args.text}\n\nResponda como tutor: explique com clareza, use um exemplo prático quando ajudar, e se a dúvida for sobre uma alternativa errada, mostre por que ela não serve. Formate a resposta em Markdown simples: use **negrito** para os termos-chave e para a resposta correta, *itálico* para observações secundárias, títulos curtos com ## apenas se a resposta for longa, e listas com "- " quando enumerar pontos. Não exagere na formatação.`,
          { system: tutorSystem(sel?.examName ?? null), schema: z.string(), timeout_secs: 60 }
        );
      } catch {
        reply = `Vamos por partes: a resposta correta é **${correctText}**. ${args.explanation} Se quiser, me pergunta de novo apontando exatamente qual alternativa te confundiu que eu destrincho ela.`;
      }
      if (!reply || !reply.trim()) reply = `A resposta correta é **${correctText}**. ${args.explanation}`;
      return { reply: reply.trim() };
    },
  }),

  askLesson: defineAction({
    description: "Chat dentro de uma aula: responde pedidos do aluno (mais questões, exemplos, outra explicação, resumo, macetes) com o conteúdo daquela aula como contexto.",
    request: z.object({
      title: z.string().trim().min(1).max(200),
      body: z.array(z.string().max(8000)).min(1).max(40),
      keyPoints: z.array(z.string().max(600)).max(12),
      text: z.string().trim().min(1).max(2000),
      history: z.array(z.object({ role: z.string().max(20), content: z.string().max(3000) })).max(12),
    }),
    response: z.object({ reply: z.string() }),
    async handler(ctx, args) {
      const sel = await getSelection(ctx);
      const lessonText = args.body.join("\n\n").slice(0, 9000);
      const historyText = args.history.length
        ? args.history.map(m => `${m.role === "user" ? "Aluno" : "Tutor"}: ${m.content}`).join("\n\n")
        : "(primeira mensagem neste chat da aula)";
      let reply = "";
      try {
        reply = await ctx.inference.complete(
          `O aluno está estudando a aula "${args.title}" e abriu o chat DENTRO dela. Responda ao pedido dele usando SOMENTE o conteúdo desta aula como base (pode elaborar exemplos e analogias sobre os mesmos tópicos, sem mudar de assunto).\n\nConteúdo da aula:\n${lessonText}\n\nPontos-chave: ${args.keyPoints.join("; ") || "—"}\n\nConversa até aqui neste chat:\n${historyText}\n\nPedido do aluno: ${args.text}\n\nComo responder conforme o pedido:\n- Se pedir MAIS QUESTÕES: crie exatamente 3 questões novas de múltipla escolha sobre os tópicos da aula, numeradas (1, 2, 3), cada uma com 4 alternativas (A a D) e, ao final de cada questão, a linha "**Gabarito: X** — explicação curta". Questões inéditas e DIFÍCEIS, no padrão de banca: alternativas erradas plausíveis e do mesmo assunto (conceito vizinho confundível, afirmação parcialmente verdadeira com um detalhe trocado, erro típico de quem estudou pela metade), nunca absurdas ou fora do tema; uma única alternativa correta e a posição da correta variando.\n- Se pedir EXEMPLOS: dê exemplos práticos e concretos de cada tópico principal da aula, curtos e memoráveis.\n- Se pedir EXPLICAR DE OUTRA FORMA: reexplique o conteúdo com outras palavras, analogias do dia a dia e uma ordem diferente da aula, sem perder os fatos.\n- Se pedir RESUMO: resuma a aula em tópicos curtos, só o essencial para revisar.\n- Se pedir MACETES: liste macetes de memorização e as pegadinhas que as bancas fazem com este conteúdo.\n- Outro pedido: responda de forma didática e direta, sempre ancorado nesta aula.\n\nFormate em Markdown simples: **negrito** nos termos-chave e gabaritos, listas com "- " ao enumerar, títulos curtos com ## só se a resposta for longa. Português brasileiro.`,
          { system: tutorSystem(sel?.examName ?? null), schema: z.string(), timeout_secs: 90 }
        );
      } catch {
        reply = "Não consegui responder agora — tenta de novo em alguns segundos. Enquanto isso, revisa os pontos-chave da aula aqui em cima.";
      }
      if (!reply || !reply.trim()) reply = "Boa! Esse ponto está no corpo da aula aqui em cima. Quer que eu crie questões sobre ele ou explique de outra forma?";
      return { reply: reply.trim() };
    },
  }),

  recognizeSketch: defineAction({
    description: "Reconhece números, símbolos e traços desenhados à mão no rascunho de uma questão e devolve o conteúdo como texto limpo.",
    request: z.object({
      image: z.object({ dataBase64: z.string().min(1).max(10_000_000), mimeType: z.string().min(1).max(60) }),
    }),
    response: z.object({ text: z.string() }),
    async handler(ctx, args) {
      const mt = args.image.mimeType;
      if (mt !== "image/jpeg" && mt !== "image/png") throw new Error("Formato de imagem não suportado no rascunho.");
      let text = "";
      try {
        text = await ctx.inference.complete(
          `Transcreva fielmente o que está desenhado à mão nesta imagem: é o rascunho de cálculos de um aluno resolvendo uma questão de prova. Devolva APENAS o conteúdo transcrito, sem comentários, sem explicação e sem cercas de código. Regras: uma linha de saída para cada linha desenhada, na mesma ordem; use algarismos e os símbolos +, -, ×, ÷, =, ., , normalmente; fração desenhada vira a/b; um traço solto, risco ou sublinhado vira —; se algo estiver ilegível, omita esse trecho. Se não houver nada desenhado ou legível, devolva uma resposta vazia.`,
          {
            system: "Você é um reconhecedor preciso de escrita e desenho à mão (OCR de rascunho). Você só transcreve; nunca resolve o cálculo, nunca corrige o aluno e nunca acrescenta texto.",
            images: [{ dataBase64: args.image.dataBase64, mimeType: mt }],
            schema: z.string(),
            timeout_secs: 60,
          }
        );
      } catch {
        text = "";
      }
      return { text: (text ?? "").trim() };
    },
  }),

  saveSimulado: defineAction({
    description: "Salva o resultado de um simulado, avalia o progresso e posta a avaliação no chat.",
    request: z.object({
      total: z.number().int().min(1).max(100),
      correct: z.number().int().min(0).max(100),
      breakdown: z.record(z.string(), z.object({ total: z.number(), correct: z.number() })),
      weakTopics: z.array(z.string().max(120)).max(20),
      wrongDetails: z.array(z.string().max(500)).max(30),
    }),
    response: z.object({ evaluation: z.string(), score_pct: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const sel = await getSelection(ctx);
      const examLabel = sel ? ` para o concurso ${sel.examName}` : " de concursos públicos";
      const pct = Math.round((args.correct / args.total) * 100);
      const breakdownText = Object.entries(args.breakdown).map(([k, v]) => `${k}: ${v.correct}/${v.total}`).join("; ");
      let evaluation = "";
      try {
        evaluation = await ctx.inference.complete(
          `O aluno fez um simulado${examLabel}. Resultado: ${args.correct}/${args.total} (${pct}%). Desempenho por matéria: ${breakdownText}. Tópicos fracos: ${args.weakTopics.join(", ") || "nenhum"}. Questões erradas (resumo): ${args.wrongDetails.join(" | ") || "nenhuma"}. Escreva uma mensagem de tutor para o chat: comemore o que foi bem, aponte com precisão o que revisar (com o porquê), sugira os próximos 3 passos de estudo nas trilhas do app e termine com uma pergunta para continuar a conversa sobre a maior dúvida dele. Tom encorajador e concreto, em português, 3 a 5 parágrafos curtos.`,
          { system: tutorSystem(sel?.examName ?? null), schema: z.string(), timeout_secs: 60 }
        );
      } catch {
        evaluation = `Simulado concluído: ${args.correct} de ${args.total} questões (${pct}%). Por matéria: ${breakdownText}. ${args.weakTopics.length ? `Prioridade de revisão: ${args.weakTopics.join(", ")}. Volta nas trilhas desses tópicos, refaz as questões da lição e depois tenta outro simulado.` : "Ótimo desempenho geral! Mantém o ritmo e tenta um novo simulado para consolidar."} Me conta no chat qual questão te deixou mais em dúvida que a gente destrincha juntos.`;
      }
      if (!evaluation || !evaluation.trim()) evaluation = `Simulado concluído: ${args.correct}/${args.total} (${pct}%). Revisa os tópicos: ${args.weakTopics.join(", ") || "continua assim!"}.`;
      await db.insert(schema.simuladoAttempts).values({
        total: args.total, correct: args.correct, scorePct: pct,
        breakdownJson: JSON.stringify(args.breakdown), weakTopicsJson: JSON.stringify(args.weakTopics), evaluation: evaluation.trim(),
      });
      await db.insert(schema.chatMessages).values({ role: "assistant", content: `📊 **Resultado do seu simulado: ${args.correct}/${args.total} (${pct}%)**\n\n${evaluation.trim()}` });
      ctx.invalidateQueries();
      return { evaluation: evaluation.trim(), score_pct: pct };
    },
  }),

  startSimuladoGeneration: defineAction({
    description: "Inicia em segundo plano, no servidor, a geração de um simulado novo com questões inéditas no nível das provas do IBGE, sem repetir nenhuma questão de simulados anteriores nem das lições. A geração continua mesmo se o aluno sair da tela, trocar de aba ou fechar o espaço; o andamento e o simulado pronto aparecem em simuladoGenerationStatus.",
    request: z.object({
      count: z.number().int().min(5).max(30),
      subjects: z.array(subjectEnum).min(1).max(8),
      // Questões que o aluno já conhece (banco das lições + simulado atual):
      // entram no histórico anti-repetição do servidor. O teto é alto de
      // propósito — o teto antigo (80) era menor que o banco e derrubava
      // toda geração na validação.
      avoid: z.array(z.object({ q: z.string().max(700), subject: z.string().max(40).default(""), topic: z.string().max(80).default("") })).max(300).default([]),
    }),
    response: simGenStatusOut,
    async handler(ctx, args): Promise<SimGenStatus> {
      const current = await getSimGenJob(ctx);
      // Já gerando (e não é um trabalho velho travado): não duplica nem
      // reinicia — sair e voltar para a tela nunca recomeça a geração.
      if (current && current.status === "running" && Date.now() - current.startedAt.getTime() < 25 * 60 * 1000) {
        return simGenStatus(ctx);
      }
      // Simulado pronto ainda não adotado pela tela: não descarta.
      if (current && current.status === "done" && current.questionsJson) {
        return simGenStatus(ctx);
      }
      const db = ctx.db<typeof schema>();
      // Histórico anti-repetição: banco das lições (avoid) + as questões do
      // simulado em andamento/finalizado que está salvo no servidor.
      const known: { q: string; subject?: string; topic?: string }[] = args.avoid.map(a => ({ q: a.q, subject: a.subject, topic: a.topic }));
      try {
        const sessionRows = await db.select().from(schema.simuladoSession);
        const row = sessionRows.find(r => r.id === 1);
        if (row && row.sessionJson) {
          const parsed = JSON.parse(row.sessionJson) as { quiz?: unknown };
          if (Array.isArray(parsed.quiz)) {
            for (const item of parsed.quiz) {
              const o = item as { q?: unknown; subject?: unknown; topic?: unknown } | null;
              if (o && typeof o.q === "string") {
                known.push({ q: o.q, subject: typeof o.subject === "string" ? o.subject : "", topic: typeof o.topic === "string" ? o.topic : "" });
              }
            }
          }
        }
      } catch { /* sessão ilegível: o avoid da tela já cobre o essencial */ }
      await recordUsedSimQuestions(ctx, known);
      const now = new Date();
      const token = `${now.getTime().toString(36)}-${Math.floor(Math.random() * 1e9).toString(36)}`;
      await saveSimGenJob(ctx, {
        status: "running", token, taskId: "", message: "",
        configJson: JSON.stringify({ count: args.count, subjects: [...new Set(args.subjects)] }),
        questionsJson: "", startedAt: now,
      });
      const spawn = await ctx.agent.spawnTask(
        `Tarefa em segundo plano do espaço Estudos para Concursos: gerar um simulado novo para o aluno. Faça SOMENTE isto, nesta ordem:\n1. Chame a ação generateSimuladoStep com o argumento {"token": "${token}"}.\n2. Se a chamada falhar, chame a mesma ação mais uma vez, com o mesmo argumento.\n3. Encerre a tarefa depois disso, tenha dado certo ou não.\nNão pesquise nada, não leia arquivos, não envie mensagens e não chame nenhuma outra ação.`,
        { expectsAction: "generateSimuladoStep", dedupeKey: `simulado-gen-${token}` }
      );
      if (!spawn.ok) {
        await saveSimGenJob(ctx, { status: "error", message: "Não consegui iniciar a geração em segundo plano. Toque em tentar de novo." });
        return simGenStatus(ctx);
      }
      await saveSimGenJob(ctx, { taskId: spawn.taskId });
      return simGenStatus(ctx);
    },
  }),

  simuladoGenerationStatus: defineAction({
    description: "Retorna o andamento da geração do simulado novo em segundo plano: gerando, pronto (com as questões inéditas) ou erro com caminho para tentar de novo.",
    request: z.object({}),
    response: simGenStatusOut,
    async handler(ctx): Promise<SimGenStatus> {
      return simGenStatus(ctx);
    },
  }),

  generateSimuladoStep: defineAction({
    description: "Passo da geração do simulado novo em segundo plano (chamado pela tarefa do agente): gera as questões inéditas no nível das provas do IBGE, registra todas no histórico anti-repetição e guarda o simulado pronto para a tela adotar. Idempotente pelo token do trabalho.",
    request: z.object({ token: z.string().min(1).max(80) }),
    response: z.object({ ok: z.boolean(), status: z.string(), generated: z.number() }),
    async handler(ctx, args): Promise<{ ok: boolean; status: string; generated: number }> {
      const job = await getSimGenJob(ctx);
      if (!job || job.token !== args.token) return { ok: false, status: "stale", generated: 0 };
      if (job.status === "done") return { ok: true, status: "done", generated: 0 };
      if (job.status !== "running") return { ok: false, status: job.status, generated: 0 };
      let cfg: { count: number; subjects: SubjectId[] };
      try {
        cfg = z.object({ count: z.number().int().min(5).max(30), subjects: z.array(subjectEnum).min(1).max(8) })
          .parse(JSON.parse(job.configJson) as unknown);
      } catch {
        await saveSimGenJob(ctx, { status: "error", message: "A configuração do simulado se perdeu. Toque em tentar de novo." });
        return { ok: false, status: "error", generated: 0 };
      }
      try {
        const questions = await generateSimuladoQuestions(ctx, cfg.count, cfg.subjects);
        // Registra no histórico ANTES de marcar pronto: o próximo simulado
        // já nasce proibido de repetir qualquer uma destas, mesmo se o
        // aluno abandonar este sem responder.
        await recordUsedSimQuestions(ctx, questions.map(q => ({ q: q.q, subject: q.subject, topic: q.topic })));
        await saveSimGenJob(ctx, { status: "done", message: "", questionsJson: JSON.stringify(questions) });
        ctx.invalidateQueries();
        return { ok: true, status: "done", generated: questions.length };
      } catch (e) {
        const detail = (e instanceof Error ? e.message : String(e)).slice(0, 300);
        await saveSimGenJob(ctx, { status: "error", message: `Não consegui gerar o simulado agora. Toque em tentar de novo — as questões novas não se repetem. | ${detail}` });
        ctx.invalidateQueries();
        return { ok: false, status: "error", generated: 0 };
      }
    },
  }),

  ackSimuladoGeneration: defineAction({
    description: "Confirma que a tela adotou o simulado pronto da geração em segundo plano, liberando o trabalho para o próximo simulado. Idempotente pelo token.",
    request: z.object({ token: z.string().min(1).max(80) }),
    response: simGenStatusOut,
    async handler(ctx, args): Promise<SimGenStatus> {
      const job = await getSimGenJob(ctx);
      if (job && job.token === args.token && job.status === "done") {
        await saveSimGenJob(ctx, { status: "idle", token: "", taskId: "", message: "", configJson: "", questionsJson: "" });
      }
      return simGenStatus(ctx);
    },
  }),

  listAvailableExams: defineAction({
    description: "Lista os concursos disponíveis encontrados pela pesquisa (inscrições abertas ou anunciados, federais/estaduais relevantes e das prefeituras próximas ao aluno no norte de MG), com período de inscrição, data da prova quando localizada, link direto de inscrição quando localizado e link da fonte oficial, junto do estado da pesquisa em segundo plano e de quando ela foi atualizada pela última vez.",
    request: z.object({}),
    response: examSearchOut,
    async handler(ctx): Promise<ExamSearchOut> {
      return examSearchState(ctx);
    },
  }),

  startExamSearch: defineAction({
    description: "Inicia em segundo plano, no servidor, a pesquisa de concursos disponíveis no momento (inscrições abertas ou anunciados) e das prefeituras próximas ao aluno (Ubaí, Icaraí de Minas, Montes Claros e demais municípios do norte de MG). A pesquisa continua mesmo se o aluno sair da tela ou fechar o espaço; o resultado aparece em listAvailableExams. Chamado pelo botão Pesquisar concursos (force=true) e pelo agendamento diário.",
    request: z.object({ force: z.boolean().default(false) }),
    response: examSearchOut,
    async handler(ctx, args): Promise<ExamSearchOut> {
      const job = await getExamSearchJob(ctx);
      // Já pesquisando: não duplica nem reinicia.
      if (job && job.status === "running" && Date.now() - job.startedAt.getTime() < 45 * 60 * 1000) {
        return examSearchState(ctx);
      }
      // Agendamento diário: se já pesquisou nas últimas 20h, não repete
      // (o botão da tela usa force=true e sempre pesquisa).
      if (!args.force && job?.lastSearchedAt && Date.now() - job.lastSearchedAt.getTime() < 20 * 60 * 60 * 1000) {
        return examSearchState(ctx);
      }
      const db = ctx.db<typeof schema>();
      const existing = await db.select().from(schema.availableExams);
      const existingList = existing.slice(0, 40)
        .map(r => `- ${r.org}${r.role ? ` — ${r.role}` : ""}${r.city ? ` (${r.city}/${r.uf})` : ""} · fonte: ${r.sourceUrl}${r.registrationUrl ? ` · inscrição: ${r.registrationUrl}` : " · inscrição: ainda sem link direto"}`)
        .join("\n");
      const now = new Date();
      const token = `${now.getTime().toString(36)}-${Math.floor(Math.random() * 1e9).toString(36)}`;
      await saveExamSearchJob(ctx, { status: "running", token, taskId: "", message: "", startedAt: now });
      const spawn = await ctx.agent.spawnTask(
        `Tarefa em segundo plano do espaço Estudos para Concursos: pesquisar os concursos públicos disponíveis no momento para o aluno e salvar o resultado no espaço. Hoje é ${todaySaoPaulo()} (America/Sao_Paulo). O aluno mora na região de Ubaí / Icaraí de Minas / Montes Claros, norte de Minas Gerais.\n\nO QUE PESQUISAR (na web, abrindo as páginas — não confie só em trechos de busca para datas):\n1. Concursos das prefeituras próximas, com inscrições abertas hoje ou anunciados com edital publicado: ${NEARBY_CITIES.join(", ")} e demais municípios do norte de MG.\n2. Concursos estaduais de MG e federais relevantes com inscrições abertas ou anunciados (ex.: IBGE, INSS, Correios, tribunais, PMMG, Bombeiros, secretarias de MG, universidades federais da região).\n\nREGRAS INEGOCIÁVEIS:\n- NUNCA invente concurso, cargo, data ou prazo. Só inclua concurso que você confirmou abrindo uma página real.\n- Datas (início e fim das inscrições, data da prova) só quando constarem da fonte aberta, preferencialmente oficial: edital, site da prefeitura, banca organizadora, Diário Oficial ou gov.br. Sites agregadores servem para descobrir, mas confirme as datas na fonte oficial sempre que possível. Data não localizada = null, nunca uma estimativa.\n- source_url é o endereço exato da página que você abriu (copie como está), preferindo a página oficial do concurso/edital. source_name é o nome dessa fonte (ex.: "Prefeitura de Montes Claros", "IBGE", nome da banca).\n- registration_url é o link DIRETO da página oficial de inscrição DAQUELE concurso (página da banca organizadora, do órgão ou da prefeitura onde o candidato se inscreve — normalmente o destino do botão "Inscrições"/"Inscreva-se" do edital ou da página oficial). Abra ou confirme essa página e copie o endereço exato como está. Se a própria página oficial do concurso já for a página de inscrição, repita o mesmo endereço. NUNCA invente nem monte URL, e nunca aponte para página genérica (página inicial da prefeitura/banca, listagem geral de concursos, agregador) como se fosse a de inscrição: se o link direto não for localizável e confirmável, registration_url = null e o cartão fica só com o link da fonte.\n- Só concursos com inscrições abertas hoje ou com inscrições futuras já anunciadas em edital. Não inclua concurso encerrado, suspenso sem previsão, processo seletivo simplificado temporário sem edital de concurso, nem boato de "previsto" sem edital.\n- No máximo 30 concursos, priorizando prefeituras próximas e inscrições que encerram mais cedo.\n${existingList ? `- Concursos já listados no espaço (se o mesmo concurso continuar aberto/anunciado, inclua de novo reaproveitando EXATAMENTE o mesmo texto de org, role e city, com as datas atualizadas e completando o registration_url dos que ainda estão sem link direto de inscrição; não duplique com outra redação):\n${existingList}\n` : ""}\nCOMO SALVAR: ao terminar a pesquisa, chame UMA única vez a ação saveAvailableExams com {"token": "${token}", "exams": [ ... ]}, onde cada item tem: org (órgão/prefeitura), role (cargo(s) ou área, resumido), city, uf, scope ("prefeitura" | "estadual" | "federal" | "outro"), registration_start e registration_end (datas "AAAA-MM-DD" ou null), exam_date ("AAAA-MM-DD" ou null), registration_url (link direto oficial de inscrição ou null), source_url, source_name. Se a pesquisa falhar por completo e você não conseguir confirmar nenhum concurso, chame saveAvailableExams com {"token": "${token}", "exams": [], "error": "motivo curto"}.\nNão envie mensagens ao aluno e não chame nenhuma outra ação.`,
        { expectsAction: "saveAvailableExams", dedupeKey: `exam-search-${token}` }
      );
      if (!spawn.ok) {
        await saveExamSearchJob(ctx, { status: "error", message: "Não consegui iniciar a pesquisa em segundo plano. Toque em Pesquisar concursos para tentar de novo." });
        return examSearchState(ctx);
      }
      await saveExamSearchJob(ctx, { taskId: spawn.taskId });
      return examSearchState(ctx);
    },
  }),

  saveAvailableExams: defineAction({
    description: "Salva o resultado da pesquisa de concursos disponíveis feita pela tarefa do agente (chamada por ela ao terminar): valida datas e links (fonte e link direto de inscrição), atualiza concursos já listados sem duplicar e marca a pesquisa como concluída com o horário da atualização. Idempotente pelo token da pesquisa.",
    request: z.object({
      token: z.string().min(1).max(80),
      exams: z.array(z.object({
        org: z.string().trim().min(2).max(160),
        role: z.string().trim().max(240).default(""),
        city: z.string().trim().max(80).default(""),
        uf: z.string().trim().max(2).default(""),
        scope: z.enum(["prefeitura", "estadual", "federal", "outro"]).default("outro"),
        registration_start: z.string().max(10).nullable().default(null),
        registration_end: z.string().max(10).nullable().default(null),
        exam_date: z.string().max(10).nullable().default(null),
        registration_url: z.string().trim().max(600).nullable().default(null),
        source_url: z.string().trim().min(8).max(600),
        source_name: z.string().trim().max(120).default(""),
      })).max(40).default([]),
      error: z.string().max(300).default(""),
    }),
    response: z.object({ ok: z.boolean(), status: z.string(), saved: z.number() }),
    async handler(ctx, args): Promise<{ ok: boolean; status: string; saved: number }> {
      const job = await getExamSearchJob(ctx);
      if (!job || job.token !== args.token) return { ok: false, status: "stale", saved: 0 };
      if (job.status === "done") return { ok: true, status: "done", saved: 0 };
      if (job.status !== "running") return { ok: false, status: job.status, saved: 0 };
      if (args.error && args.exams.length === 0) {
        await saveExamSearchJob(ctx, { status: "error", message: "A pesquisa não conseguiu confirmar concursos agora. Toque em Pesquisar concursos para tentar de novo." });
        ctx.invalidateQueries();
        return { ok: false, status: "error", saved: 0 };
      }
      const db = ctx.db<typeof schema>();
      const now = new Date();
      const existing = await db.select().from(schema.availableExams);
      const byId = new Map(existing.map(r => [r.id, r]));
      const bySource = new Map(existing.map(r => [`${normalizeKeyText(r.org)}|${r.sourceUrl}`, r]));
      const seen = new Set<string>();
      let saved = 0;
      for (const e of args.exams) {
        let url: URL;
        try { url = new URL(e.source_url); } catch { continue; }
        if (url.protocol !== "https:" && url.protocol !== "http:") continue;
        const id = normalizeKeyText(`${e.org} ${e.role} ${e.city}`).slice(0, 180) || normalizeKeyText(e.org);
        if (!id || seen.has(id)) continue;
        seen.add(id);
        // Link direto de inscrição: só entra URL http(s) válida; inválida ou
        // ausente vira null (nunca derruba o concurso nem vira link inventado).
        let registrationUrl: string | null = null;
        if (e.registration_url) {
          try {
            const u = new URL(e.registration_url);
            if (u.protocol === "https:" || u.protocol === "http:") registrationUrl = e.registration_url;
          } catch { registrationUrl = null; }
        }
        // Mesmo concurso com redação levemente diferente: se órgão + fonte
        // batem com uma linha existente, atualiza ela em vez de duplicar.
        const match = byId.get(id) ?? bySource.get(`${normalizeKeyText(e.org)}|${e.source_url}`);
        const fields = {
          org: e.org, role: e.role, city: e.city, uf: e.uf.toUpperCase(), scope: e.scope,
          registrationStart: validIsoDate(e.registration_start),
          registrationEnd: validIsoDate(e.registration_end),
          examDate: validIsoDate(e.exam_date),
          // Pesquisa que não localizou o link desta vez não apaga o link
          // oficial já confirmado numa pesquisa anterior do mesmo concurso.
          registrationUrl: registrationUrl ?? match?.registrationUrl ?? null,
          sourceUrl: e.source_url, sourceName: e.source_name, lastSeenAt: now,
        };
        if (match) {
          await db.update(schema.availableExams).set(fields).where(eq(schema.availableExams.id, match.id));
        } else {
          await db.insert(schema.availableExams).values({ id, ...fields, firstSeenAt: now });
        }
        saved++;
      }
      // Encerrado há mais de 60 dias sai da base.
      const cutoff = new Date(`${todaySaoPaulo()}T00:00:00Z`);
      cutoff.setUTCDate(cutoff.getUTCDate() - 60);
      const cutoffIso = cutoff.toISOString().slice(0, 10);
      const staleIds = existing.filter(r => r.registrationEnd && r.registrationEnd < cutoffIso).map(r => r.id);
      if (staleIds.length) await db.delete(schema.availableExams).where(inArray(schema.availableExams.id, staleIds));
      await saveExamSearchJob(ctx, { status: "done", message: "", lastSearchedAt: now });
      ctx.invalidateQueries();
      return { ok: true, status: "done", saved };
    },
  }),

  ensureSeedfExam: defineAction({
    description: "Adiciona o concurso da SEEDF (Edital nº 50/2026, banca Instituto Quadrix) à lista de concursos disponíveis, sem apagar nem duplicar os concursos já listados. Idempotente: chamar de novo atualiza o mesmo cartão.",
    request: z.object({}),
    response: z.object({ ok: z.boolean(), id: z.string(), created: z.boolean() }),
    async handler(ctx): Promise<{ ok: boolean; id: string; created: boolean }> {
      const db = ctx.db<typeof schema>();
      const now = new Date();
      // Dados conferidos no PDF do edital enviado pelo aluno (Edital nº 50,
      // de 21/12/2026): inscrições 26/01 a 08/03/2027, prova objetiva PPGE
      // (Analista/Gestor) em 06/06/2027 e do Magistério em 16/05/2027, até 4
      // inscrições (uma por grupo). O cartão tem um único campo de prova, o
      // da carreira PPGE; a data do Magistério vai no texto dos cargos.
      const org = "Secretaria de Estado de Educação do Distrito Federal (SEEDF)";
      const role = "2.650 vagas imediatas + CR: Professor, Pedagogo, Analista e Gestor PPGE (inclui Gestor TI) – Edital nº 50/2026, banca Quadrix; até 4 inscrições, uma por grupo; prova do Magistério em 16/05/2027";
      const city = "Brasília";
      const sourceUrl = "https://quadrix.org.br/informacoes/3081/";
      const id = normalizeKeyText(`${org} ${role} ${city}`).slice(0, 180);
      const fields = {
        org, role, city, uf: "DF", scope: "estadual" as const,
        registrationStart: "2027-01-26",
        registrationEnd: "2027-03-08",
        examDate: "2027-06-06",
        registrationUrl: sourceUrl,
        sourceUrl, sourceName: "Instituto Quadrix", lastSeenAt: now,
      };
      const existing = await db.select().from(schema.availableExams);
      // Mesmo id determinístico da pesquisa diária; se a pesquisa já tiver
      // listado a SEEDF com outra redação, atualiza essa linha em vez de
      // duplicar o concurso na lista.
      const match = existing.find(r => r.id === id)
        ?? existing.find(r => normalizeKeyText(r.org) === normalizeKeyText(org) && r.sourceUrl === sourceUrl)
        ?? existing.find(r => {
          const o = normalizeKeyText(r.org);
          return o.includes("seedf") || o.includes("secretaria de estado de educacao do distrito federal");
        });
      if (match) {
        await db.update(schema.availableExams).set(fields).where(eq(schema.availableExams.id, match.id));
        ctx.invalidateQueries();
        return { ok: true, id: match.id, created: false };
      }
      await db.insert(schema.availableExams).values({ id, ...fields, firstSeenAt: now });
      ctx.invalidateQueries();
      return { ok: true, id, created: true };
    },
  }),

  importFlashcards: defineAction({
    description: "Importa um arquivo JSON de flashcards (formato {\"cards\": [...]}, vindo da exportação do Anki) para a coleção de flashcards do espaço, sem duplicar cartões que já existem.",
    request: z.object({
      file: z.string().min(1).max(8_000_000),
    }),
    response: z.object({
      imported: z.number(),
      already_existed: z.number(),
      total: z.number(),
      by_group: z.array(z.object({ group: z.string(), count: z.number() })),
    }),
    async handler(ctx, args): Promise<{ imported: number; already_existed: number; total: number; by_group: { group: string; count: number }[] }> {
      const db = ctx.db<typeof schema>();
      let parsed: unknown;
      try {
        parsed = JSON.parse(args.file);
      } catch {
        try {
          parsed = JSON.parse(Buffer.from(args.file, "base64").toString("utf8"));
        } catch {
          throw new Error("O arquivo enviado não é um JSON válido de flashcards.");
        }
      }
      const fileCheck = z.object({
        cards: z.array(z.object({
          id: z.string().min(1).max(64),
          deck: z.string().max(200).default(""),
          group: z.string().min(1).max(120),
          topic: z.string().max(200).default(""),
          front: z.string().min(1).max(6000),
          back: z.string().max(6000).default(""),
          image: z.string().max(2000).nullable().optional(),
          imageBack: z.string().max(2000).nullable().optional(),
          tags: z.string().max(500).default(""),
          notetype: z.string().max(120).default(""),
        })).min(1).max(5000),
      }).safeParse(parsed);
      if (!fileCheck.success) throw new Error("O arquivo não está no formato esperado: {\"cards\": [...]} com id, group, front e back em cada cartão.");
      // Sem duplicar nem dentro do próprio arquivo nem contra o que já está salvo.
      const seen = new Set<string>();
      const unique = fileCheck.data.cards.filter(c => { if (seen.has(c.id)) return false; seen.add(c.id); return true; });
      const ids = unique.map(c => c.id);
      const existing = new Set<string>();
      for (let i = 0; i < ids.length; i += 500) {
        const rows = await db.select({ id: schema.ankiFlashcards.id }).from(schema.ankiFlashcards).where(inArray(schema.ankiFlashcards.id, ids.slice(i, i + 500)));
        rows.forEach(r => existing.add(r.id));
      }
      const fresh = unique.filter(c => !existing.has(c.id));
      for (let i = 0; i < fresh.length; i += 100) {
        await db.insert(schema.ankiFlashcards).values(fresh.slice(i, i + 100).map(c => ({
          id: c.id, deck: c.deck, groupName: c.group, topic: c.topic, front: c.front, back: c.back,
          image: c.image ?? null, imageBack: c.imageBack ?? null, tags: c.tags, notetype: c.notetype,
        })));
      }
      const stats = await flashcardGroupCounts(ctx);
      ctx.invalidateQueries();
      return { imported: fresh.length, already_existed: unique.length - fresh.length, total: stats.total, by_group: stats.byGroup };
    },
  }),

  flashcardStats: defineAction({
    description: "Devolve o total de flashcards importados (Anki) salvos no espaço e a contagem por grupo, sem listar os cartões.",
    request: z.object({}),
    response: z.object({
      total: z.number(),
      by_group: z.array(z.object({ group: z.string(), count: z.number() })),
    }),
    async handler(ctx): Promise<{ total: number; by_group: { group: string; count: number }[] }> {
      const stats = await flashcardGroupCounts(ctx);
      return { total: stats.total, by_group: stats.byGroup };
    },
  }),

  listFlashcards: defineAction({
    description: "Lista os flashcards importados (Anki) de um grupo (ou de todos, com group vazio), paginados; com onlyReview, só os marcados para revisar.",
    request: z.object({
      group: z.string().max(120).default(""),
      onlyReview: z.boolean().default(false),
      offset: z.number().int().min(0).max(100_000),
      limit: z.number().int().min(1).max(100),
    }),
    response: z.object({
      total: z.number(),
      cards: z.array(z.object({
        id: z.string(), group: z.string(), topic: z.string(), front: z.string(), back: z.string(),
        image: z.string().nullable(), image_back: z.string().nullable(),
      })),
    }),
    async handler(ctx, args): Promise<{ total: number; cards: { id: string; group: string; topic: string; front: string; back: string; image: string | null; image_back: string | null }[] }> {
      const db = ctx.db<typeof schema>();
      const conditions = [];
      if (args.group) conditions.push(eq(schema.ankiFlashcards.groupName, args.group));
      if (args.onlyReview) {
        const reviewRows = await db.select({ cardId: schema.flashcardProgress.cardId }).from(schema.flashcardProgress).where(eq(schema.flashcardProgress.status, "review"));
        const reviewIds = reviewRows.map(r => r.cardId);
        if (!reviewIds.length) return { total: 0, cards: [] };
        conditions.push(inArray(schema.ankiFlashcards.id, reviewIds));
      }
      const where = conditions.length === 1 ? conditions[0] : conditions.length > 1 ? sql`${conditions[0]} AND ${conditions[1]}` : undefined;
      const countRows = await db.select({ n: sql<number>`count(*)` }).from(schema.ankiFlashcards).where(where);
      const total = Number(countRows[0]?.n ?? 0);
      const rows = await db.select().from(schema.ankiFlashcards).where(where)
        .orderBy(asc(schema.ankiFlashcards.topic), asc(schema.ankiFlashcards.id))
        .limit(args.limit).offset(args.offset);
      return {
        total,
        cards: rows.map(r => ({ id: r.id, group: r.groupName, topic: r.topic, front: r.front, back: r.back, image: r.image, image_back: r.imageBack })),
      };
    },
  }),

  generateFlashcardLessons: defineAction({
    description: "Gera o próximo lote de aulas a partir dos flashcards importados (uma aula por tópico pendente, na ordem dos grupos), salvando no servidor sem duplicar aulas existentes.",
    request: z.object({ count: z.number().int().min(1).max(12).default(6) }),
    response: z.object({
      generated: z.array(z.object({ id: z.string(), group: z.string(), topic: z.string(), title: z.string(), cards_covered: z.number() })),
      generated_count: z.number(),
      failed: z.number(),
      total_generated: z.number(),
      total_topics: z.number(),
      remaining: z.number(),
    }),
    async handler(ctx, args): Promise<{ generated: { id: string; group: string; topic: string; title: string; cards_covered: number }[]; generated_count: number; failed: number; total_generated: number; total_topics: number; remaining: number }> {
      const db = ctx.db<typeof schema>();
      const topics = await orderedFlashcardTopics(ctx);
      const existingRows = await db.select({ group: schema.flashcardLessons.groupName, topic: schema.flashcardLessons.topic }).from(schema.flashcardLessons);
      const doneKeys = new Set(existingRows.map(r => `${r.group}|${r.topic}`));
      const pending = topics.filter(t => !doneKeys.has(`${t.group}|${t.topic}`));
      const generated: { id: string; group: string; topic: string; title: string; cards_covered: number }[] = [];
      let failed = 0;
      let attempts = 0;
      // Pool de cartões por grupo (para distratores quando um tópico tem
      // poucos cartões), carregado sob demanda e reutilizado no lote.
      const groupPools = new Map<string, FcCard[]>();
      const groupPool = async (group: string): Promise<FcCard[]> => {
        const cached = groupPools.get(group);
        if (cached) return cached;
        const rows = await db.select({ front: schema.ankiFlashcards.front, back: schema.ankiFlashcards.back })
          .from(schema.ankiFlashcards).where(eq(schema.ankiFlashcards.groupName, group)).orderBy(asc(schema.ankiFlashcards.id));
        const pool = sampleEvenly(rows.filter(c => c.front.trim() !== "" && c.back.trim() !== ""), 200);
        groupPools.set(group, pool);
        return pool;
      };
      for (const t of pending) {
        if (generated.length >= args.count || attempts >= args.count + 6) break;
        attempts++;
        const rows = await db.select().from(schema.ankiFlashcards)
          .where(and(eq(schema.ankiFlashcards.groupName, t.group), eq(schema.ankiFlashcards.topic, t.topic)))
          .orderBy(asc(schema.ankiFlashcards.id));
        const valid = rows.filter(c => c.front.trim() !== "" && c.back.trim() !== "");
        if (!valid.length) { failed++; continue; }
        const id = fcLessonId(t.group, t.topic);
        const sample = sampleEvenly(valid, 40);
        const cardsText = sample.map((c, i) => `${i + 1}. P: ${c.front.trim().slice(0, 500)}\n   R: ${c.back.trim().slice(0, 500)}`).join("\n");
        let minutes = 10;
        let body: string[];
        let keyPoints: string[];
        try {
          const gen = await ctx.inference.complete(
            `Transforme os flashcards abaixo em UMA aula completa sobre o tópico "${t.topic}" (matéria: ${t.group}). Os flashcards são a ÚNICA fonte da aula: não traga conteúdo de fora deles.\n\nFlashcards do tópico (${valid.length} cartões no total; amostra representativa de ${sample.length}):\n${cardsText}\n\nMonte a aula no formato das lições do espaço:\n- minutes: tempo estimado de estudo (5 a 30).\n- body: de 5 a 8 BLOCOS CURTOS e separados (nunca parágrafos longos com muitos fatos encadeados): comece com 1 parágrafo curto de abertura (2 a 3 frases, até 350 caracteres); separe os subtemas com blocos de subtítulo no formato "## Nome do subtema"; cada parágrafo de conteúdo tem no máximo 3 frases (até 350 caracteres), do conceito mais básico ao mais específico, com os exemplos que aparecem nos cartões; quando os cartões trouxerem uma enumeração ou sequência de fatos curtos, use um bloco de lista com cada item em sua própria linha começando com "- ". Marque os termos e fatos mais importantes com **negrito**. Se um assunto tiver fatos demais, quebre em mais blocos em vez de alongar o parágrafo. Escreva como um professor explicando a matéria, sem mencionar "flashcards" nem "cartões" no texto.\n- keyPoints: 3 a 5 pontos-chave curtos, os fatos que o aluno precisa memorizar.`,
            { system: "Você é um professor experiente de cursos preparatórios (ENEM, vestibulares e concursos). Você transforma conjuntos de flashcards de pergunta e resposta em aulas curtas, completas e fiéis ao conteúdo dos cartões: nunca inventa fatos fora do material recebido. Responda em português brasileiro, com precisão e clareza.", schema: fcLessonGen, timeout_secs: 180 }
          );
          minutes = gen.minutes;
          body = gen.body;
          keyPoints = gen.keyPoints;
        } catch {
          const fb = fallbackFcBody(valid, t.topic);
          body = fb.body;
          keyPoints = fb.keyPoints;
        }
        // Questões difíceis escritas a partir do conteúdo da aula e dos
        // cartões, com distratores plausíveis. Só se a geração por modelo
        // falhar é que entram as questões reserva (versos de outros
        // cartões), marcadas com questions_quality=0 para a melhoria em
        // segundo plano trocá-las depois.
        let questions: LessonQuestion[];
        let questionsQuality = 1;
        try {
          questions = await generateHardLessonQuestions(ctx, {
            title: t.topic,
            contextText: fcLessonContextText(t.topic, body, keyPoints, valid),
            count: 3,
            avoid: [],
            topicLabel: t.topic,
          });
        } catch {
          questions = buildFcQuestions(valid, await groupPool(t.group), id, t.topic);
          questionsQuality = 0;
        }
        if (!questions.length) { failed++; continue; }
        try {
          await db.insert(schema.flashcardLessons).values({
            id, groupName: t.group, topic: t.topic, title: t.topic, minutes,
            bodyJson: JSON.stringify(body), keyPointsJson: JSON.stringify(keyPoints),
            questionsJson: JSON.stringify(questions), questionsQuality, cardsCovered: valid.length,
          });
        } catch { failed++; continue; }
        // Mapa mental da aula nova, gerado junto e salvo: melhor esforço —
        // se falhar aqui, ele nasce sob demanda quando a aula for aberta.
        try {
          const mm = await buildMindMap(ctx, t.topic, body, keyPoints);
          await db.insert(schema.lessonMindmaps).values({
            lessonKey: id,
            contentHash: mindMapContentHash(t.topic, body, keyPoints),
            mindmapJson: JSON.stringify(mm),
          });
        } catch { /* gerado sob demanda ao abrir a aula */ }
        doneKeys.add(`${t.group}|${t.topic}`);
        generated.push({ id, group: t.group, topic: t.topic, title: t.topic, cards_covered: valid.length });
      }
      const totalGenerated = existingRows.length + generated.length;
      if (generated.length) ctx.invalidateQueries();
      return {
        generated,
        generated_count: generated.length,
        failed,
        total_generated: totalGenerated,
        total_topics: topics.length,
        remaining: topics.length - totalGenerated,
      };
    },
  }),

  startFcLessonBatch: defineAction({
    description: "Inicia um lote de aulas dos flashcards em segundo plano no servidor (tarefa do agente): o lote continua gerando mesmo se o aluno sair da tela, e o andamento aparece em fcLessonBatchStatus.",
    request: z.object({ count: z.number().int().min(1).max(12).default(6) }),
    response: fcBatchStatusResponse,
    async handler(ctx, args): Promise<FcBatchStatus> {
      const job = await getFcGenJob(ctx);
      if (job && job.status === "running" && Date.now() - job.startedAt.getTime() < 25 * 60 * 1000) {
        return fcBatchStatus(ctx);
      }
      const before = await fcBatchStatus(ctx);
      const now = new Date();
      if (before.remaining <= 0) {
        await saveFcGenJob(ctx, { status: "done", requested: 0, baseline: before.total_generated, taskId: "", message: "", startedAt: now, updatedAt: now });
        return fcBatchStatus(ctx);
      }
      await saveFcGenJob(ctx, { status: "running", requested: args.count, baseline: before.total_generated, taskId: "", message: "", startedAt: now, updatedAt: now });
      const calls = Math.max(1, Math.ceil(args.count / 2));
      const spawn = await ctx.agent.spawnTask(
        `Tarefa em segundo plano do espaço Estudos para Concursos: gerar um lote de ${args.count} aulas a partir dos flashcards importados. Faça SOMENTE isto, nesta ordem:\n1. Chame a ação generateFlashcardLessons com o argumento {"count": 2}.\n2. Leia o campo "remaining" da resposta. Se ele for maior que 0 e você ainda não fez ${calls} chamadas, volte ao passo 1 e chame a ação de novo, do mesmo jeito.\n3. Pare quando "remaining" for 0 ou quando completar ${calls} chamadas.\nNão pesquise nada, não leia arquivos, não envie mensagens e não chame nenhuma outra ação. Se uma chamada falhar, tente a mesma chamada mais uma vez; se falhar de novo, encerre a tarefa.`,
        { expectsAction: "generateFlashcardLessons", dedupeKey: `fc-lesson-batch-${now.getTime()}` }
      );
      if (!spawn.ok) {
        await saveFcGenJob(ctx, { status: "error", message: "Não consegui iniciar a geração em segundo plano. Tente de novo.", updatedAt: new Date() });
        throw new Error("Não consegui iniciar a geração em segundo plano. Tente de novo.");
      }
      await saveFcGenJob(ctx, { taskId: spawn.taskId, updatedAt: new Date() });
      return fcBatchStatus(ctx);
    },
  }),

  fcLessonBatchStatus: defineAction({
    description: "Retorna o andamento do lote de aulas dos flashcards em segundo plano: status, quantas aulas deste lote já foram geradas e quantos tópicos faltam no total.",
    request: z.object({}),
    response: fcBatchStatusResponse,
    async handler(ctx): Promise<FcBatchStatus> {
      return fcBatchStatus(ctx);
    },
  }),

  importFlashcardsTxt: defineAction({
    description: "Importa flashcards de um arquivo .txt (exportação de texto do Anki: frente e verso separados por tabulação ou outro separador, coluna do baralho virando grupo e tópico) para a coleção do espaço, sem duplicar cartões que já existem.",
    request: z.object({
      content: z.string().min(1).max(8_000_000),
      group: z.string().trim().max(120).default(""),
    }),
    response: z.object({
      imported: z.number(),
      already_existed: z.number(),
      skipped: z.number(),
      total: z.number(),
      by_group: z.array(z.object({ group: z.string(), count: z.number() })),
    }),
    async handler(ctx, args): Promise<{ imported: number; already_existed: number; skipped: number; total: number; by_group: { group: string; count: number }[] }> {
      const db = ctx.db<typeof schema>();
      const fallbackGroup = args.group.trim() || "Importados";
      const { cards, skipped } = parseAnkiTxt(args.content, fallbackGroup);
      if (!cards.length) throw new Error("Não encontrei cartões válidos no arquivo. Confira se é um .txt exportado do Anki (frente e verso separados por tabulação).");
      // Sem duplicar nem dentro do próprio arquivo (id determinístico a
      // partir de grupo+tópico+frente) nem contra o que já está salvo —
      // por id e por conteúdo (grupo+tópico+frente), para reimportar a
      // mesma exportação não criar cópias dos cartões que vieram do JSON.
      const seen = new Set<string>();
      const unique = cards.filter(c => { if (seen.has(c.id)) return false; seen.add(c.id); return true; });
      const ids = unique.map(c => c.id);
      const existingIds = new Set<string>();
      for (let i = 0; i < ids.length; i += 500) {
        const rows = await db.select({ id: schema.ankiFlashcards.id }).from(schema.ankiFlashcards).where(inArray(schema.ankiFlashcards.id, ids.slice(i, i + 500)));
        rows.forEach(r => existingIds.add(r.id));
      }
      const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");
      const groupsInFile = [...new Set(unique.map(c => c.group))];
      const existingKeys = new Set<string>();
      for (let i = 0; i < groupsInFile.length; i += 10) {
        const rows = await db.select({ g: schema.ankiFlashcards.groupName, t: schema.ankiFlashcards.topic, f: schema.ankiFlashcards.front })
          .from(schema.ankiFlashcards).where(inArray(schema.ankiFlashcards.groupName, groupsInFile.slice(i, i + 10)));
        rows.forEach(r => existingKeys.add(`${r.g}|${r.t}|${norm(r.f)}`));
      }
      const fresh = unique.filter(c => !existingIds.has(c.id) && !existingKeys.has(`${c.group}|${c.topic}|${norm(c.front)}`));
      for (let i = 0; i < fresh.length; i += 100) {
        await db.insert(schema.ankiFlashcards).values(fresh.slice(i, i + 100).map(c => ({
          id: c.id, deck: c.deck, groupName: c.group, topic: c.topic, front: c.front, back: c.back,
          image: c.image, imageBack: c.imageBack, tags: c.tags, notetype: "",
        })));
      }
      const stats = await flashcardGroupCounts(ctx);
      ctx.invalidateQueries();
      return { imported: fresh.length, already_existed: unique.length - fresh.length, skipped, total: stats.total, by_group: stats.byGroup };
    },
  }),

  flashcardLessonIndex: defineAction({
    description: "Índice das aulas geradas a partir dos flashcards importados: progresso por grupo, aulas prontas e tópicos ainda pendentes.",
    request: z.object({}),
    response: z.object({
      total_topics: z.number(),
      generated_topics: z.number(),
      remaining_topics: z.number(),
      legacy_topics: z.number(),
      groups: z.array(z.object({
        group: z.string(),
        total_topics: z.number(),
        generated_topics: z.number(),
        total_cards: z.number(),
        lessons: z.array(z.object({ id: z.string(), topic: z.string(), title: z.string(), minutes: z.number(), cards_covered: z.number() })),
        pending_topics: z.array(z.string()),
      })),
    }),
    async handler(ctx): Promise<{ total_topics: number; generated_topics: number; remaining_topics: number; legacy_topics: number; groups: { group: string; total_topics: number; generated_topics: number; total_cards: number; lessons: { id: string; topic: string; title: string; minutes: number; cards_covered: number }[]; pending_topics: string[] }[] }> {
      const db = ctx.db<typeof schema>();
      const topics = await orderedFlashcardTopics(ctx);
      // Só as colunas do índice (+ body_json para contar as aulas antigas):
      // selecionar a linha inteira trazia também questões e pontos-chave de
      // todas as aulas geradas a cada abertura das Matérias.
      const lessonRows = await db.select({
        id: schema.flashcardLessons.id,
        groupName: schema.flashcardLessons.groupName,
        topic: schema.flashcardLessons.topic,
        title: schema.flashcardLessons.title,
        minutes: schema.flashcardLessons.minutes,
        cardsCovered: schema.flashcardLessons.cardsCovered,
        bodyJson: schema.flashcardLessons.bodyJson,
      }).from(schema.flashcardLessons);
      const parseBody = (json: string): string[] => { try { const v = JSON.parse(json) as unknown; return Array.isArray(v) ? v.filter((s): s is string => typeof s === "string") : []; } catch { return []; } };
      const legacyTopics = lessonRows.filter(l => isLegacyLessonBody(parseBody(l.bodyJson))).length;
      const lessonByKey = new Map(lessonRows.map(l => [`${l.groupName}|${l.topic}`, l]));
      const groupMap = new Map<string, { group: string; total_topics: number; generated_topics: number; total_cards: number; lessons: { id: string; topic: string; title: string; minutes: number; cards_covered: number }[]; pending_topics: string[] }>();
      for (const t of topics) {
        let g = groupMap.get(t.group);
        if (!g) { g = { group: t.group, total_topics: 0, generated_topics: 0, total_cards: 0, lessons: [], pending_topics: [] }; groupMap.set(t.group, g); }
        g.total_topics++;
        g.total_cards += t.cards;
        const lesson = lessonByKey.get(`${t.group}|${t.topic}`);
        if (lesson) {
          g.generated_topics++;
          g.lessons.push({ id: lesson.id, topic: lesson.topic, title: lesson.title, minutes: lesson.minutes, cards_covered: lesson.cardsCovered });
        } else {
          g.pending_topics.push(t.topic);
        }
      }
      const groups = [...groupMap.values()];
      return {
        total_topics: topics.length,
        generated_topics: lessonRows.length,
        remaining_topics: topics.length - lessonRows.length,
        legacy_topics: legacyTopics,
        groups,
      };
    },
  }),

  getFlashcardLesson: defineAction({
    description: "Retorna o conteúdo completo de uma aula gerada a partir dos flashcards importados.",
    request: z.object({ id: z.string().min(1).max(80) }),
    response: z.object({
      id: z.string(), group: z.string(), topic: z.string(), title: z.string(), minutes: z.number(),
      body: z.array(z.string()), key_points: z.array(z.string()),
      questions: z.array(lessonQuestion), questions_quality: z.number(), cards_covered: z.number(),
    }),
    async handler(ctx, args): Promise<{ id: string; group: string; topic: string; title: string; minutes: number; body: string[]; key_points: string[]; questions: z.infer<typeof lessonQuestion>[]; questions_quality: number; cards_covered: number }> {
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.flashcardLessons).where(eq(schema.flashcardLessons.id, args.id));
      const row = rows[0];
      if (!row) throw new Error("Aula não encontrada.");
      const parseArr = (json: string): unknown[] => { try { const v = JSON.parse(json) as unknown; return Array.isArray(v) ? v : []; } catch { return []; } };
      const body = parseArr(row.bodyJson).filter((s): s is string => typeof s === "string");
      const keyPoints = parseArr(row.keyPointsJson).filter((s): s is string => typeof s === "string");
      const questions = z.array(lessonQuestion).catch([]).parse(parseArr(row.questionsJson));
      return { id: row.id, group: row.groupName, topic: row.topic, title: row.title, minutes: row.minutes, body, key_points: keyPoints, questions, questions_quality: row.questionsQuality, cards_covered: row.cardsCovered };
    },
  }),

  getMindMap: defineAction({
    description: "Retorna o mapa mental de uma aula (centro + ramos com os tópicos e pontos da aula), gerando e salvando na primeira vez; se o conteúdo da aula mudou desde a última geração, o mapa é refeito.",
    request: z.object({
      lessonKey: z.string().min(1).max(160),
      title: z.string().trim().min(1).max(200),
      body: z.array(z.string().max(8000)).min(1).max(40),
      keyPoints: z.array(z.string().max(600)).max(12),
    }),
    response: mindMapSchema,
    async handler(ctx, args): Promise<MindMap> {
      const db = ctx.db<typeof schema>();
      const hash = mindMapContentHash(args.title, args.body, args.keyPoints);
      const rows = await db.select().from(schema.lessonMindmaps).where(eq(schema.lessonMindmaps.lessonKey, args.lessonKey));
      const existing = rows[0];
      if (existing && existing.contentHash === hash && existing.mindmapJson) {
        try {
          const cached = mindMapSchema.safeParse(JSON.parse(existing.mindmapJson) as unknown);
          if (cached.success) return cached.data;
        } catch { /* JSON salvo ilegível: regera abaixo */ }
      }
      const map = await buildMindMap(ctx, args.title, args.body, args.keyPoints);
      const json = JSON.stringify(map);
      if (existing) {
        await db.update(schema.lessonMindmaps).set({ contentHash: hash, mindmapJson: json }).where(eq(schema.lessonMindmaps.lessonKey, args.lessonKey));
      } else {
        try {
          await db.insert(schema.lessonMindmaps).values({ lessonKey: args.lessonKey, contentHash: hash, mindmapJson: json });
        } catch { /* outra chamada gerou ao mesmo tempo: o mapa devolvido vale */ }
      }
      return map;
    },
  }),

  reformatFlashcardLessons: defineAction({
    description: "Reestrutura as aulas já geradas que ainda estão no formato antigo (parágrafos longos, sem formatação), reescrevendo o corpo salvo em blocos curtos com subtítulos, negrito e listas e preservando o conteúdo; repete os passes até não restar aula antiga (ou o teto de tempo da chamada chegar) e cobre também as lições do pacote do concurso, se houver.",
    request: z.object({ limit: z.number().int().min(1).max(40).default(24) }),
    response: z.object({
      reformatted: z.number(), failed: z.number(), already_ok: z.number(),
      remaining_legacy: z.number(), pack_reformatted: z.number(), last_error: z.string(),
    }),
    async handler(ctx, args): Promise<{ reformatted: number; failed: number; already_ok: number; remaining_legacy: number; pack_reformatted: number; last_error: string }> {
      const db = ctx.db<typeof schema>();
      const parseArr = (json: string): string[] => { try { const v = JSON.parse(json) as unknown; return Array.isArray(v) ? v.filter((s): s is string => typeof s === "string") : []; } catch { return []; } };
      const startedAt = Date.now();
      // Teto brando de tempo por chamada: o que não couber fica para a
      // próxima execução (pós-publicação, agendamento ou botão na tela).
      const SOFT_BUDGET_MS = 8 * 60 * 1000;
      let reformatted = 0;
      let failed = 0;
      let lastError = "";
      const initialRows = await db.select().from(schema.flashcardLessons).orderBy(asc(schema.flashcardLessons.createdAt));
      const alreadyOk = initialRows.filter(r => !isLegacyLessonBody(parseArr(r.bodyJson))).length;
      // Passes repetidos até não restar aula antiga: cada passe tenta as que
      // faltam (em lotes de 3 em paralelo — cada reestruturação leva dezenas
      // de segundos) e o passe seguinte tenta de novo as que falharam. O
      // laço para quando um passe inteiro não faz progresso, o teto de
      // tempo chega ou a inferência recusa novas chamadas por falta de
      // prazo da ação ("deadline is too close") — nesse caso as próximas
      // execuções (agendamento de 30 min ou o botão na tela) continuam de
      // onde esta parou. Cada aula é salva assim que a sua reestruturação
      // termina, então parar no meio nunca perde o que já foi feito.
      let progressed = true;
      let deadlineHit = false;
      while (progressed && !deadlineHit && Date.now() - startedAt <= SOFT_BUDGET_MS) {
        progressed = false;
        const rowsNow = await db.select().from(schema.flashcardLessons).orderBy(asc(schema.flashcardLessons.createdAt));
        const queue = rowsNow.filter(r => isLegacyLessonBody(parseArr(r.bodyJson))).slice(0, args.limit);
        if (!queue.length) break;
        for (let i = 0; i < queue.length; i += 3) {
          if (Date.now() - startedAt > SOFT_BUDGET_MS || deadlineHit) break;
          const chunk = queue.slice(i, i + 3);
          const results = await Promise.allSettled(chunk.map(async (row) => {
            const out = await reformatLessonBody(ctx, row.title, parseArr(row.bodyJson), parseArr(row.keyPointsJson));
            await db.update(schema.flashcardLessons)
              .set({ bodyJson: JSON.stringify(out.body), keyPointsJson: JSON.stringify(out.keyPoints) })
              .where(eq(schema.flashcardLessons.id, row.id));
          }));
          for (const r of results) {
            if (r.status === "fulfilled") { reformatted++; progressed = true; }
            else {
              failed++;
              lastError = (r.reason instanceof Error ? r.reason.message : String(r.reason)).slice(0, 300);
              if (lastError.includes("deadline is too close")) deadlineHit = true;
            }
          }
        }
      }
      // Lições do pacote do concurso (aba Concurso), se já houver pacote
      // salvo: mesmo tratamento, melhor esforço — um pacote ilegível nunca
      // derruba a reformatação das aulas dos flashcards.
      let packReformatted = 0;
      try {
        const sel = await getSelection(ctx);
        if (sel && sel.packJson && Date.now() - startedAt <= SOFT_BUDGET_MS) {
          const parsed = examPack.safeParse(JSON.parse(sel.packJson) as unknown);
          if (parsed.success && parsed.data.lessons.length) {
            let changed = false;
            const lessons: ExamPack["lessons"] = [];
            for (const l of parsed.data.lessons) {
              if (isLegacyLessonBody(l.body) && packReformatted < 3 && Date.now() - startedAt <= SOFT_BUDGET_MS) {
                try {
                  const out = await reformatLessonBody(ctx, l.title, l.body, l.keyPoints);
                  lessons.push({ ...l, body: out.body, keyPoints: out.keyPoints });
                  packReformatted++; changed = true; continue;
                } catch { /* mantém a lição como está */ }
              }
              lessons.push(l);
            }
            if (changed) {
              await db.update(schema.examSelection)
                .set({ packJson: JSON.stringify({ ...parsed.data, lessons }), updatedAt: new Date() })
                .where(eq(schema.examSelection.id, sel.id));
            }
          }
        }
      } catch { /* pacote ilegível: ignora */ }
      const after = await db.select({ bodyJson: schema.flashcardLessons.bodyJson }).from(schema.flashcardLessons);
      const remainingLegacy = after.filter(r => isLegacyLessonBody(parseArr(r.bodyJson))).length;
      if (reformatted || packReformatted) ctx.invalidateQueries();
      return { reformatted, failed, already_ok: alreadyOk, remaining_legacy: remainingLegacy, pack_reformatted: packReformatted, last_error: lastError };
    },
  }),

  lessonQuestionsState: defineAction({
    description: "Retorna as questões geradas para uma aula (versão melhorada das questões atuais, questões extras criadas pelo botão) e o andamento das gerações em segundo plano dela.",
    request: z.object({
      lessonKey: z.string().min(1).max(160),
      contentHash: z.string().max(40).default(""),
    }),
    response: lessonQuestionsStateOut,
    async handler(ctx, args): Promise<LessonQuestionsStateOut> {
      return lessonQuestionsState(ctx, args.lessonKey, args.contentHash);
    },
  }),

  saveLessonAnswers: defineAction({
    description: "Salva no servidor as respostas já dadas às questões de uma aula (alternativa marcada e conferida por questão), para recarregar a página, sair da aula ou uma atualização em segundo plano nunca apagar o que o aluno já respondeu.",
    request: z.object({
      lessonKey: z.string().trim().min(1).max(160),
      answers: z.record(z.string().max(200), z.number().int().min(0).max(7)),
      revealed: z.record(z.string().max(200), z.boolean()),
    }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      // Teto de segurança: uma aula tem dezenas de questões, não milhares.
      const answers = Object.fromEntries(Object.entries(args.answers).slice(0, 300));
      const revealed = Object.fromEntries(Object.entries(args.revealed).filter(([, v]) => v).slice(0, 300));
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.lessonAnswerState).where(eq(schema.lessonAnswerState.lessonKey, args.lessonKey));
      const values = { answersJson: JSON.stringify(answers), revealedJson: JSON.stringify(revealed), updatedAt: new Date() };
      if (rows[0]) {
        await db.update(schema.lessonAnswerState).set(values).where(eq(schema.lessonAnswerState.lessonKey, args.lessonKey));
      } else {
        await db.insert(schema.lessonAnswerState).values({ lessonKey: args.lessonKey, ...values });
      }
      return { ok: true as const };
    },
  }),

  startLessonQuestionJob: defineAction({
    description: "Inicia em segundo plano, no servidor, a criação de novas questões difíceis para uma aula (kind=extra, somando às atuais) ou a melhoria das questões atuais dela (kind=improve, trocando alternativas sem sentido por distratores plausíveis). A geração continua mesmo se o aluno sair da aula ou fechar o espaço.",
    request: z.object({
      lessonKey: z.string().trim().min(1).max(160),
      kind: z.enum(["extra", "improve"]),
      title: z.string().trim().min(1).max(200),
      body: z.array(z.string().max(8000)).min(1).max(40),
      keyPoints: z.array(z.string().max(600)).max(12),
      existing: z.array(lessonQuestion).max(60),
    }),
    response: lessonQuestionsStateOut,
    async handler(ctx, args): Promise<LessonQuestionsStateOut> {
      const contentHash = lessonContentHash(args.title, args.body);
      const current = await getLessonQuestionJob(ctx, args.lessonKey, args.kind);
      // Já gerando (e não é um trabalho velho travado): não duplica.
      if (current && current.status === "running" && Date.now() - current.startedAt.getTime() < 25 * 60 * 1000) {
        return lessonQuestionsState(ctx, args.lessonKey, contentHash);
      }
      // Conteúdo da aula mudou desde o estado guardado: zera o estado para as
      // questões novas não se misturarem com as do conteúdo anterior.
      const stateRow = await getLessonQuestionStateRow(ctx, args.lessonKey);
      if (stateRow && stateRow.contentHash !== contentHash) {
        await saveLessonQuestionState(ctx, args.lessonKey, { contentHash, baseQuestionsJson: "", extraQuestionsJson: "[]" });
      } else if (!stateRow) {
        await saveLessonQuestionState(ctx, args.lessonKey, { contentHash });
      }
      const context: LessonJobContext = {
        title: args.title,
        body: args.body,
        keyPoints: args.keyPoints,
        existing: args.existing,
        contentHash,
      };
      const now = new Date();
      const token = `${now.getTime().toString(36)}-${Math.floor(Math.random() * 1e9).toString(36)}`;
      await saveLessonQuestionJob(ctx, args.lessonKey, args.kind, {
        status: "running", token, taskId: "", message: "",
        contextJson: JSON.stringify(context), startedAt: now,
      });
      const what = args.kind === "extra" ? "criar novas questões para uma aula" : "melhorar as questões atuais de uma aula";
      const spawn = await ctx.agent.spawnTask(
        `Tarefa em segundo plano do espaço Estudos para Concursos: ${what} ("${args.title}"). Faça SOMENTE isto, nesta ordem:\n1. Chame a ação generateLessonQuestionsStep com o argumento {"lessonKey": ${JSON.stringify(args.lessonKey)}, "kind": "${args.kind}", "token": "${token}"}.\n2. Se a chamada falhar, chame a mesma ação mais uma vez, com os mesmos argumentos.\n3. Encerre a tarefa depois disso, tenha dado certo ou não.\nNão pesquise nada, não leia arquivos, não envie mensagens e não chame nenhuma outra ação.`,
        { expectsAction: "generateLessonQuestionsStep", dedupeKey: `lesson-questions-${args.lessonKey}-${args.kind}-${token}` }
      );
      if (!spawn.ok) {
        await saveLessonQuestionJob(ctx, args.lessonKey, args.kind, {
          status: "error",
          message: "Não consegui iniciar a geração em segundo plano. Toque para tentar de novo.",
        });
        return lessonQuestionsState(ctx, args.lessonKey, contentHash);
      }
      await saveLessonQuestionJob(ctx, args.lessonKey, args.kind, { taskId: spawn.taskId });
      return lessonQuestionsState(ctx, args.lessonKey, contentHash);
    },
  }),

  generateLessonQuestionsStep: defineAction({
    description: "Passo da geração de questões de uma aula em segundo plano (chamado pela tarefa do agente): gera as questões difíceis com distratores plausíveis e salva somando às extras (kind=extra) ou substituindo as questões atuais (kind=improve). Idempotente pelo token do trabalho.",
    request: z.object({
      lessonKey: z.string().min(1).max(160),
      kind: z.enum(["extra", "improve"]),
      token: z.string().min(1).max(80),
    }),
    response: z.object({ ok: z.boolean(), status: z.string(), generated: z.number() }),
    async handler(ctx, args): Promise<{ ok: boolean; status: string; generated: number }> {
      const db = ctx.db<typeof schema>();
      const job = await getLessonQuestionJob(ctx, args.lessonKey, args.kind);
      if (!job || job.token !== args.token) return { ok: false, status: "stale", generated: 0 };
      if (job.status === "done") return { ok: true, status: "done", generated: 0 };
      if (job.status !== "running") return { ok: false, status: job.status, generated: 0 };
      let context: LessonJobContext;
      try {
        context = lessonJobContext.parse(JSON.parse(job.contextJson) as unknown);
      } catch {
        await saveLessonQuestionJob(ctx, args.lessonKey, args.kind, { status: "error", message: "O contexto da aula se perdeu. Toque para tentar de novo." });
        return { ok: false, status: "error", generated: 0 };
      }
      try {
        // Aula dos flashcards: os cartões do tópico entram no contexto (são a
        // fonte da aula) e a melhoria é gravada direto na aula salva.
        const fcRows = await db.select().from(schema.flashcardLessons).where(eq(schema.flashcardLessons.id, args.lessonKey));
        const fcLesson = fcRows[0] ?? null;
        let contextText = `Aula: ${context.title}\n\n${context.body.join("\n\n")}\n\nPontos-chave: ${context.keyPoints.join("; ")}`;
        if (fcLesson) {
          const cardRows = await db.select({ front: schema.ankiFlashcards.front, back: schema.ankiFlashcards.back })
            .from(schema.ankiFlashcards)
            .where(and(eq(schema.ankiFlashcards.groupName, fcLesson.groupName), eq(schema.ankiFlashcards.topic, fcLesson.topic)))
            .orderBy(asc(schema.ankiFlashcards.id));
          contextText = fcLessonContextText(context.title, context.body, context.keyPoints, cardRows);
        }
        const stateRow = await getLessonQuestionStateRow(ctx, args.lessonKey);
        const stateValid = stateRow && stateRow.contentHash === context.contentHash;
        const extraNow = stateValid ? parseLessonQuestions(stateRow.extraQuestionsJson) : [];
        const baseNow = stateValid && stateRow.baseQuestionsJson ? parseLessonQuestions(stateRow.baseQuestionsJson) : [];
        const avoid = [
          ...context.existing.map(q => q.q),
          ...extraNow.map(q => q.q),
          ...baseNow.map(q => q.q),
        ];
        const count = args.kind === "extra" ? 3 : Math.min(5, Math.max(3, context.existing.length || 3));
        const questions = await generateHardLessonQuestions(ctx, {
          title: context.title,
          contextText,
          count,
          avoid,
          topicLabel: context.title,
        });
        if (args.kind === "extra") {
          // Soma às questões da aula sem apagar nenhuma já existente.
          await saveLessonQuestionState(ctx, args.lessonKey, {
            contentHash: context.contentHash,
            extraQuestionsJson: JSON.stringify([...extraNow, ...questions]),
          });
        } else if (fcLesson) {
          await db.update(schema.flashcardLessons)
            .set({ questionsJson: JSON.stringify(questions), questionsQuality: 1 })
            .where(eq(schema.flashcardLessons.id, fcLesson.id));
          await saveLessonQuestionState(ctx, args.lessonKey, { contentHash: context.contentHash, baseQuestionsJson: "" });
        } else {
          await saveLessonQuestionState(ctx, args.lessonKey, {
            contentHash: context.contentHash,
            baseQuestionsJson: JSON.stringify(questions),
          });
        }
        await saveLessonQuestionJob(ctx, args.lessonKey, args.kind, { status: "done", message: "" });
        ctx.invalidateQueries();
        return { ok: true, status: "done", generated: questions.length };
      } catch (e) {
        const message = "Não consegui gerar as questões agora. Toque para tentar de novo.";
        await saveLessonQuestionJob(ctx, args.lessonKey, args.kind, { status: "error", message });
        ctx.invalidateQueries();
        return { ok: false, status: "error", generated: 0 };
      }
    },
  }),

  improveFlashcardLessonQuestions: defineAction({
    description: "Regenera em lotes, em segundo plano, as questões das aulas já salvas que ainda têm alternativas sem sentido (questions_quality=0), trocando por questões difíceis com distratores plausíveis fiéis ao conteúdo; cobre também as lições do pacote do concurso. Repete os passes até o teto da chamada e as próximas execuções continuam de onde parou, sem apagar progresso do aluno.",
    request: z.object({ limit: z.number().int().min(1).max(40).default(24) }),
    response: z.object({
      improved: z.number(), failed: z.number(), already_ok: z.number(),
      remaining: z.number(), pack_improved: z.number(), last_error: z.string(),
    }),
    async handler(ctx, args): Promise<{ improved: number; failed: number; already_ok: number; remaining: number; pack_improved: number; last_error: string }> {
      const db = ctx.db<typeof schema>();
      const parseArr = (json: string): string[] => { try { const v = JSON.parse(json) as unknown; return Array.isArray(v) ? v.filter((s): s is string => typeof s === "string") : []; } catch { return []; } };
      const startedAt = Date.now();
      const SOFT_BUDGET_MS = 8 * 60 * 1000;
      let improved = 0;
      let failed = 0;
      let lastError = "";
      const initialRows = await db.select({ quality: schema.flashcardLessons.questionsQuality }).from(schema.flashcardLessons);
      const alreadyOk = initialRows.filter(r => r.quality === 1).length;
      // Passes em lotes de 3 em paralelo (cada geração leva dezenas de
      // segundos), até cobrir o limite da chamada, um passe inteiro sem
      // progresso ou o teto de tempo. Cada aula é salva assim que as suas
      // questões novas ficam prontas; o que faltar fica para a próxima
      // execução (pós-publicação, agendamento ou abertura da própria aula).
      let progressed = true;
      let deadlineHit = false;
      while (progressed && !deadlineHit && improved < args.limit && Date.now() - startedAt <= SOFT_BUDGET_MS) {
        progressed = false;
        const queue = await db.select().from(schema.flashcardLessons)
          .where(eq(schema.flashcardLessons.questionsQuality, 0))
          .orderBy(asc(schema.flashcardLessons.createdAt))
          .limit(Math.min(args.limit - improved, 12));
        if (!queue.length) break;
        for (let i = 0; i < queue.length; i += 3) {
          if (Date.now() - startedAt > SOFT_BUDGET_MS || deadlineHit || improved >= args.limit) break;
          const chunk = queue.slice(i, i + 3);
          const results = await Promise.allSettled(chunk.map(async (row) => {
            const body = parseArr(row.bodyJson);
            const keyPoints = parseArr(row.keyPointsJson);
            const oldQuestions = parseLessonQuestions(row.questionsJson);
            const cardRows = await db.select({ front: schema.ankiFlashcards.front, back: schema.ankiFlashcards.back })
              .from(schema.ankiFlashcards)
              .where(and(eq(schema.ankiFlashcards.groupName, row.groupName), eq(schema.ankiFlashcards.topic, row.topic)))
              .orderBy(asc(schema.ankiFlashcards.id));
            const questions = await generateHardLessonQuestions(ctx, {
              title: row.title,
              contextText: fcLessonContextText(row.title, body, keyPoints, cardRows),
              count: Math.min(5, Math.max(3, oldQuestions.length || 3)),
              avoid: oldQuestions.map(q => q.q),
              topicLabel: row.topic,
            });
            await db.update(schema.flashcardLessons)
              .set({ questionsJson: JSON.stringify(questions), questionsQuality: 1 })
              .where(eq(schema.flashcardLessons.id, row.id));
          }));
          for (const r of results) {
            if (r.status === "fulfilled") { improved++; progressed = true; }
            else {
              failed++;
              lastError = (r.reason instanceof Error ? r.reason.message : String(r.reason)).slice(0, 300);
              if (lastError.includes("deadline is too close")) deadlineHit = true;
            }
          }
        }
      }
      // Lições do pacote do concurso salvo: mesmo tratamento, melhor esforço.
      let packImproved = 0;
      try {
        const sel = await getSelection(ctx);
        if (sel && sel.packJson && Date.now() - startedAt <= SOFT_BUDGET_MS) {
          const parsed = examPack.safeParse(JSON.parse(sel.packJson) as unknown);
          if (parsed.success && parsed.data.lessons.length) {
            let changed = false;
            const lessons: ExamPack["lessons"] = [];
            for (const l of parsed.data.lessons) {
              if (l.questionsQuality !== 1 && packImproved < 3 && Date.now() - startedAt <= SOFT_BUDGET_MS) {
                try {
                  const questions = await generateHardLessonQuestions(ctx, {
                    title: l.title,
                    contextText: `Aula: ${l.title}\n\n${l.body.join("\n\n")}\n\nPontos-chave: ${l.keyPoints.join("; ")}`,
                    count: Math.min(5, Math.max(3, l.questions.length || 3)),
                    avoid: l.questions.map(q => q.q),
                    topicLabel: l.title,
                  });
                  lessons.push({ ...l, questions, questionsQuality: 1 });
                  packImproved++; changed = true; continue;
                } catch { /* mantém a lição como está */ }
              }
              lessons.push(l);
            }
            if (changed) {
              await db.update(schema.examSelection)
                .set({ packJson: JSON.stringify({ ...parsed.data, lessons }), updatedAt: new Date() })
                .where(eq(schema.examSelection.id, sel.id));
            }
          }
        }
      } catch { /* pacote ilegível: ignora */ }
      const after = await db.select({ quality: schema.flashcardLessons.questionsQuality }).from(schema.flashcardLessons);
      const remaining = after.filter(r => r.quality !== 1).length;
      if (improved || packImproved) ctx.invalidateQueries();
      return { improved, failed, already_ok: alreadyOk, remaining, pack_improved: packImproved, last_error: lastError };
    },
  }),

  toggleLesson: defineAction({
    description: "Marca ou desmarca uma lição da trilha como concluída.",
    request: z.object({ lessonId: z.string().min(1).max(120), completed: z.boolean() }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      const db = ctx.db<typeof schema>();
      const existing = await db.select().from(schema.lessonProgress);
      const found = existing.find(l => l.lessonId === args.lessonId);
      if (found) {
        await db.update(schema.lessonProgress).set({ completed: args.completed ? 1 : 0, updatedAt: new Date() }).where(eq(schema.lessonProgress.lessonId, args.lessonId));
      } else {
        await db.insert(schema.lessonProgress).values({ lessonId: args.lessonId, completed: args.completed ? 1 : 0 });
      }
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),

  setFlashcard: defineAction({
    description: "Registra se o aluno já sabe ou precisa revisar um flashcard.",
    request: z.object({ cardId: z.string().min(1).max(120), status: z.enum(["known", "review"]) }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      const db = ctx.db<typeof schema>();
      const existing = await db.select().from(schema.flashcardProgress);
      const found = existing.find(c => c.cardId === args.cardId);
      if (found) {
        await db.update(schema.flashcardProgress).set({ status: args.status, updatedAt: new Date() }).where(eq(schema.flashcardProgress.cardId, args.cardId));
      } else {
        await db.insert(schema.flashcardProgress).values({ cardId: args.cardId, status: args.status });
      }
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),

  clearChat: defineAction({
    description: "Apaga o histórico de conversa do chat.",
    request: z.object({}),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx): Promise<{ ok: true }> {
      const db = ctx.db<typeof schema>();
      await db.delete(schema.chatMessages);
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),

  listPhraseQuestions: defineAction({
    description: "Lista as questões sobre frases da aba Frases (pendentes e já respondidas, com explicações; as resolvidas apagadas da lista ficam arquivadas e fora daqui), na ordem em que foram criadas, junto do andamento da geração do novo pack em segundo plano (generation: gerando, pronto, erro ou parado).",
    request: z.object({}),
    response: z.object({
      questions: z.array(phraseQuestionOut),
      total: z.number(),
      answered: z.number(),
      correct: z.number(),
      generation: phrasePackGenStatusOut,
    }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.phraseQuestions)
        .where(isNull(schema.phraseQuestions.deletedAt))
        .orderBy(asc(schema.phraseQuestions.id)).limit(5000);
      const questions = rows.map(phraseQuestionToOut);
      return {
        questions,
        total: questions.length,
        answered: questions.filter(q => q.selected !== null).length,
        correct: questions.filter(q => q.selected !== null && q.selected === q.answer).length,
        generation: await phrasePackGenStatus(ctx),
      };
    },
  }),

  exportPhraseQuestions: defineAction({
    description: "Exporta TODAS as questões sobre frases já geradas no espaço — pendentes, respondidas e também as resolvidas que o aluno apagou da lista (archived=true) — com frase, pergunta, alternativas com o motivo de cada uma, gabarito (answer), explicação, tema e pack, na ordem de criação e sem duplicar (id único). É a fonte completa para gravar conteudo/frases.json no repositório GitHub S-Marcos-S/Estudos-para-concursos no commit diário: o arquivo deve conter todas as questões desta exportação, para nenhum pack gerado ficar de fora do commit.",
    request: z.object({}),
    response: z.object({
      questions: z.array(phraseQuestionOut.extend({ archived: z.boolean() })),
      total: z.number(),
    }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.phraseQuestions).orderBy(asc(schema.phraseQuestions.id));
      const questions = rows.map(r => ({ ...phraseQuestionToOut(r), archived: r.deletedAt !== null }));
      return { questions, total: questions.length };
    },
  }),

  generatePhrasePack: defineAction({
    description: "Inicia em segundo plano, no servidor, a criação de um novo pack de 10 questões sobre frases de português (temas em rotação, cobrindo toda a matéria), somando às questões existentes sem apagar nenhuma. Retorna na hora o andamento (generation): a geração continua mesmo se o aluno sair da tela, trocar de aba ou fechar o espaço, e o resultado aparece em listPhraseQuestions. Se já houver um pack gerando, não duplica nem reinicia.",
    request: z.object({}),
    response: phrasePackGenStatusOut,
    async handler(ctx): Promise<PhrasePackGenStatus> {
      const current = await getPhrasePackGenJob(ctx);
      // Já gerando (e não é um trabalho velho travado): não duplica nem
      // reinicia — sair e voltar para a tela nunca recomeça a geração.
      if (current && current.status === "running" && Date.now() - current.startedAt.getTime() < 25 * 60 * 1000) {
        return phrasePackGenStatus(ctx);
      }
      const db = ctx.db<typeof schema>();
      // Número do pack reservado: nunca reaproveita número de pack já
      // criado (mesmo que as questões dele tenham sido apagadas da lista);
      // um pack que falhou antes de gravar qualquer questão reaproveita o
      // próprio número na nova tentativa, sem deixar buraco nem duplicar.
      const maxRows = await db.select({ m: sql<number>`coalesce(max(pack), 0)` }).from(schema.phraseQuestions);
      const existingMax = Number(maxRows[0]?.m ?? 0);
      const prevPack = current?.pack ?? 0;
      const pack = current && current.status === "error" && prevPack > existingMax
        ? prevPack
        : Math.max(existingMax, prevPack) + 1;
      const now = new Date();
      const token = `${now.getTime().toString(36)}-${Math.floor(Math.random() * 1e9).toString(36)}`;
      await savePhrasePackGenJob(ctx, {
        status: "running", token, taskId: "", message: "", pack, created: 0, startedAt: now,
      });
      const spawn = await ctx.agent.spawnTask(
        `Tarefa em segundo plano do espaço Estudos para Concursos: gerar um novo pack de questões sobre frases de português para o aluno. Faça SOMENTE isto, nesta ordem:\n1. Chame a ação generatePhrasePackStep com o argumento {"token": "${token}"}.\n2. Se a chamada falhar, chame a mesma ação mais uma vez, com o mesmo argumento.\n3. Encerre a tarefa depois disso, tenha dado certo ou não.\nNão pesquise nada, não leia arquivos, não envie mensagens e não chame nenhuma outra ação.`,
        { expectsAction: "generatePhrasePackStep", dedupeKey: `phrase-pack-gen-${token}` }
      );
      if (!spawn.ok) {
        await savePhrasePackGenJob(ctx, { status: "error", message: "Não consegui iniciar a geração em segundo plano. Toque em tentar de novo." });
        return phrasePackGenStatus(ctx);
      }
      await savePhrasePackGenJob(ctx, { taskId: spawn.taskId });
      return phrasePackGenStatus(ctx);
    },
  }),

  phrasePackGenerationStatus: defineAction({
    description: "Retorna o andamento da geração do novo pack de questões sobre frases em segundo plano: gerando, pronto (com o número do pack e quantas questões entraram) ou erro com caminho para tentar de novo.",
    request: z.object({}),
    response: phrasePackGenStatusOut,
    async handler(ctx): Promise<PhrasePackGenStatus> {
      return phrasePackGenStatus(ctx);
    },
  }),

  generatePhrasePackStep: defineAction({
    description: "Passo da geração do pack de questões sobre frases em segundo plano (chamado pela tarefa do agente): gera as 10 questões inéditas dos próximos temas em rotação e grava somando às existentes, sem apagar nem trocar questões já respondidas. Idempotente pelo token do trabalho: chamar de novo depois de pronto não duplica o pack.",
    request: z.object({ token: z.string().min(1).max(80) }),
    response: z.object({ ok: z.boolean(), status: z.string(), generated: z.number() }),
    async handler(ctx, args): Promise<{ ok: boolean; status: string; generated: number }> {
      const job = await getPhrasePackGenJob(ctx);
      if (!job || job.token !== args.token) return { ok: false, status: "stale", generated: 0 };
      if (job.status === "done") return { ok: true, status: "done", generated: 0 };
      if (job.status !== "running") return { ok: false, status: job.status, generated: 0 };
      try {
        const generated = await generatePhrasePackQuestions(ctx, job.pack);
        ctx.invalidateQueries();
        return { ok: true, status: "done", generated };
      } catch (e) {
        const detail = (e instanceof Error ? e.message : String(e)).slice(0, 300);
        await savePhrasePackGenJob(ctx, { status: "error", message: `Não consegui gerar o pack agora. Toque em tentar de novo — nenhuma questão foi repetida. | ${detail}` });
        ctx.invalidateQueries();
        return { ok: false, status: "error", generated: 0 };
      }
    },
  }),

  ackPhrasePackGeneration: defineAction({
    description: "Confirma que a tela já mostrou o pack pronto da geração em segundo plano, liberando o aviso de pronto (as questões continuam na lista). Idempotente pelo token.",
    request: z.object({ token: z.string().min(1).max(80) }),
    response: phrasePackGenStatusOut,
    async handler(ctx, args): Promise<PhrasePackGenStatus> {
      const job = await getPhrasePackGenJob(ctx);
      if (job && job.token === args.token && job.status === "done") {
        await savePhrasePackGenJob(ctx, { status: "idle", token: "", taskId: "", message: "", created: 0 });
      }
      return phrasePackGenStatus(ctx);
    },
  }),

  answerPhraseQuestion: defineAction({
    description: "Registra a resposta do aluno a uma questão sobre frases, marcando-a como resolvida.",
    request: z.object({ id: z.number().int().positive(), selected: z.number().int().min(0).max(3) }),
    response: z.object({ ok: z.literal(true), correct: z.boolean() }),
    async handler(ctx, args): Promise<{ ok: true; correct: boolean }> {
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.phraseQuestions).where(eq(schema.phraseQuestions.id, args.id));
      const row = rows[0];
      if (!row || row.deletedAt !== null) throw new Error("Questão não encontrada.");
      if (row.selected !== null) throw new Error("Essa questão já foi respondida.");
      await db.update(schema.phraseQuestions)
        .set({ selected: args.selected, answeredAt: new Date() })
        .where(eq(schema.phraseQuestions.id, args.id));
      ctx.invalidateQueries();
      return { ok: true as const, correct: args.selected === row.answer };
    },
  }),

  deleteAnsweredPhraseQuestions: defineAction({
    description: "Apaga da lista as questões sobre frases já resolvidas (respondidas), mantendo as pendentes. As apagadas ficam arquivadas no servidor (deleted_at) para continuarem na exportação completa ao repositório (exportPhraseQuestions) — nenhuma questão gerada se perde.",
    request: z.object({}),
    response: z.object({ deleted: z.number() }),
    async handler(ctx): Promise<{ deleted: number }> {
      const db = ctx.db<typeof schema>();
      const where = and(isNotNull(schema.phraseQuestions.selected), isNull(schema.phraseQuestions.deletedAt));
      const rows = await db.select({ n: sql<number>`count(*)` }).from(schema.phraseQuestions).where(where);
      const deleted = Number(rows[0]?.n ?? 0);
      if (deleted > 0) {
        await db.update(schema.phraseQuestions).set({ deletedAt: new Date() }).where(where);
        ctx.invalidateQueries();
      }
      return { deleted };
    },
  }),
  listVoiceLessons: defineAction({
    description: "Lista as aulas em voz do aluno (título, matéria, tema, duração, URL do áudio narrado com voz neural, transcrição completa, estado da geração e selo de já ouvida), na ordem em que foram criadas.",
    request: z.object({}),
    response: voiceListOut,
    async handler(ctx): Promise<{ lessons: VoiceLessonOut[] }> {
      return listVoiceLessonsOut(ctx);
    },
  }),

  voiceLessonForLesson: defineAction({
    description: "Devolve a aula em voz completa (roteiro didático próprio, impessoal e só sobre a matéria/tema — sem cumprimento, sem o nome do aluno e sem mencionar concurso, órgão ou cargo específico — narrado com a mesma voz neural do espaço Podcasts) da aula escrita indicada por lessonKey. Na primeira abertura, cria a aula em voz e inicia a geração em segundo plano a partir do tema e do conteúdo da aula escrita; nas próximas, devolve a já salva (pronta, gerando ou erro com caminho para tentar de novo), regenerando em segundo plano apenas se a salva estiver fora dessas regras.",
    request: z.object({
      lessonKey: z.string().trim().min(1).max(120),
      subject: z.string().trim().min(1).max(80),
      title: z.string().trim().min(2).max(200),
      sourceText: z.string().max(12000).default(""),
    }),
    response: z.object({ lesson: voiceLessonOut }),
    async handler(ctx, args): Promise<{ lesson: VoiceLessonOut }> {
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.voiceLessons).where(eq(schema.voiceLessons.lessonKey, args.lessonKey));
      let row = rows[0];
      if (!row) {
        const now = new Date();
        const sel = await getSelection(ctx);
        await db.insert(schema.voiceLessons).values({
          id: `voz-${args.lessonKey}`.slice(0, 80), lessonKey: args.lessonKey,
          subject: args.subject, topic: args.title,
          title: cleanVoiceTitle(args.title, args.title, args.subject, sel?.examName ?? null),
          sourceText: args.sourceText, status: "generating",
          createdAt: now, updatedAt: now,
        }).onConflictDoNothing();
        const fresh = await db.select().from(schema.voiceLessons).where(eq(schema.voiceLessons.lessonKey, args.lessonKey));
        row = fresh[0];
        if (row && row.status === "generating" && !row.taskId) {
          await startVoiceLessonGeneration(ctx, row);
          const after = await db.select().from(schema.voiceLessons).where(eq(schema.voiceLessons.lessonKey, args.lessonKey));
          row = after[0] ?? row;
        }
      } else {
        const sel = await getSelection(ctx);
        const examName = sel?.examName ?? null;
        if (voiceRowNeedsRewrite(row, examName) && row.status !== "error") {
          // Aula salva fora das regras (cumprimento/nome ou menção a
          // concurso específico no roteiro/título): regenera em segundo
          // plano em vez de tocar o áudio antigo. Em erro, o caminho é o
          // "tentar de novo" da tela, que também limpa o roteiro antigo.
          await restartVoiceLesson(ctx, row, examName);
          const after = await db.select().from(schema.voiceLessons).where(eq(schema.voiceLessons.lessonKey, args.lessonKey));
          row = after[0] ?? row;
        } else if (row.status === "generating" && row.taskId && Date.now() - row.updatedAt.getTime() > 3 * 60 * 1000) {
          // Tarefa morta sem salvar: vira erro visível com "tentar de novo".
          try {
            const st = await ctx.agent.status(row.taskId);
            if (st.status === "failed" || st.status === "completed" || st.status === "not_found") {
              const message = "A geração em segundo plano parou antes de terminar. Toque em tentar de novo.";
              await db.update(schema.voiceLessons)
                .set({ status: "error", message, updatedAt: new Date() })
                .where(eq(schema.voiceLessons.id, row.id));
              row = { ...row, status: "error", message };
            }
          } catch { /* checagem oportunista: a geração pode seguir rodando */ }
        }
      }
      if (!row) throw new Error("Não consegui preparar a aula em voz desta aula.");
      return { lesson: await voiceLessonToOut(ctx, row) };
    },
  }),

  retryVoiceLesson: defineAction({
    description: "Tenta de novo gerar uma aula em voz que falhou (ou ficou travada), reaproveitando o roteiro já escrito quando ele está dentro das regras (impessoal, sem o nome do aluno e só sobre a matéria, sem mencionar concurso específico); roteiro fora das regras é descartado e escrito de novo.",
    request: z.object({ id: z.string().min(1).max(80) }),
    response: voiceListOut,
    async handler(ctx, args): Promise<{ lessons: VoiceLessonOut[] }> {
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.voiceLessons).where(eq(schema.voiceLessons.id, args.id));
      const row = rows[0];
      if (!row) throw new Error("Aula em voz não encontrada.");
      const sel = await getSelection(ctx);
      const examName = sel?.examName ?? null;
      if (voiceRowNeedsRewrite(row, examName)) {
        await restartVoiceLesson(ctx, row, examName);
      } else if (row.status !== "ready") {
        await startVoiceLessonGeneration(ctx, row);
      }
      ctx.invalidateQueries();
      return listVoiceLessonsOut(ctx);
    },
  }),

  deleteVoiceLesson: defineAction({
    description: "Apaga uma aula em voz da lista do aluno.",
    request: z.object({ id: z.string().min(1).max(80) }),
    response: voiceListOut,
    async handler(ctx, args): Promise<{ lessons: VoiceLessonOut[] }> {
      const db = ctx.db<typeof schema>();
      await db.delete(schema.voiceLessons).where(eq(schema.voiceLessons.id, args.id));
      ctx.invalidateQueries();
      return listVoiceLessonsOut(ctx);
    },
  }),

  setVoiceLessonListened: defineAction({
    description: "Marca (ou desmarca) uma aula em voz como já ouvida — o selo OUVIDA salvo no servidor, como no espaço Podcasts.",
    request: z.object({ id: z.string().min(1).max(80), listened: z.boolean() }),
    response: z.object({ ok: z.literal(true), listened: z.boolean() }),
    async handler(ctx, args): Promise<{ ok: true; listened: boolean }> {
      const db = ctx.db<typeof schema>();
      await db.update(schema.voiceLessons)
        .set({ listened: args.listened ? 1 : 0, listenedAt: args.listened ? new Date() : null, updatedAt: new Date() })
        .where(eq(schema.voiceLessons.id, args.id));
      ctx.invalidateQueries();
      return { ok: true as const, listened: args.listened };
    },
  }),

  prepareVoiceLesson: defineAction({
    description: "Passo da geração de uma aula em voz em segundo plano (chamado pela tarefa do agente): escreve o roteiro didático completo da aula quando ele ainda não existe — impessoal, sem cumprimento, sem o nome do aluno e falando só da matéria/tema, sem mencionar concurso, órgão ou cargo específico (nem no título) —, confere e limpa qualquer menção proibida, salva a transcrição e devolve o roteiro formatado para a síntese de voz neural. Idempotente pelo token do trabalho.",
    request: z.object({ id: z.string().min(1).max(80), token: z.string().min(1).max(80) }),
    response: z.object({ ok: z.boolean(), title: z.string(), ttsScript: z.string() }),
    async handler(ctx, args): Promise<{ ok: boolean; title: string; ttsScript: string }> {
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.voiceLessons).where(eq(schema.voiceLessons.id, args.id));
      const row = rows[0];
      if (!row || row.token !== args.token) return { ok: false, title: "", ttsScript: "" };
      let title = row.title || row.topic;
      let script = row.script;
      // O concurso escolhido é lido SÓ para a conferência saber o que não
      // pode aparecer no roteiro/título — ele nunca entra no prompt.
      const sel = await getSelection(ctx);
      const examName = sel?.examName ?? null;
      // Roteiro antigo que cumprimenta, usa o nome do aluno ou menciona
      // concurso específico não é reaproveitado numa nova tentativa:
      // escreve um novo, impessoal e só sobre a matéria.
      if (!script.trim() || voiceScriptNeedsRewrite(script, examName) || voiceTitleNeedsRewrite(title, examName)) {
        const topic = cleanVoiceTitle(row.topic, row.topic, row.subject, examName);
        // Matéria também limpa para o prompt (ex.: "ENEM · Matemática"
        // vira "Matemática"): o nome do concurso não entra nem por aqui.
        const subject = cleanVoiceTitle(row.subject, row.subject, row.subject, examName);
        const sourceText = row.sourceText.trim()
          ? `\n\nA aula deve ser baseada no conteúdo da aula escrita abaixo, transformando-o em explicação falada completa (pode reorganizar, exemplificar e acrescentar pegadinhas e macetes do tema, sem contradizer o conteúdo). Se esse conteúdo mencionar algum concurso, órgão ou cargo específico, ignore essa parte e explique só a matéria, com exemplos genéricos:\n${row.sourceText.slice(0, 10000)}`
          : "";
        const voicePrompt =
          `Escreva o roteiro completo de uma AULA EM VOZ de ${subject} sobre o tema: "${topic}".${sourceText}

A aula será narrada por uma única voz, como uma aula gravada impessoal para qualquer pessoa que estuda a matéria. Entregue:
- title: título curto e claro da aula, só com a matéria/tema (sem o nome da matéria repetido se já estiver óbvio e sem mencionar nenhum concurso, órgão ou cargo).
- script: o texto EXATO que será falado, em português brasileiro natural e didático, como um professor explicando em voz alta. Entre 4.500 e 7.500 caracteres (cerca de 6 a 9 minutos de áudio), em parágrafos separados por linha em branco.

Só a matéria, nenhum concurso específico: a aula explica apenas o tema, de forma genérica, válida para qualquer concurso. NUNCA mencione um concurso específico e NUNCA cite nome de concurso, de órgão ou de cargo — nada de IBGE, Censo Agro, Censo Agropecuário, recenseador, agente censitário, banca organizadora ou edital, nem no título, nem na abertura, nem nos exemplos, nem no fechamento. Exemplos são situações genéricas do cotidiano, do trabalho ou da natureza, nunca amarrados a um concurso, a um órgão ou a um cargo. No máximo, fale de forma genérica em "provas de concurso" e no que costuma ser cobrado nelas.

Tom impessoal, sem cumprimento e sem nome: NUNCA cumprimente quem ouve (nada de "olá", "oi", "bem-vindo" ou equivalente) e NUNCA use o nome do aluno nem vocativo com nome próprio em nenhuma parte do roteiro — nem na abertura, nem no meio, nem no fechamento, nem como personagem de exemplo (se um exemplo precisar de um personagem, use um nome genérico qualquer, nunca o do aluno). A primeira frase já entra direto no tema, por exemplo começando pelo assunto da aula e por que ele costuma ser cobrado em provas de concurso.

Estrutura do roteiro: abertura curta e direta dizendo o que a aula cobre e por que o tema costuma ser cobrado em provas de concurso, de forma genérica; explicação passo a passo do conteúdo, do básico ao nível cobrado em provas, com exemplos concretos falados (situações genéricas, frases de exemplo, contas resolvidas em voz alta passo a passo); as pegadinhas mais comuns em prova e como não cair nelas; macetes de memorização quando existirem; e fechamento com revisão rápida dos pontos principais e duas ou três perguntas de fixação faladas, cada uma seguida de uma pausa natural na frase ("pense aí...") e da resposta comentada.

Regras do texto falado: nada de Markdown, títulos, listas, símbolos ou abreviações — escreva tudo por extenso como deve soar (números, porcentagens, artigos de lei e siglas escritos de forma falável, por exemplo "artigo primeiro", "vinte por cento", "Constituição Federal de mil novecentos e oitenta e oito" quando for o caso de falar o ano). Frases claras, sem períodos longos demais. Conteúdo correto e verificável; confira contas, regras gramaticais e artigos de lei duas vezes. Não mencione que é um roteiro, uma inteligência artificial ou instruções internas.`;
        let out = await ctx.inference.complete(voicePrompt, {
          system: voiceLessonSystem(),
          schema: z.object({
            title: z.string().min(5).max(140),
            script: z.string().min(2500).max(10000),
          }),
          timeout_secs: 240,
        });
        if (voiceScriptNeedsRewrite(out.script, examName) || voiceTitleNeedsRewrite(out.title, examName)) {
          // O modelo cumprimentou, usou o nome do aluno ou mencionou um
          // concurso específico: refaz uma vez com o reforço explícito
          // antes de recorrer à limpeza do texto.
          out = await ctx.inference.complete(
            `${voicePrompt}\n\nATENÇÃO: a tentativa anterior foi descartada porque cumprimentava quem ouve, usava o nome do aluno ou mencionava um concurso específico (concurso, órgão, cargo, banca ou edital). Reescreva do zero, sem nenhum cumprimento, sem o nome do aluno e sem vocativo com nome próprio em nenhuma parte, com abertura direta no tema, falando só da matéria: nenhum nome de concurso, órgão ou cargo, nenhum exemplo amarrado a um concurso, e título só com a matéria/tema.`,
            {
              system: voiceLessonSystem(),
              schema: z.object({
                title: z.string().min(5).max(140),
                script: z.string().min(2500).max(10000),
              }),
              timeout_secs: 240,
            }
          );
        }
        title = cleanVoiceTitle(out.title.trim(), row.topic, row.subject, examName);
        script = cleanVoiceScript(out.script.trim(), examName);
        await db.update(schema.voiceLessons)
          .set({ title, script, updatedAt: new Date() })
          .where(eq(schema.voiceLessons.id, row.id));
      }
      const ttsScript = script
        .split(/\n\s*\n/)
        .map(p => p.replace(/\s*\n\s*/g, " ").trim())
        .filter(Boolean)
        .map(p => `Muse: ${p}`)
        .join("\n\n");
      return { ok: true, title, ttsScript };
    },
  }),

  saveVoiceLessonAudio: defineAction({
    description: "Passo final da geração de uma aula em voz em segundo plano (chamado pela tarefa do agente): recebe o MP3 narrado com a voz neural, guarda os bytes no armazenamento do espaço e marca a aula como pronta para ouvir. Idempotente pelo token do trabalho.",
    request: z.object({
      id: z.string().min(1).max(80),
      token: z.string().min(1).max(80),
      audio: z.string().min(1).max(24_000_000),
      durationSeconds: z.number().int().min(0).max(7200).default(0),
    }),
    response: z.object({ ok: z.boolean(), status: z.string() }),
    async handler(ctx, args): Promise<{ ok: boolean; status: string }> {
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.voiceLessons).where(eq(schema.voiceLessons.id, args.id));
      const row = rows[0];
      if (!row || row.token !== args.token) return { ok: false, status: "stale" };
      if (row.status === "ready" && row.audioBlobKey) return { ok: true, status: "ready" };
      const bytes = base64ToBytes(args.audio);
      if (bytes.length < 10_000) {
        await db.update(schema.voiceLessons)
          .set({ status: "error", message: "O áudio gerado veio incompleto. Toque em tentar de novo.", updatedAt: new Date() })
          .where(eq(schema.voiceLessons.id, row.id));
        ctx.invalidateQueries();
        return { ok: false, status: "error" };
      }
      const key = `voice-lessons/${row.id}.mp3`;
      await ctx.blobs.put(key, bytes, { contentType: "audio/mpeg" });
      await db.update(schema.voiceLessons)
        .set({
          status: "ready", message: "", audioBlobKey: key,
          durationSeconds: args.durationSeconds > 0 ? args.durationSeconds : row.durationSeconds,
          updatedAt: new Date(),
        })
        .where(eq(schema.voiceLessons.id, row.id));
      ctx.invalidateQueries();
      return { ok: true, status: "ready" };
    },
  }),

  failVoiceLesson: defineAction({
    description: "Registra a falha da geração de uma aula em voz em segundo plano (chamado pela tarefa do agente), para a tela mostrar o erro com caminho para tentar de novo.",
    request: z.object({
      id: z.string().min(1).max(80),
      token: z.string().min(1).max(80),
      message: z.string().max(500).default(""),
    }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args): Promise<{ ok: boolean }> {
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.voiceLessons).where(eq(schema.voiceLessons.id, args.id));
      const row = rows[0];
      if (!row || row.token !== args.token || row.status === "ready") return { ok: false };
      await db.update(schema.voiceLessons)
        .set({
          status: "error",
          message: `Não consegui gerar esta aula agora. Toque em tentar de novo.${args.message ? ` (${args.message.slice(0, 200)})` : ""}`,
          updatedAt: new Date(),
        })
        .where(eq(schema.voiceLessons.id, row.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  seedVoiceLessons: defineAction({
    description: "Pré-gera as aulas em voz das primeiras aulas das trilhas principais (Português, Matemática, Raciocínio Lógico, Informática, Direito Constitucional e Direito Administrativo), iniciando a narração de cada uma em segundo plano para o aluno já testar de imediato dentro da aula. Idempotente: aulas já prontas ou em geração não são duplicadas nem reiniciadas; as que falharam são tentadas de novo.",
    request: z.object({}),
    response: z.object({ created: z.number(), started: z.number(), total: z.number() }),
    async handler(ctx): Promise<{ created: number; started: number; total: number }> {
      const db = ctx.db<typeof schema>();
      const sel = await getSelection(ctx);
      const examName = sel?.examName ?? null;
      let created = 0;
      let started = 0;
      for (const seed of VOICE_SEEDS) {
        const rows = await db.select().from(schema.voiceLessons).where(eq(schema.voiceLessons.lessonKey, seed.lessonKey));
        let row = rows[0];
        if (!row) {
          const now = new Date();
          await db.insert(schema.voiceLessons).values({
            id: `voz-${seed.lessonKey}`, lessonKey: seed.lessonKey,
            subject: seed.subject, topic: seed.topic, title: seed.topic,
            status: "generating", createdAt: now, updatedAt: now,
          });
          created++;
          const fresh = await db.select().from(schema.voiceLessons).where(eq(schema.voiceLessons.lessonKey, seed.lessonKey));
          row = fresh[0];
        }
        if (!row) continue;
        if (voiceRowNeedsRewrite(row, examName)) {
          await restartVoiceLesson(ctx, row, examName);
          started++;
          continue;
        }
        if (row.status === "ready") continue;
        if (row.status === "generating" && row.taskId && Date.now() - row.updatedAt.getTime() < 40 * 60 * 1000) continue;
        await startVoiceLessonGeneration(ctx, row);
        started++;
      }
      const all = await db.select({ n: sql<number>`count(*)` }).from(schema.voiceLessons);
      ctx.invalidateQueries();
      return { created, started, total: Number(all[0]?.n ?? 0) };
    },
  }),

  regenerateVoiceLessonsSubjectOnly: defineAction({
    description: "Regenera em segundo plano as aulas em voz já existentes que estão fora das regras — roteiro ou título que cumprimenta, usa o nome do aluno ou menciona um concurso específico (concurso, órgão, cargo, banca ou edital, ex.: título \"Porcentagem e frações no Censo Agro\") — incluindo as seis pré-geradas das trilhas principais (Português, Matemática, Raciocínio Lógico, Informática, Direito Constitucional e Direito Administrativo), substituindo título, roteiro, transcrição e áudio por versões impessoais que falam só da matéria/tema, com abertura direta e sem o nome, preservando o selo OUVIDA e o progresso. Idempotente: aula já dentro das regras, ou já regenerando nelas, não é reiniciada.",
    request: z.object({}),
    response: z.object({ started: z.number(), checked: z.number(), total: z.number() }),
    async handler(ctx): Promise<{ started: number; checked: number; total: number }> {
      return regenerateVoiceLessons(ctx);
    },
  }),

  // Nome anterior da mesma regeneração (regra do nome), mantido como alias:
  // hoje cobre também a regra de falar só da matéria, sem concurso específico.
  regenerateVoiceLessonsWithoutName: defineAction({
    description: "Alias de regenerateVoiceLessonsSubjectOnly: regenera em segundo plano as aulas em voz fora das regras (cumprimento, nome do aluno ou menção a concurso específico no roteiro/título), substituindo título, roteiro, transcrição e áudio por versões impessoais só sobre a matéria e preservando o selo OUVIDA. Idempotente.",
    request: z.object({}),
    response: z.object({ started: z.number(), checked: z.number(), total: z.number() }),
    async handler(ctx): Promise<{ started: number; checked: number; total: number }> {
      return regenerateVoiceLessons(ctx);
    },
  }),
} satisfies ActionsModule;
