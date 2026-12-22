CREATE TABLE `executions` (
	`id` text PRIMARY KEY NOT NULL,
	`request_id` text NOT NULL,
	`operation_type` text NOT NULL,
	`status` text NOT NULL,
	`started_at` integer NOT NULL,
	`completed_at` integer,
	`result` text,
	`failure_reason` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`request_id`) REFERENCES `approvals`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT `executions_status_check` CHECK (`status` in ('RUNNING', 'SUCCEEDED', 'FAILED'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `executions_request_id_unique` ON `executions` (`request_id`);
--> statement-breakpoint
CREATE INDEX `executions_status_idx` ON `executions` (`status`);
