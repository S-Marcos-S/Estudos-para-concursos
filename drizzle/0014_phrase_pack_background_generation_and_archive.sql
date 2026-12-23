ALTER TABLE `phrase_questions` ADD `deleted_at` integer;
--> statement-breakpoint
CREATE TABLE `phrase_pack_gen_job` (
	`id` integer PRIMARY KEY NOT NULL,
	`status` text DEFAULT 'idle' NOT NULL,
	`token` text DEFAULT '' NOT NULL,
	`task_id` text DEFAULT '' NOT NULL,
	`message` text DEFAULT '' NOT NULL,
	`pack` integer DEFAULT 0 NOT NULL,
	`created` integer DEFAULT 0 NOT NULL,
	`started_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
