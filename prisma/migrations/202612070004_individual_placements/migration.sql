ALTER TABLE "winners" DROP CONSTRAINT "winners_entry_type_check";

ALTER TABLE "winners"
  ADD CONSTRAINT "winners_entry_type_check"
  CHECK (
    ("event_slug" IN ('tech-talk', 'debugging-war') AND "position" BETWEEN 1 AND 3 AND "name" IS NOT NULL AND "class_name" IS NOT NULL AND "team_name" IS NULL AND jsonb_array_length("members") = 0)
    OR
    ("event_slug" IN ('tech-debate', 'startup-pitch-battle') AND "position" BETWEEN 1 AND 3 AND "name" IS NULL AND "class_name" IS NULL AND "team_name" IS NOT NULL AND jsonb_array_length("members") = 3)
  );
