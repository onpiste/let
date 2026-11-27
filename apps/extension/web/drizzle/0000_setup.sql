CREATE TABLE `account` (
	`userId` text NOT NULL,
	`type` text NOT NULL,
	`provider` text NOT NULL,
	`providerAccountId` text NOT NULL,
	`refresh_token` text,
	`access_token` text,
	`expires_at` integer,
	`token_type` text,
	`scope` text,
	`id_token` text,
	`session_state` text,
	PRIMARY KEY(`provider`, `providerAccountId`),
	FOREIGN KEY (`userId`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `authenticator` (
	`credentialID` text NOT NULL,
	`userId` text NOT NULL,
	`providerAccountId` text NOT NULL,
	`credentialPublicKey` text NOT NULL,
	`counter` integer NOT NULL,
	`credentialDeviceType` text NOT NULL,
	`credentialBackedUp` integer NOT NULL,
	`transports` text,
	PRIMARY KEY(`userId`, `credentialID`),
	FOREIGN KEY (`userId`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `greetings` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text,
	`greeting` text NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP,
	`started_at` text DEFAULT CURRENT_TIMESTAMP,
	`shixin` text
);
--> statement-breakpoint
CREATE TABLE `session` (
	`sessionToken` text PRIMARY KEY NOT NULL,
	`userId` text NOT NULL,
	`expires` integer NOT NULL,
	FOREIGN KEY (`userId`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `user` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text,
	`email` text,
	`emailVerified` integer,
	`image` text,
	`usedCredits` integer DEFAULT 0,
	`planType` text DEFAULT 'FREE',
	`storageUsed` integer DEFAULT 0,
	`storageLimit` integer DEFAULT 104857600,
	`monthlyCredits` integer DEFAULT 20,
	`lastCreditReset` integer,
	`planStartDate` integer,
	`planEndDate` integer,
	`stripeCustomerId` text,
	`stripeSubscriptionId` text,
	`subscriptionStatus` text(20),
	`createdAt` integer DEFAULT (strftime('%s','now') * 1000),
	`updatedAt` integer DEFAULT (strftime('%s','now') * 1000)
);
--> statement-breakpoint
CREATE TABLE `verificationToken` (
	`identifier` text NOT NULL,
	`token` text NOT NULL,
	`expires` integer NOT NULL,
	PRIMARY KEY(`identifier`, `token`)
);
--> statement-breakpoint
CREATE TABLE `image` (
	`id` text PRIMARY KEY NOT NULL,
	`userId` text NOT NULL,
	`imageId` text NOT NULL,
	`state` text DEFAULT 'PROCESSING' NOT NULL,
	`metadata` text,
	`createdAt` integer,
	`updatedAt` integer,
	FOREIGN KEY (`userId`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `libraryImage` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`folderId` text NOT NULL,
	`userId` text NOT NULL,
	`url` text NOT NULL,
	`cloudflareUrl` text,
	`altText` text,
	`size` integer NOT NULL,
	`format` text NOT NULL,
	`width` integer,
	`height` integer,
	`createdAt` integer DEFAULT (strftime('%s','now') * 1000),
	`updatedAt` integer DEFAULT (strftime('%s','now') * 1000),
	FOREIGN KEY (`folderId`) REFERENCES `myFolder`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`userId`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `myFolder` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`userId` text NOT NULL,
	`createdAt` integer DEFAULT (strftime('%s','now') * 1000),
	`updatedAt` integer DEFAULT (strftime('%s','now') * 1000),
	FOREIGN KEY (`userId`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `creditLog` (
	`id` text PRIMARY KEY NOT NULL,
	`userId` text NOT NULL,
	`amount` integer NOT NULL,
	`balance` integer NOT NULL,
	`action` text NOT NULL,
	`description` text,
	`createdAt` integer DEFAULT (strftime('%s','now') * 1000),
	FOREIGN KEY (`userId`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `flexibleCreditLog` (
	`id` text PRIMARY KEY NOT NULL,
	`userId` text NOT NULL,
	`amount` integer NOT NULL,
	`balance` integer NOT NULL,
	`action` text NOT NULL,
	`description` text,
	`createdAt` integer DEFAULT (strftime('%s','now') * 1000),
	FOREIGN KEY (`userId`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `flexibleCredit` (
	`id` text PRIMARY KEY NOT NULL,
	`userId` text NOT NULL,
	`amount` integer DEFAULT 0 NOT NULL,
	`totalPurchased` integer DEFAULT 0 NOT NULL,
	`totalUsed` integer DEFAULT 0 NOT NULL,
	`createdAt` integer DEFAULT (strftime('%s','now') * 1000),
	`updatedAt` integer DEFAULT (strftime('%s','now') * 1000),
	FOREIGN KEY (`userId`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `invoice` (
	`id` text PRIMARY KEY NOT NULL,
	`userId` text NOT NULL,
	`stripeInvoiceId` text NOT NULL,
	`stripeSubscriptionId` text,
	`amount` integer NOT NULL,
	`currency` text DEFAULT 'usd' NOT NULL,
	`status` text NOT NULL,
	`billingReason` text,
	`periodStart` integer,
	`periodEnd` integer,
	`paymentMethod` text,
	`invoiceUrl` text,
	`invoicePdf` text,
	`metadata` text,
	`createdAt` integer DEFAULT (strftime('%s','now') * 1000),
	FOREIGN KEY (`userId`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `plan` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`monthlyCredits` integer NOT NULL,
	`storageLimit` integer NOT NULL,
	`price` integer,
	`features` text,
	`createdAt` integer DEFAULT (strftime('%s','now') * 1000),
	`updatedAt` integer DEFAULT (strftime('%s','now') * 1000)
);
--> statement-breakpoint
CREATE TABLE `feedback` (
	`id` text PRIMARY KEY NOT NULL,
	`userId` text,
	`type` text NOT NULL,
	`url` text,
	`sessionId` text,
	`messages` text,
	`targetMessage` text,
	`userFeedback` text,
	`createdAt` integer DEFAULT (strftime('%s','now') * 1000),
	FOREIGN KEY (`userId`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `authenticator_credentialID_unique` ON `authenticator` (`credentialID`);--> statement-breakpoint
CREATE UNIQUE INDEX `user_email_unique` ON `user` (`email`);--> statement-breakpoint
CREATE UNIQUE INDEX `user_stripeCustomerId_unique` ON `user` (`stripeCustomerId`);--> statement-breakpoint
CREATE UNIQUE INDEX `verificationToken_token_unique` ON `verificationToken` (`token`);--> statement-breakpoint
CREATE UNIQUE INDEX `image_imageId_unique` ON `image` (`imageId`);--> statement-breakpoint
CREATE INDEX `libraryImage_userId_idx` ON `libraryImage` (`userId`);--> statement-breakpoint
CREATE INDEX `libraryImage_folderId_idx` ON `libraryImage` (`folderId`);--> statement-breakpoint
CREATE INDEX `myFolder_userId_idx` ON `myFolder` (`userId`);--> statement-breakpoint
CREATE INDEX `creditLog_userId_idx` ON `creditLog` (`userId`);--> statement-breakpoint
CREATE INDEX `flexibleCreditLog_userId_idx` ON `flexibleCreditLog` (`userId`);--> statement-breakpoint
CREATE INDEX `flexibleCredit_userId_idx` ON `flexibleCredit` (`userId`);--> statement-breakpoint
CREATE UNIQUE INDEX `invoice_stripeInvoiceId_unique` ON `invoice` (`stripeInvoiceId`);--> statement-breakpoint
CREATE INDEX `invoice_userId_idx` ON `invoice` (`userId`);