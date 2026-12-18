CREATE TABLE `lesson_mindmaps` (
	`lesson_key` text PRIMARY KEY NOT NULL,
	`content_hash` text DEFAULT '' NOT NULL,
	`mindmap_json` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL
);
