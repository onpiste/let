CREATE TABLE `task_executions` (
	`id` text PRIMARY KEY NOT NULL,
	`userId` text NOT NULL,
	`taskId` text,
	`taskTitle` text NOT NULL,
	`status` text DEFAULT 'success' NOT NULL,
	`useCase` text NOT NULL,
	`totalTokens` integer DEFAULT 0 NOT NULL,
	`promptTokens` integer DEFAULT 0 NOT NULL,
	`completionTokens` integer DEFAULT 0 NOT NULL,
	`executionTimeMs` integer DEFAULT 0,
	`url` text,
	`timestamp` integer NOT NULL,
	`createdAt` integer
);
