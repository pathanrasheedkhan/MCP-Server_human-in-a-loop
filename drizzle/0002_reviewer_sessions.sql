CREATE TABLE `reviewer_sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`reviewer_id` text NOT NULL,
	`expires_at` integer NOT NULL,
	`revoked_at` integer
);
--> statement-breakpoint
CREATE INDEX `reviewer_sessions_expiry_idx` ON `reviewer_sessions` (`expires_at`);
