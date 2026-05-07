-- Step 1: Create BankScope enum
CREATE TYPE "BankScope" AS ENUM ('PERSONAL', 'SCHOOL', 'PUBLIC');

-- Step 2: Create question_bank table
CREATE TABLE "question_bank" (
    "id" TEXT NOT NULL,
    "question_id" TEXT NOT NULL,
    "scope_type" "BankScope" NOT NULL,
    "scope_id" TEXT NOT NULL DEFAULT '',
    "added_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "question_bank_pkey" PRIMARY KEY ("id")
);

-- Step 3: Add foreign key constraint
ALTER TABLE "question_bank" ADD CONSTRAINT "question_bank_question_id_fkey"
    FOREIGN KEY ("question_id") REFERENCES "question"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Step 4: Create unique constraint and indexes
ALTER TABLE "question_bank" ADD CONSTRAINT "question_bank_question_id_scope_type_scope_id_key"
    UNIQUE ("question_id", "scope_type", "scope_id");
CREATE INDEX "question_bank_scope_type_scope_id_idx" ON "question_bank"("scope_type", "scope_id");
CREATE INDEX "question_bank_question_id_idx" ON "question_bank"("question_id");

-- Step 5: Migrate existing visibility data into question_bank
-- PERSONAL: all questions with visibility = 'PRIVATE'
INSERT INTO "question_bank" ("id", "question_id", "scope_type", "scope_id", "added_by")
SELECT
    CONCAT('qb-personal-', q."id"),
    q."id",
    'PERSONAL',
    q."creator_id",
    q."creator_id"
FROM "question" q
WHERE q."visibility" = 'PRIVATE';

-- SCHOOL: all questions with visibility = 'SCHOOL'
INSERT INTO "question_bank" ("id", "question_id", "scope_type", "scope_id", "added_by")
SELECT
    CONCAT('qb-school-', q."id"),
    q."id",
    'SCHOOL',
    CAST(q."school_id" AS TEXT),
    q."creator_id"
FROM "question" q
WHERE q."visibility" = 'SCHOOL' AND q."school_id" IS NOT NULL;

-- PUBLIC: all questions with visibility = 'PUBLIC'
INSERT INTO "question_bank" ("id", "question_id", "scope_type", "scope_id", "added_by")
SELECT
    CONCAT('qb-public-', q."id"),
    q."id",
    'PUBLIC',
    '',
    q."creator_id"
FROM "question" q
WHERE q."visibility" = 'PUBLIC';

-- Step 6: Drop visibility column from question
ALTER TABLE "question" DROP COLUMN "visibility";

-- Step 7: Drop old QuestionVisibility enum
DROP TYPE "QuestionVisibility";
