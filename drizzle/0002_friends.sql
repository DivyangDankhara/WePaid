CREATE TABLE `friend_group_members` (
	`group_id` text NOT NULL,
	`user_id` text NOT NULL,
	`joined_at` integer NOT NULL,
	FOREIGN KEY (`group_id`) REFERENCES `friend_groups`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `friend_group_members_uq` ON `friend_group_members` (`group_id`,`user_id`);--> statement-breakpoint
CREATE INDEX `friend_group_members_user_idx` ON `friend_group_members` (`user_id`);--> statement-breakpoint
CREATE TABLE `friend_groups` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`emoji` text NOT NULL,
	`currency` text DEFAULT 'INR' NOT NULL,
	`created_by_user_id` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`created_by_user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `friend_groups_creator_idx` ON `friend_groups` (`created_by_user_id`);--> statement-breakpoint
CREATE TABLE `friendships` (
	`id` text PRIMARY KEY NOT NULL,
	`user_a_id` text NOT NULL,
	`user_b_id` text NOT NULL,
	`requested_by_user_id` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`created_at` integer NOT NULL,
	`responded_at` integer,
	FOREIGN KEY (`user_a_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_b_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`requested_by_user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "friendships_ordered_pair" CHECK("friendships"."user_a_id" < "friendships"."user_b_id")
);
--> statement-breakpoint
CREATE UNIQUE INDEX `friendships_pair_uq` ON `friendships` (`user_a_id`,`user_b_id`);--> statement-breakpoint
CREATE INDEX `friendships_user_b_idx` ON `friendships` (`user_b_id`);--> statement-breakpoint
CREATE TABLE `settlements` (
	`id` text PRIMARY KEY NOT NULL,
	`group_id` text,
	`from_user_id` text NOT NULL,
	`to_user_id` text NOT NULL,
	`amount_minor` integer NOT NULL,
	`currency` text DEFAULT 'INR' NOT NULL,
	`date` text NOT NULL,
	`note` text,
	`created_by_user_id` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`group_id`) REFERENCES `friend_groups`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`from_user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`to_user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`created_by_user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "settlements_amount_positive" CHECK("settlements"."amount_minor" > 0),
	CONSTRAINT "settlements_distinct_parties" CHECK("settlements"."from_user_id" <> "settlements"."to_user_id")
);
--> statement-breakpoint
CREATE INDEX `settlements_from_idx` ON `settlements` (`from_user_id`,`date`);--> statement-breakpoint
CREATE INDEX `settlements_to_idx` ON `settlements` (`to_user_id`,`date`);--> statement-breakpoint
CREATE TABLE `shared_expense_shares` (
	`expense_id` text NOT NULL,
	`user_id` text NOT NULL,
	`share_minor` integer NOT NULL,
	FOREIGN KEY (`expense_id`) REFERENCES `shared_expenses`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "shared_expense_shares_non_negative" CHECK("shared_expense_shares"."share_minor" >= 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `shared_expense_shares_uq` ON `shared_expense_shares` (`expense_id`,`user_id`);--> statement-breakpoint
CREATE INDEX `shared_expense_shares_user_idx` ON `shared_expense_shares` (`user_id`);--> statement-breakpoint
CREATE TABLE `shared_expenses` (
	`id` text PRIMARY KEY NOT NULL,
	`group_id` text,
	`paid_by_user_id` text NOT NULL,
	`amount_minor` integer NOT NULL,
	`currency` text DEFAULT 'INR' NOT NULL,
	`date` text NOT NULL,
	`label` text,
	`note` text,
	`split_mode` text DEFAULT 'equal' NOT NULL,
	`created_by_user_id` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`group_id`) REFERENCES `friend_groups`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`paid_by_user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`created_by_user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "shared_expenses_amount_positive" CHECK("shared_expenses"."amount_minor" > 0)
);
--> statement-breakpoint
CREATE INDEX `shared_expenses_group_date_idx` ON `shared_expenses` (`group_id`,`date`);--> statement-breakpoint
CREATE INDEX `shared_expenses_paid_by_date_idx` ON `shared_expenses` (`paid_by_user_id`,`date`);