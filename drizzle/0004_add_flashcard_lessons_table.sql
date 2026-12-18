CREATE TABLE flashcard_lessons (
  id TEXT PRIMARY KEY NOT NULL,
  group_name TEXT NOT NULL,
  topic TEXT NOT NULL,
  title TEXT NOT NULL,
  minutes INTEGER NOT NULL DEFAULT 10,
  body_json TEXT NOT NULL DEFAULT '[]',
  key_points_json TEXT NOT NULL DEFAULT '[]',
  questions_json TEXT NOT NULL DEFAULT '[]',
  cards_covered INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX flashcard_lessons_group_topic_idx ON flashcard_lessons (group_name, topic);
--> statement-breakpoint
CREATE INDEX flashcard_lessons_group_idx ON flashcard_lessons (group_name);
