CREATE TABLE `expense_participants` (
	`expense_id` text NOT NULL,
	`member_id` text NOT NULL,
	FOREIGN KEY (`expense_id`) REFERENCES `expenses`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE UNIQUE INDEX `expense_participants_uq` ON `expense_participants` (`expense_id`,`member_id`);--> statement-breakpoint
CREATE INDEX `expense_participants_member_idx` ON `expense_participants` (`member_id`);