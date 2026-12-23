CREATE TYPE "public"."purchase_kind" AS ENUM('reward');--> statement-breakpoint
CREATE TYPE "public"."reward_icon" AS ENUM('tv', 'gamepad', 'bed', 'bag', 'clapperboard', 'monitor', 'gift');--> statement-breakpoint
CREATE TABLE "purchase" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"learner_id" text NOT NULL,
	"kind" "purchase_kind" NOT NULL,
	"reward_id" uuid,
	"item_name" text NOT NULL,
	"price_paid_xp" integer NOT NULL,
	"purchased_at" timestamp with time zone NOT NULL,
	"purchase_day" date NOT NULL,
	"cancelled_at" timestamp with time zone,
	CONSTRAINT "purchase_price_paid_positive" CHECK ("purchase"."price_paid_xp" >= 1)
);
--> statement-breakpoint
CREATE TABLE "reward" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"learner_id" text NOT NULL,
	"name" text NOT NULL,
	"icon" "reward_icon" NOT NULL,
	"price_xp" integer NOT NULL,
	"min_study_minutes_today" integer,
	"allowed_weekdays" integer[],
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "reward_price_positive" CHECK ("reward"."price_xp" >= 1),
	CONSTRAINT "reward_min_study_minutes_positive" CHECK ("reward"."min_study_minutes_today" >= 1),
	CONSTRAINT "reward_allowed_weekdays_valid" CHECK (cardinality("reward"."allowed_weekdays") >= 1 and "reward"."allowed_weekdays" <@ array[0, 1, 2, 3, 4, 5, 6])
);
--> statement-breakpoint
ALTER TABLE "learner" ADD COLUMN "starter_rewards_seeded_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "purchase" ADD CONSTRAINT "purchase_learner_id_learner_id_fk" FOREIGN KEY ("learner_id") REFERENCES "public"."learner"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase" ADD CONSTRAINT "purchase_reward_id_reward_id_fk" FOREIGN KEY ("reward_id") REFERENCES "public"."reward"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reward" ADD CONSTRAINT "reward_learner_id_learner_id_fk" FOREIGN KEY ("learner_id") REFERENCES "public"."learner"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "purchase_learner_id_purchased_at_index" ON "purchase" USING btree ("learner_id","purchased_at");--> statement-breakpoint
CREATE INDEX "purchase_reward_id_index" ON "purchase" USING btree ("reward_id");--> statement-breakpoint
CREATE INDEX "reward_learner_id_index" ON "reward" USING btree ("learner_id");