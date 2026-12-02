-- Every registry model was a chat model until entries got kinds. Two shapes were already in the
-- registry under that default and are not chat only: the decision models that text adapters
-- serve, which also chat, and embedding models, recognised by name as the Topics setup does.
-- Nobody could have set a kind by hand yet, so this cannot overwrite a decision.
UPDATE "registry_models"
SET "kinds" = ARRAY['embedding']::TEXT[]
WHERE "model_id" ILIKE '%embed%';

UPDATE "registry_models"
SET "kinds" = ARRAY['chat', 'decision']::TEXT[]
WHERE "model_id" IN ('gpt-6-luna', 'gemini-decision-1');
