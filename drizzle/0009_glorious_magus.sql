CREATE INDEX `settlements_group_idx` ON `settlements` (`group_id`);--> statement-breakpoint
CREATE INDEX `user_email_lower_idx` ON `user` (lower("email"));