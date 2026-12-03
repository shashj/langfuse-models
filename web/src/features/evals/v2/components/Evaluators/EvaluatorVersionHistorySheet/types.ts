import type {
  EvalTemplateSourceCodeLanguage,
  EvalTemplateType,
  EvaluatorPromptMessage,
  ModelConfig,
} from "@langfuse/shared";

export type EvaluatorVersion = {
  id: string;
  version: number;
  createdAt: Date;
  type: EvalTemplateType;
  sourceCode: string | null;
  sourceCodeLanguage: EvalTemplateSourceCodeLanguage | null;
  promptMessages: EvaluatorPromptMessage[] | null;
  provider: string | null;
  model: string | null;
  modelParams: ModelConfig | null;
  /** The registry model this version follows, if any. */
  registryModelId?: string | null;
  vars: string[];
  variableMapping: unknown;
  outputDefinition: unknown;
  questions?: unknown;
  createdByUser: { name: string | null; email: string | null } | null;
};
