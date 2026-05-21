CREATE TABLE `medicines` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`salt` text NOT NULL,
	`type` text DEFAULT 'branded' NOT NULL,
	`branded_id` integer,
	`manufacturer` text,
	`mrp` real NOT NULL,
	`category` text,
	`dosage` text,
	`created_at` integer
);
--> statement-breakpoint
CREATE TABLE `partner_inventory` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`pharmacy_id` integer NOT NULL,
	`medicine_name` text NOT NULL,
	`generic_name` text,
	`dosage` text,
	`category` text,
	`mrp` real NOT NULL,
	`selling_price` real NOT NULL,
	`stock` integer DEFAULT 0,
	`min_stock_alert` integer DEFAULT 10,
	`expiry_date` text,
	`availability` integer DEFAULT true,
	`created_at` integer,
	`updated_at` integer
);
--> statement-breakpoint
CREATE TABLE `partner_pharmacies` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`owner_email` text NOT NULL,
	`owner_name` text NOT NULL,
	`password_hash` text NOT NULL,
	`pharmacy_name` text NOT NULL,
	`pharmacy_type` text DEFAULT 'retail',
	`address` text NOT NULL,
	`phone` text,
	`lat` real,
	`lng` real,
	`open_time` text DEFAULT '09:00',
	`close_time` text DEFAULT '21:00',
	`open_days` text DEFAULT 'Mon-Sat',
	`logo` text DEFAULT 'generic',
	`rating` real DEFAULT 4,
	`is_verified` integer DEFAULT false,
	`is_active` integer DEFAULT true,
	`created_at` integer
);
--> statement-breakpoint
CREATE UNIQUE INDEX `partner_pharmacies_owner_email_unique` ON `partner_pharmacies` (`owner_email`);--> statement-breakpoint
CREATE TABLE `pharmacies` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`lat` real NOT NULL,
	`lng` real NOT NULL,
	`address` text NOT NULL,
	`phone` text,
	`type` text DEFAULT 'retail',
	`rating` real DEFAULT 4.2,
	`open_now` integer DEFAULT true,
	`logo` text
);
--> statement-breakpoint
CREATE TABLE `pharmacy_medicines` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`pharmacy_id` integer NOT NULL,
	`medicine_id` integer NOT NULL,
	`price` real NOT NULL,
	`availability` integer DEFAULT true,
	`delivery_eta` text,
	`stock` integer DEFAULT 100
);
--> statement-breakpoint
CREATE TABLE `prescriptions` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` text NOT NULL,
	`file_url` text,
	`file_name` text,
	`medicines_detected` text,
	`status` text DEFAULT 'pending',
	`created_at` integer
);
--> statement-breakpoint
CREATE TABLE `savings_history` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` text NOT NULL,
	`medicine_name` text NOT NULL,
	`original_price` real NOT NULL,
	`saved_price` real NOT NULL,
	`amount_saved` real NOT NULL,
	`pharmacy_name` text,
	`created_at` integer
);
--> statement-breakpoint
CREATE TABLE `searches` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` text,
	`query` text NOT NULL,
	`type` text DEFAULT 'compare',
	`results_count` integer DEFAULT 0,
	`created_at` integer
);
--> statement-breakpoint
CREATE TABLE `account` (
	`id` text PRIMARY KEY NOT NULL,
	`account_id` text NOT NULL,
	`provider_id` text NOT NULL,
	`user_id` text NOT NULL,
	`access_token` text,
	`refresh_token` text,
	`id_token` text,
	`access_token_expires_at` integer,
	`refresh_token_expires_at` integer,
	`scope` text,
	`password` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `account_userId_idx` ON `account` (`user_id`);--> statement-breakpoint
CREATE TABLE `session` (
	`id` text PRIMARY KEY NOT NULL,
	`expires_at` integer NOT NULL,
	`token` text NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer NOT NULL,
	`ip_address` text,
	`user_agent` text,
	`user_id` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `session_token_unique` ON `session` (`token`);--> statement-breakpoint
CREATE INDEX `session_userId_idx` ON `session` (`user_id`);--> statement-breakpoint
CREATE TABLE `user` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`email` text NOT NULL,
	`email_verified` integer DEFAULT false NOT NULL,
	`image` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `user_email_unique` ON `user` (`email`);--> statement-breakpoint
CREATE TABLE `verification` (
	`id` text PRIMARY KEY NOT NULL,
	`identifier` text NOT NULL,
	`value` text NOT NULL,
	`expires_at` integer NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `verification_identifier_idx` ON `verification` (`identifier`);