PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_friend_groups` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`emoji` text NOT NULL,
	`currency` text DEFAULT 'INR' NOT NULL,
	`created_by_user_id` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`created_by_user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
INSERT INTO `__new_friend_groups`("id", "name", "emoji", "currency", "created_by_user_id", "created_at") SELECT "id", "name", "emoji", "currency", "created_by_user_id", "created_at" FROM `friend_groups`;--> statement-breakpoint
DROP TABLE `friend_groups`;--> statement-breakpoint
ALTER TABLE `__new_friend_groups` RENAME TO `friend_groups`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `friend_groups_creator_idx` ON `friend_groups` (`created_by_user_id`);