-- Written by hand: who signed up after 0001 was applied, while the version before 0.3.0 was still running.
INSERT INTO "people" ("user_id") SELECT "id" FROM "users" ON CONFLICT ("user_id") DO NOTHING;
