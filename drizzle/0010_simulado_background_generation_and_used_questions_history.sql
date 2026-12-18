CREATE TABLE simulado_used_questions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  question_key TEXT NOT NULL,
  subject TEXT NOT NULL DEFAULT '',
  topic TEXT NOT NULL DEFAULT '',
  question TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX simulado_used_questions_key ON simulado_used_questions (question_key);
--> statement-breakpoint
CREATE TABLE simulado_gen_job (
  id INTEGER PRIMARY KEY,
  status TEXT NOT NULL DEFAULT 'idle',
  token TEXT NOT NULL DEFAULT '',
  task_id TEXT NOT NULL DEFAULT '',
  message TEXT NOT NULL DEFAULT '',
  config_json TEXT NOT NULL DEFAULT '',
  questions_json TEXT NOT NULL DEFAULT '',
  started_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
