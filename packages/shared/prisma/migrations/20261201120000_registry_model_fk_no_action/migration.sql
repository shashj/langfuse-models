-- A prompt version that uses a registry model must keep it. The foreign key cleared the model
-- (ON DELETE SET NULL) when the registry entry was deleted, so a prompt saved while the app was
-- deleting the entry lost its model without a word. NO ACTION refuses the delete instead. It is
-- checked at the end of the statement, so deleting a project, which cascades to both tables, does
-- not depend on which table the cascade reaches first (RESTRICT would).
--
-- NOT VALID keeps the lock short: existing rows are not scanned here, only new changes are
-- checked. The next migration validates the existing rows without blocking writes.
ALTER TABLE "prompts" DROP CONSTRAINT "prompts_registry_model_id_fkey";
ALTER TABLE "prompts" ADD CONSTRAINT "prompts_registry_model_id_fkey" FOREIGN KEY ("registry_model_id") REFERENCES "registry_models"("id") ON DELETE NO ACTION ON UPDATE CASCADE NOT VALID;
