-- Validates the foreign key that the previous migration added NOT VALID. Every existing row has a
-- NULL registry_model_id, so nothing can fail here.
ALTER TABLE "evaluator_versions" VALIDATE CONSTRAINT "evaluator_versions_registry_model_id_fkey";
