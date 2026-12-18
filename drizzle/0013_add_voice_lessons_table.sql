CREATE TABLE voice_lessons (
  id TEXT PRIMARY KEY,
  lesson_key TEXT NOT NULL DEFAULT '',
  subject TEXT NOT NULL DEFAULT '',
  topic TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL DEFAULT '',
  script TEXT NOT NULL DEFAULT '',
  source_text TEXT NOT NULL DEFAULT '',
  audio_blob_key TEXT,
  duration_seconds INTEGER,
  status TEXT NOT NULL DEFAULT 'generating',
  message TEXT NOT NULL DEFAULT '',
  token TEXT NOT NULL DEFAULT '',
  task_id TEXT NOT NULL DEFAULT '',
  listened INTEGER NOT NULL DEFAULT 0,
  listened_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

--> statement-breakpoint
CREATE UNIQUE INDEX voice_lessons_lesson_key ON voice_lessons (lesson_key);
