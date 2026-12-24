ALTER TABLE `channels` ADD `reset_loop_period` text;--> statement-breakpoint
ALTER TABLE `channels` ADD `reset_loop_day` integer;--> statement-breakpoint
ALTER TABLE `channels` ADD `reset_loop_month` integer;--> statement-breakpoint
ALTER TABLE `channels` ADD `next_reset_at` integer;--> statement-breakpoint
CREATE INDEX `channels_next_reset_at_index` ON `channels` (`next_reset_at`);