CREATE TABLE "journey" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"learner_id" text NOT NULL,
	"title" text NOT NULL,
	"active" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "phase" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"journey_id" uuid NOT NULL,
	"title" text NOT NULL,
	"position" integer NOT NULL,
	CONSTRAINT "phase_id_journeyId_unique" UNIQUE("id","journey_id")
);
--> statement-breakpoint
CREATE TABLE "phase_module" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"phase_id" uuid NOT NULL,
	"journey_id" uuid NOT NULL,
	"module_id" uuid NOT NULL,
	"position" integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE "journey" ADD CONSTRAINT "journey_learner_id_learner_id_fk" FOREIGN KEY ("learner_id") REFERENCES "public"."learner"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "phase" ADD CONSTRAINT "phase_journey_id_journey_id_fk" FOREIGN KEY ("journey_id") REFERENCES "public"."journey"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "phase_module" ADD CONSTRAINT "phase_module_journey_id_journey_id_fk" FOREIGN KEY ("journey_id") REFERENCES "public"."journey"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "phase_module" ADD CONSTRAINT "phase_module_module_id_course_module_id_fk" FOREIGN KEY ("module_id") REFERENCES "public"."course_module"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "phase_module" ADD CONSTRAINT "phase_module_phase_id_journey_id_phase_id_journey_id_fk" FOREIGN KEY ("phase_id","journey_id") REFERENCES "public"."phase"("id","journey_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "journey_learner_id_index" ON "journey" USING btree ("learner_id");--> statement-breakpoint
CREATE UNIQUE INDEX "journey_one_active_per_learner" ON "journey" USING btree ("learner_id") WHERE "journey"."active";--> statement-breakpoint
CREATE INDEX "phase_journey_id_position_index" ON "phase" USING btree ("journey_id","position");--> statement-breakpoint
CREATE UNIQUE INDEX "phase_module_journey_id_module_id_index" ON "phase_module" USING btree ("journey_id","module_id");--> statement-breakpoint
CREATE INDEX "phase_module_phase_id_position_index" ON "phase_module" USING btree ("phase_id","position");--> statement-breakpoint
CREATE INDEX "phase_module_module_id_index" ON "phase_module" USING btree ("module_id");--> statement-breakpoint
-- The partial unique index above allows at most one Active Journey per
-- Learner. This deferred trigger completes the rule: once a Learner has any
-- Journey, exactly one is active when the transaction commits.
CREATE FUNCTION "journey_require_one_active"() RETURNS trigger AS $$
DECLARE
	owner text;
	total integer;
	active_total integer;
BEGIN
	-- A Journey that changes owner leaves one Learner and joins another: both
	-- must be checked.
	FOR owner IN
		SELECT DISTINCT o FROM unnest(ARRAY[
			CASE WHEN TG_OP <> 'INSERT' THEN OLD.learner_id END,
			CASE WHEN TG_OP <> 'DELETE' THEN NEW.learner_id END
		]) AS o WHERE o IS NOT NULL
	LOOP
		SELECT count(*), count(*) FILTER (WHERE active)
			INTO total, active_total
			FROM "journey" WHERE learner_id = owner;
		IF total > 0 AND active_total <> 1 THEN
			RAISE EXCEPTION 'Learner % must have exactly one active journey, found % of %', owner, active_total, total
				USING ERRCODE = 'check_violation';
		END IF;
	END LOOP;
	RETURN NULL;
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER "journey_require_one_active"
	AFTER INSERT OR UPDATE OF "active", "learner_id" OR DELETE ON "journey"
	DEFERRABLE INITIALLY DEFERRED
	FOR EACH ROW EXECUTE FUNCTION "journey_require_one_active"();
