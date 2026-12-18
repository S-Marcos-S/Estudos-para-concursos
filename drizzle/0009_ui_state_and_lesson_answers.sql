CREATE TABLE ui_state (
  id INTEGER PRIMARY KEY,
  nav_json TEXT NOT NULL DEFAULT '',
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE lesson_answer_state (
  lesson_key TEXT PRIMARY KEY,
  answers_json TEXT NOT NULL DEFAULT '{}',
  revealed_json TEXT NOT NULL DEFAULT '{}',
  updated_at INTEGER NOT NULL
);
