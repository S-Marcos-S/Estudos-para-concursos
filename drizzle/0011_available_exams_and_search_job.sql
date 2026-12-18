CREATE TABLE available_exams (
  id TEXT PRIMARY KEY,
  org TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT '',
  city TEXT NOT NULL DEFAULT '',
  uf TEXT NOT NULL DEFAULT '',
  scope TEXT NOT NULL DEFAULT 'outro',
  registration_start TEXT,
  registration_end TEXT,
  exam_date TEXT,
  source_url TEXT NOT NULL,
  source_name TEXT NOT NULL DEFAULT '',
  first_seen_at INTEGER NOT NULL,
  last_seen_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE exam_search_job (
  id INTEGER PRIMARY KEY,
  status TEXT NOT NULL DEFAULT 'idle',
  token TEXT NOT NULL DEFAULT '',
  task_id TEXT NOT NULL DEFAULT '',
  message TEXT NOT NULL DEFAULT '',
  last_searched_at INTEGER,
  started_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
