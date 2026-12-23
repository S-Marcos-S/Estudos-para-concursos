import { integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

export const chatMessages = sqliteTable("chat_messages", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  role: text("role", { enum: ["user", "assistant"] }).notNull(),
  content: text("content").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const simuladoAttempts = sqliteTable("simulado_attempts", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  total: integer("total").notNull(),
  correct: integer("correct").notNull(),
  scorePct: integer("score_pct").notNull(),
  breakdownJson: text("breakdown_json").notNull().default("{}"),
  weakTopicsJson: text("weak_topics_json").notNull().default("[]"),
  evaluation: text("evaluation").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const lessonProgress = sqliteTable("lesson_progress", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  lessonId: text("lesson_id").notNull().unique(),
  completed: integer("completed").notNull().default(0),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const flashcardProgress = sqliteTable("flashcard_progress", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  cardId: text("card_id").notNull().unique(),
  status: text("status", { enum: ["known", "review"] }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

// Simulado em andamento (linha única, id=1): o progresso precisa sobreviver a
// sair do espaço, e o localStorage do webview não é durável — por isso a
// sessão (questões, questão atual, respostas, chats) vive no servidor.
export const simuladoSession = sqliteTable("simulado_session", {
  id: integer("id").primaryKey(),
  sessionJson: text("session_json").notNull().default(""),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

// Flashcards importados de baralhos externos (exportação do Anki do próprio
// aluno): frente/verso em texto, grupo e tópico do baralho de origem e as URLs
// das imagens remotas quando o cartão tem. O progresso (já sei / revisar)
// continua na tabela flashcard_progress, referenciando estes ids.
export const ankiFlashcards = sqliteTable("anki_flashcards", {
  id: text("id").primaryKey(),
  deck: text("deck").notNull().default(""),
  groupName: text("group_name").notNull(),
  topic: text("topic").notNull().default(""),
  front: text("front").notNull(),
  back: text("back").notNull().default(""),
  image: text("image"),
  imageBack: text("image_back"),
  tags: text("tags").notNull().default(""),
  notetype: text("notetype").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

// Aulas geradas a partir dos flashcards importados: UMA aula por tópico
// (grupo + topic da tabela anki_flashcards), no mesmo formato das lições das
// trilhas (corpo, pontos-chave e 3 questões). O id é determinístico a partir
// de grupo+tópico e o índice único (group_name, topic) garante idempotência:
// gerar de novo nunca duplica uma aula que já existe.
export const flashcardLessons = sqliteTable("flashcard_lessons", {
  id: text("id").primaryKey(),
  groupName: text("group_name").notNull(),
  topic: text("topic").notNull(),
  title: text("title").notNull(),
  minutes: integer("minutes").notNull().default(10),
  bodyJson: text("body_json").notNull().default("[]"),
  keyPointsJson: text("key_points_json").notNull().default("[]"),
  questionsJson: text("questions_json").notNull().default("[]"),
  // 1 = questões difíceis com distratores plausíveis, geradas pelo modelo a
  // partir do conteúdo da aula; 0 = questões antigas montadas com versos de
  // outros cartões (alternativas sem relação com a pergunta), aguardando a
  // regeneração em segundo plano (improveFlashcardLessonQuestions).
  questionsQuality: integer("questions_quality").notNull().default(0),
  cardsCovered: integer("cards_covered").notNull().default(0),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

// Lote de geração de aulas dos flashcards em andamento (linha única, id=1):
// o lote roda em segundo plano no servidor (tarefa do agente chamando
// generateFlashcardLessons em passos), então o estado do lote vive no banco
// para a tela mostrar o andamento mesmo depois de sair e voltar. "baseline" é
// quantas aulas existiam quando o lote começou; o gerado do lote é o total
// atual menos a baseline.
export const fcGenJob = sqliteTable("fc_gen_job", {
  id: integer("id").primaryKey(),
  status: text("status", { enum: ["idle", "running", "done", "error"] }).notNull().default("idle"),
  requested: integer("requested").notNull().default(0),
  baseline: integer("baseline").notNull().default(0),
  taskId: text("task_id").notNull().default(""),
  message: text("message").notNull().default(""),
  startedAt: integer("started_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

// Mapa mental de cada aula (trilhas, pacote do concurso e aulas geradas dos
// flashcards), gerado uma vez a partir do corpo da aula e guardado como JSON
// validado. A chave é o id da aula; content_hash detecta quando o conteúdo da
// aula mudou (ex.: pacote do concurso regenerado) e o mapa precisa ser refeito.
export const lessonMindmaps = sqliteTable("lesson_mindmaps", {
  lessonKey: text("lesson_key").primaryKey(),
  contentHash: text("content_hash").notNull().default(""),
  mindmapJson: text("mindmap_json").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

// Questões sobre frases (aba Frases): cada questão gira em torno de UMA frase
// em português e pergunta algo sobre ela (verbo, tipo de oração, sujeito,
// crase, pontuação...), abrangendo os temas de português em rotação a cada
// pack gerado. options_json guarda as 4 alternativas com o motivo de cada
// uma estar certa/errada; selected é a alternativa que o aluno respondeu
// (null = pendente). "Apagar resolvidas" NÃO destrói a linha: marca
// deleted_at (some da lista da aba), porque TODA questão gerada precisa
// continuar exportável para o repositório (conteudo/frases.json no commit
// diário) mesmo depois de apagada da tela — exportPhraseQuestions devolve
// todas, incluindo as arquivadas, sem duplicar (id único).
export const phraseQuestions = sqliteTable("phrase_questions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  pack: integer("pack").notNull().default(1),
  topic: text("topic").notNull(),
  phrase: text("phrase").notNull(),
  question: text("question").notNull(),
  optionsJson: text("options_json").notNull().default("[]"),
  answer: integer("answer").notNull(),
  explanation: text("explanation").notNull().default(""),
  selected: integer("selected"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  answeredAt: integer("answered_at", { mode: "timestamp_ms" }),
  deletedAt: integer("deleted_at", { mode: "timestamp_ms" }),
});

// Geração de um novo pack de questões sobre frases em segundo plano (linha
// única, id=1), mesmo padrão do simulado (simulado_gen_job): apertar o botão
// registra o trabalho aqui e dispara uma tarefa do agente que chama
// generatePhrasePackStep — sair da tela, trocar de aba ou fechar o espaço
// não perde nem reinicia a geração. pack é o número reservado para o pack
// em geração (nunca reaproveita número de pack já criado, mesmo que as
// questões dele tenham sido apagadas da lista); created é quantas questões
// o pack pronto somou. O token torna o passo idempotente: a segunda chamada
// do mesmo trabalho já concluído não duplica o pack. As questões prontas
// entram direto em phrase_questions (somando às existentes); o status done
// fica até a tela confirmar que viu (ackPhrasePackGeneration) ou um novo
// pack começar.
export const phrasePackGenJob = sqliteTable("phrase_pack_gen_job", {
  id: integer("id").primaryKey(),
  status: text("status", { enum: ["idle", "running", "done", "error"] }).notNull().default("idle"),
  token: text("token").notNull().default(""),
  taskId: text("task_id").notNull().default(""),
  message: text("message").notNull().default(""),
  pack: integer("pack").notNull().default(0),
  created: integer("created").notNull().default(0),
  startedAt: integer("started_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

// Questões geradas para uma aula qualquer (trilha, pacote do concurso ou
// flashcards), guardadas por lesson_key: base_questions_json é a versão
// melhorada (difícil, distratores plausíveis) das questões originais da aula
// quando elas vivem fora do banco (lições estáticas/pacote) — nas aulas dos
// flashcards a melhoria é gravada direto em flashcard_lessons; e
// extra_questions_json acumula os conjuntos do botão "Criar novas questões",
// somando sem apagar as anteriores. content_hash amarra o estado ao conteúdo
// da aula: se o conteúdo mudar (ex.: pacote regenerado), o estado antigo é
// ignorado em vez de mostrar questões de outra aula.
export const lessonQuestionState = sqliteTable("lesson_question_state", {
  lessonKey: text("lesson_key").primaryKey(),
  contentHash: text("content_hash").notNull().default(""),
  baseQuestionsJson: text("base_questions_json").notNull().default(""),
  extraQuestionsJson: text("extra_questions_json").notNull().default("[]"),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

// Geração de questões de uma aula em segundo plano: o botão "Criar novas
// questões" (kind=extra) e a melhoria das questões atuais (kind=improve) NÃO
// rodam na requisição da tela — o trabalho é registrado aqui com todo o
// contexto da aula e uma tarefa do agente chama generateLessonQuestionsStep.
// Sair da aula, trocar de aba ou fechar o espaço não perde a geração; ao
// voltar, a tela lê o status daqui. O token torna o passo idempotente: uma
// segunda chamada do mesmo trabalho já concluído não duplica questões.
export const lessonQuestionJobs = sqliteTable("lesson_question_jobs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  lessonKey: text("lesson_key").notNull(),
  kind: text("kind", { enum: ["extra", "improve"] }).notNull(),
  status: text("status", { enum: ["idle", "running", "done", "error"] }).notNull().default("idle"),
  token: text("token").notNull().default(""),
  taskId: text("task_id").notNull().default(""),
  message: text("message").notNull().default(""),
  contextJson: text("context_json").notNull().default(""),
  startedAt: integer("started_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
}, (t) => [uniqueIndex("lesson_question_jobs_lesson_kind").on(t.lessonKey, t.kind)]);

// Onde o aluno está no espaço (aba, grupo/aula abertos, rolagem), linha
// única id=1: a cópia no aparelho (localStorage) some quando o WebView
// limpa o armazenamento ou recarrega a página, e era aí que a tela piscava
// e voltava para o Início no meio das questões. A cópia do servidor
// restaura o lugar nesses casos; o carimbo dentro do JSON mantém a
// validade de 12h (abrir depois disso começa no Início, como antes).
export const uiState = sqliteTable("ui_state", {
  id: integer("id").primaryKey(),
  navJson: text("nav_json").notNull().default(""),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

// Respostas já dadas às questões de cada aula (alternativa marcada e
// conferida), por lesson_key: viviam só na memória da tela, então qualquer
// recarregamento/remontagem no meio da resolução apagava o que o aluno já
// tinha respondido. As chaves incluem o texto da questão, então questões
// melhoradas/geradas depois não herdam respostas de questões diferentes.
export const lessonAnswerState = sqliteTable("lesson_answer_state", {
  lessonKey: text("lesson_key").primaryKey(),
  answersJson: text("answers_json").notNull().default("{}"),
  revealedJson: text("revealed_json").notNull().default("{}"),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

// Histórico de questões já usadas em simulados (e do banco de questões das
// lições, que o aluno já conhece): cada simulado novo é gerado instruído a
// não repetir nenhuma delas, e a validação no servidor confere o enunciado
// contra este histórico — simulado novo tem questões novas de verdade, nunca
// o mesmo conjunto de novo. question_key é o enunciado normalizado (sem
// acento/caixa/pontuação), com índice único: registrar de novo não duplica.
export const simuladoUsedQuestions = sqliteTable("simulado_used_questions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  questionKey: text("question_key").notNull(),
  subject: text("subject").notNull().default(""),
  topic: text("topic").notNull().default(""),
  question: text("question").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
}, (t) => [uniqueIndex("simulado_used_questions_key").on(t.questionKey)]);

// Geração de um simulado novo em segundo plano (linha única, id=1): apertar
// para gerar registra o trabalho aqui e dispara uma tarefa do agente que
// chama generateSimuladoStep — sair da tela, trocar de aba ou fechar o
// espaço não perde nem reinicia a geração. questions_json guarda o simulado
// pronto até a tela adotá-lo (ackSimuladoGeneration limpa e volta a idle);
// o token torna o passo e a adoção idempotentes.
export const simuladoGenJob = sqliteTable("simulado_gen_job", {
  id: integer("id").primaryKey(),
  status: text("status", { enum: ["idle", "running", "done", "error"] }).notNull().default("idle"),
  token: text("token").notNull().default(""),
  taskId: text("task_id").notNull().default(""),
  message: text("message").notNull().default(""),
  configJson: text("config_json").notNull().default(""),
  questionsJson: text("questions_json").notNull().default(""),
  startedAt: integer("started_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

// Concursos disponíveis encontrados pela pesquisa (diária automática ou pelo
// botão "Pesquisar concursos" na aba Concurso): inscrições abertas ou
// anunciados, federais/estaduais relevantes e das prefeituras próximas ao
// aluno (norte de MG). Cada linha vem de uma fonte oficial aberta pela
// tarefa de pesquisa (edital, site da prefeitura, banca organizadora) e
// guarda o link dessa fonte; data que a fonte não informa fica null e a
// tela mostra "não localizado" — nunca uma data inventada. registration_url
// é a página oficial de inscrição daquele concurso (banca/órgão/prefeitura),
// também só quando localizada e confirmada na pesquisa; sem link direto
// localizável fica null e o cartão mostra só o link da fonte. O id é a chave
// de dedupe (órgão+cargo+cidade normalizados): pesquisar de novo atualiza a
// linha em vez de duplicar. Datas em "AAAA-MM-DD" (dia civil, sem fuso).
export const availableExams = sqliteTable("available_exams", {
  id: text("id").primaryKey(),
  org: text("org").notNull(),
  role: text("role").notNull().default(""),
  city: text("city").notNull().default(""),
  uf: text("uf").notNull().default(""),
  scope: text("scope", { enum: ["prefeitura", "estadual", "federal", "outro"] }).notNull().default("outro"),
  registrationStart: text("registration_start"),
  registrationEnd: text("registration_end"),
  examDate: text("exam_date"),
  registrationUrl: text("registration_url"),
  sourceUrl: text("source_url").notNull(),
  sourceName: text("source_name").notNull().default(""),
  firstSeenAt: integer("first_seen_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  lastSeenAt: integer("last_seen_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

// Pesquisa de concursos disponíveis em segundo plano (linha única, id=1):
// o botão da tela e o agendamento diário chamam startExamSearch, que
// registra o trabalho aqui e dispara uma tarefa do agente para pesquisar na
// web e salvar o resultado com saveAvailableExams. Sair da tela ou fechar o
// espaço não perde a pesquisa; last_searched_at é o "atualizado em" da tela
// e o token torna o salvamento idempotente (resultado de uma pesquisa antiga
// não sobrescreve uma mais nova).
export const examSearchJob = sqliteTable("exam_search_job", {
  id: integer("id").primaryKey(),
  status: text("status", { enum: ["idle", "running", "done", "error"] }).notNull().default("idle"),
  token: text("token").notNull().default(""),
  taskId: text("task_id").notNull().default(""),
  message: text("message").notNull().default(""),
  lastSearchedAt: integer("last_searched_at", { mode: "timestamp_ms" }),
  startedAt: integer("started_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

// Concurso escolhido pelo aluno (linha única, id=1) e o pacote prático gerado
// automaticamente para ele (visão geral, tópicos, lições e flashcards de
// Conhecimentos Específicos), guardado como JSON validado na escrita.
export const examSelection = sqliteTable("exam_selection", {
  id: integer("id").primaryKey(),
  examId: text("exam_id").notNull(),
  examName: text("exam_name").notNull(),
  custom: integer("custom").notNull().default(0),
  subjectsJson: text("subjects_json").notNull().default("[]"),
  packJson: text("pack_json").notNull().default(""),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

// Aulas em voz: roteiro didático gerado no servidor e narrado com a mesma
// voz neural do espaço Podcasts (não a voz do aparelho). A geração roda em
// segundo plano (tarefa do agente sintetiza o áudio e salva com
// saveVoiceLessonAudio); status generating/ready/error + token idempotente
// seguem o padrão dos outros trabalhos do espaço. O MP3 vive em ctx.blobs
// (audio_blob_key); script é a transcrição completa exibida abaixo do
// player. listened marca o selo OUVIDA ao terminar de ouvir.
export const voiceLessons = sqliteTable("voice_lessons", {
  id: text("id").primaryKey(),
  lessonKey: text("lesson_key").notNull().default(""),
  subject: text("subject").notNull().default(""),
  topic: text("topic").notNull().default(""),
  title: text("title").notNull().default(""),
  script: text("script").notNull().default(""),
  sourceText: text("source_text").notNull().default(""),
  audioBlobKey: text("audio_blob_key"),
  durationSeconds: integer("duration_seconds"),
  status: text("status", { enum: ["generating", "ready", "error"] }).notNull().default("generating"),
  message: text("message").notNull().default(""),
  token: text("token").notNull().default(""),
  taskId: text("task_id").notNull().default(""),
  listened: integer("listened").notNull().default(0),
  listenedAt: integer("listened_at", { mode: "timestamp_ms" }),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
}, (t) => [uniqueIndex("voice_lessons_lesson_key").on(t.lessonKey)]);
