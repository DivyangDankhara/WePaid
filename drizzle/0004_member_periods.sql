CREATE TABLE `member_periods` (
	`id` text PRIMARY KEY NOT NULL,
	`member_id` text NOT NULL,
	`start_date` text NOT NULL,
	`end_date` text,
	FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "member_periods_order" CHECK("member_periods"."end_date" is null or "member_periods"."end_date" >= "member_periods"."start_date")
);
--> statement-breakpoint
CREATE INDEX `member_periods_member_idx` ON `member_periods` (`member_id`,`start_date`);--> statement-breakpoint
CREATE UNIQUE INDEX `member_periods_open_uq` ON `member_periods` (`member_id`) WHERE "member_periods"."end_date" is null;--> statement-breakpoint
-- Backfill one period per existing member from joined_at / left_at, keeping
-- today's numbers: founders (joined on the day the household was created)
-- start at the household's first expense or its creation, whichever is
-- earlier; anyone else at their join date or their first payment, whichever
-- is earlier. Timestamps are ms since the epoch; dates are the server's local
-- calendar, like the app's.
WITH `spans` AS (
	SELECT
		m.`id` AS `member_id`,
		date(m.`joined_at` / 1000, 'unixepoch', 'localtime') AS `joined`,
		date(h.`created_at` / 1000, 'unixepoch', 'localtime') AS `created`,
		CASE WHEN m.`left_at` IS NULL THEN NULL ELSE date(m.`left_at` / 1000, 'unixepoch', 'localtime') END AS `left_on`,
		(SELECT min(e.`date`) FROM `expenses` e WHERE e.`household_id` = m.`household_id`) AS `first_expense`,
		(SELECT min(e.`date`) FROM `expenses` e WHERE e.`paid_by_member_id` = m.`id`) AS `first_paid`
	FROM `members` m
	JOIN `households` h ON h.`id` = m.`household_id`
), `starts` AS (
	SELECT
		`member_id`,
		`left_on`,
		CASE
			WHEN `joined` = `created` THEN min(`created`, coalesce(`first_expense`, `created`))
			ELSE min(`joined`, coalesce(`first_paid`, `joined`))
		END AS `start_date`
	FROM `spans`
)
INSERT INTO `member_periods` (`id`, `member_id`, `start_date`, `end_date`)
SELECT
	lower(hex(randomblob(16))),
	`member_id`,
	`start_date`,
	CASE WHEN `left_on` IS NULL THEN NULL ELSE max(`left_on`, `start_date`) END
FROM `starts`;
