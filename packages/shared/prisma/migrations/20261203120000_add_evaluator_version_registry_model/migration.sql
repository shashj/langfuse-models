-- An evaluator version can follow a registry model: the worker then runs it on the entry's current
-- connection, model and default parameters instead of the copy stored on the version.
--
-- NO ACTION (not SET NULL) so that deleting an entry a version follows is refused, as for prompts;
-- it is checked at the end of the statement, so deleting a project, which cascades to both tables,
-- does not depend on which table the cascade reaches first.
--
-- The column is new and every row is NULL, but the constraint is still added NOT VALID to keep the
-- lock short; the next migration validates it.
ALTER TABLE "evaluator_versions" ADD COLUMN "registry_model_id" TEXT;

-- CreateIndex
CREATE INDEX "evaluator_versions_registry_model_id_idx" ON "evaluator_versions"("registry_model_id");

-- AddForeignKey
ALTER TABLE "evaluator_versions" ADD CONSTRAINT "evaluator_versions_registry_model_id_fkey" FOREIGN KEY ("registry_model_id") REFERENCES "registry_models"("id") ON DELETE NO ACTION ON UPDATE CASCADE NOT VALID;
