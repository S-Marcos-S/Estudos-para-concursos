CREATE TABLE anki_flashcards (
  id TEXT PRIMARY KEY NOT NULL,
  deck TEXT NOT NULL DEFAULT '',
  group_name TEXT NOT NULL,
  topic TEXT NOT NULL DEFAULT '',
  front TEXT NOT NULL,
  back TEXT NOT NULL DEFAULT '',
  image TEXT,
  image_back TEXT,
  tags TEXT NOT NULL DEFAULT '',
  notetype TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX anki_flashcards_group_idx ON anki_flashcards (group_name);
