import { LLMAdapter } from "@langfuse/shared";

const OPENAI_EMBEDDING_MODELS = [
  "text-embedding-3-small",
  "text-embedding-3-large",
  "text-embedding-ada-002",
];
// gecko is retired; these batch the several texts setup embeds per request.
// Vertex serves gemini-embedding-2 only on global/multi-region endpoints.
const GOOGLE_AI_STUDIO_EMBEDDING_MODELS = [
  "gemini-embedding-001",
  "gemini-embedding-2",
];
const VERTEX_AI_EMBEDDING_MODELS = ["gemini-embedding-001"];

/**
 * The embedding models a connection serves by default. Adapters with no embeddings API, and
 * OpenAI-compatible hosts, which name their own models, have none.
 */
export function embeddingModelsFor({
  adapter,
  baseURL,
}: {
  adapter: string;
  baseURL?: string | null;
}) {
  // OpenAI and its data-residency hosts; compatible hosts and Azure deployments name models themselves.
  if (adapter === LLMAdapter.OpenAI)
    return !baseURL ||
      (URL.canParse(baseURL) &&
        /(^|\.)api\.openai\.com$/.test(
          new URL(baseURL).hostname.replace(/\.$/, ""),
        ))
      ? OPENAI_EMBEDDING_MODELS
      : [];
  if (adapter === LLMAdapter.GoogleAIStudio)
    return GOOGLE_AI_STUDIO_EMBEDDING_MODELS;
  if (adapter === LLMAdapter.VertexAI) return VERTEX_AI_EMBEDDING_MODELS;
  return [];
}
