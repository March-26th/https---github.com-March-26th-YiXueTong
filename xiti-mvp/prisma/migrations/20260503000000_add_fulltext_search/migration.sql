-- Add tsvector column for full-text search
ALTER TABLE "question" ADD COLUMN "content_plain_tsvector" tsvector;

-- Create GIN index for fast full-text search
CREATE INDEX "question_content_plain_tsvector_idx" ON "question" USING GIN ("content_plain_tsvector");

-- Create function to auto-update tsvector from content_plain
CREATE OR REPLACE FUNCTION "question_content_plain_tsvector_trigger"()
RETURNS trigger AS $$
BEGIN
  NEW."content_plain_tsvector" :=
    to_tsvector('simple', COALESCE(NEW."content_plain", ''));
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger to auto-update tsvector on INSERT or UPDATE
CREATE TRIGGER "question_content_plain_tsvector_update"
  BEFORE INSERT OR UPDATE OF "content_plain" ON "question"
  FOR EACH ROW
  EXECUTE FUNCTION "question_content_plain_tsvector_trigger"();

-- Backfill existing records
UPDATE "question" SET "content_plain_tsvector" =
  to_tsvector('simple', COALESCE("content_plain", ''))
WHERE "content_plain" IS NOT NULL;
