ALTER TABLE "winners"
  ADD COLUMN "team_name" VARCHAR(120),
  ADD COLUMN "members" JSONB NOT NULL DEFAULT '[]'::jsonb,
  ALTER COLUMN "name" DROP NOT NULL,
  ALTER COLUMN "class_name" DROP NOT NULL;

ALTER TABLE "winners"
  ADD CONSTRAINT "winners_entry_type_check"
  CHECK (
    ("event_slug" IN ('tech-talk', 'debugging-war') AND "position" = 1 AND "name" IS NOT NULL AND "class_name" IS NOT NULL AND "team_name" IS NULL AND jsonb_array_length("members") = 0)
    OR
    ("event_slug" IN ('tech-debate', 'startup-pitch-battle') AND "position" BETWEEN 1 AND 3 AND "name" IS NULL AND "class_name" IS NULL AND "team_name" IS NOT NULL AND jsonb_array_length("members") = 3)
  );
