CREATE TABLE "lesson_completion" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"learner_id" text NOT NULL,
	"lesson_id" uuid NOT NULL,
	"study_day" date NOT NULL,
	"xp" integer NOT NULL,
	"study_time_seconds" integer NOT NULL,
	"completed_at" timestamp with time zone NOT NULL,
	CONSTRAINT "lesson_completion_xp_positive" CHECK ("lesson_completion"."xp" >= 1),
	CONSTRAINT "lesson_completion_study_time_not_negative" CHECK ("lesson_completion"."study_time_seconds" >= 0)
);
--> statement-breakpoint
ALTER TABLE "lesson_completion" ADD CONSTRAINT "lesson_completion_learner_id_learner_id_fk" FOREIGN KEY ("learner_id") REFERENCES "public"."learner"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lesson_completion" ADD CONSTRAINT "lesson_completion_lesson_id_lesson_id_fk" FOREIGN KEY ("lesson_id") REFERENCES "public"."lesson"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "lesson_completion_lesson_id_index" ON "lesson_completion" USING btree ("lesson_id");--> statement-breakpoint
CREATE INDEX "lesson_completion_learner_id_study_day_index" ON "lesson_completion" USING btree ("learner_id","study_day");