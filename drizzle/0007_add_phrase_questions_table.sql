CREATE TABLE `phrase_questions` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`pack` integer DEFAULT 1 NOT NULL,
	`topic` text NOT NULL,
	`phrase` text NOT NULL,
	`question` text NOT NULL,
	`options_json` text DEFAULT '[]' NOT NULL,
	`answer` integer NOT NULL,
	`explanation` text DEFAULT '' NOT NULL,
	`selected` integer,
	`created_at` integer NOT NULL,
	`answered_at` integer
);
