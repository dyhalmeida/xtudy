ALTER TYPE "public"."purchase_kind" ADD VALUE 'rest_day';--> statement-breakpoint
ALTER TABLE "purchase" ADD COLUMN "scheduled_day" date;--> statement-breakpoint
ALTER TABLE "purchase" ADD CONSTRAINT "purchase_only_rest_days_are_scheduled" CHECK ("purchase"."kind" <> 'reward' or "purchase"."scheduled_day" is null);