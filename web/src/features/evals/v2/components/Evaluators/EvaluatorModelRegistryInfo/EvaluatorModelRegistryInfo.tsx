import type { ModelConfig } from "@langfuse/shared";

import { PopoverTrigger } from "@/src/components/ui/popover";
import { RegistryModelBadgeTrigger } from "@/src/features/model-registry/components/RegistryModelBadgeTrigger";
import { RegistryModelPopover } from "@/src/features/model-registry/components/RegistryModelPopover";
import { RegistryParamDifferences } from "@/src/features/model-registry/components/RegistryParamDifferences";
import { useRegistryModelMatch } from "@/src/features/model-registry/hooks/useRegistryModelMatches";
import { useRegistryParamDifferences } from "@/src/features/model-registry/hooks/useRegistryParamDifferences";
import { describeParams } from "@/src/features/model-registry/paramDifferences";

/**
 * What the registry says about the model an evaluator version ran with: whether it is a registry
 * model, and, for a version that holds its own copy of the parameters, those parameters and how
 * they differ from the registry entry's defaults. Without `modelParams` the version reads its
 * model's settings when it runs (the project default), so there is no copy to show.
 */
export function EvaluatorModelRegistryInfo({
  projectId,
  provider,
  model,
  modelParams,
}: {
  projectId: string;
  provider: string;
  model: string;
  modelParams?: ModelConfig | null;
}) {
  const match = useRegistryModelMatch({ projectId, provider, model });
  const isCopy = modelParams !== undefined;
  const differences = useRegistryParamDifferences({
    projectId,
    provider: isCopy ? provider : "",
    model: isCopy ? model : "",
    modelParams: modelParams ?? null,
  });
  const params = describeParams(modelParams);

  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      {match ? (
        <RegistryModelPopover
          projectId={projectId}
          match={match}
          modelName={model}
        >
          <PopoverTrigger asChild>
            <RegistryModelBadgeTrigger match={match} modelName={model} />
          </PopoverTrigger>
        </RegistryModelPopover>
      ) : null}
      {isCopy ? (
        <p className="text-muted-foreground text-xs">
          {params.length === 0
            ? "No model parameters set."
            : `Parameters: ${params.map(({ label, value }) => `${label} ${value}`).join(", ")}.`}
        </p>
      ) : null}
      {differences ? (
        <RegistryParamDifferences
          displayName={differences.displayName}
          differences={differences.differences}
        />
      ) : null}
    </div>
  );
}
