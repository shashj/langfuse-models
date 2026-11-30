-- Validates the existing rows of the foreign key that the previous migration added NOT VALID.
-- Every row passes: the old rule set the column to NULL instead of leaving a dangling id.
ALTER TABLE "prompts" VALIDATE CONSTRAINT "prompts_registry_model_id_fkey";
