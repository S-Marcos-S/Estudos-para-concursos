ALTER TABLE `flashcard_lessons` ADD `questions_quality` integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
CREATE TABLE `lesson_question_state` (
	`lesson_key` text PRIMARY KEY NOT NULL,
	`content_hash` text DEFAULT '' NOT NULL,
	`base_questions_json` text DEFAULT '' NOT NULL,
	`extra_questions_json` text DEFAULT '[]' NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `lesson_question_jobs` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`lesson_key` text NOT NULL,
	`kind` text NOT NULL,
	`status` text DEFAULT 'idle' NOT NULL,
	`token` text DEFAULT '' NOT NULL,
	`task_id` text DEFAULT '' NOT NULL,
	`message` text DEFAULT '' NOT NULL,
	`context_json` text DEFAULT '' NOT NULL,
	`started_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `lesson_question_jobs_lesson_kind` ON `lesson_question_jobs` (`lesson_key`, `kind`);
