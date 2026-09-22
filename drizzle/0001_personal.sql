CREATE TABLE `personal_categories` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`name` text NOT NULL,
	`emoji` text NOT NULL,
	`monthly_budget_minor` integer,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`is_archived` integer DEFAULT false NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `personal_categories_user_idx` ON `personal_categories` (`user_id`);--> statement-breakpoint
CREATE TABLE `personal_expenses` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`category_id` text NOT NULL,
	`amount_minor` integer NOT NULL,
	`date` text NOT NULL,
	`label` text,
	`note` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`category_id`) REFERENCES `personal_categories`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "personal_expenses_amount_positive" CHECK("personal_expenses"."amount_minor" > 0)
);
--> statement-breakpoint
CREATE INDEX `personal_expenses_user_date_idx` ON `personal_expenses` (`user_id`,`date`);--> statement-breakpoint
CREATE INDEX `personal_expenses_category_date_idx` ON `personal_expenses` (`category_id`,`date`);--> statement-breakpoint
CREATE TABLE `personal_profiles` (
	`user_id` text PRIMARY KEY NOT NULL,
	`currency` text DEFAULT 'INR' NOT NULL,
	`monthly_budget_minor` integer,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
