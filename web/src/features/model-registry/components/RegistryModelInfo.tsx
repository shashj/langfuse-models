import type { ModelConfig } from "@langfuse/shared";

import { PopoverTrigger } from "@/src/components/ui/popover";
import { RegistryModelBadgeTrigger } from "@/src/features/model-registry/components/RegistryModelBadgeTrigger";
import { RegistryModelPopover } from "@/src/features/model-registry/components/RegistryModelPopover";
import { RegistryParamDifferences } from "@/src/features/model-registry/components/RegistryParamDifferences";
import { useRegistryModelMatch } from "@/src/features/model-registry/hooks/useRegistryModelMatches";
import { useRegistryParamDifferences } from "@/src/features/model-registry/hooks/useRegistryParamDifferences";
import { describeParams } from "@/src/features/model-registry/paramDifferences";
import type {
  RegistryMatch,
  RegistryMatchEntry,
} from "@/src/features/model-registry/registryMatchState";

/**
 * What the registry says about a model that something ran with: whether it is a registry model,
 * and, for something that holds its own copy of the parameters (an evaluator version, an
 * experiment run), those parameters and how they differ from the registry entry's defaults.
 * Without `modelParams` there is no copy to show, such as for a project default that is read
 * when it runs. `match` is for a caller that knows the entry better than its provider and model
 * do, such as a run that stored the entry's id.
 */
export function RegistryModelInfo({
  projectId,
  provider,
  model,
  modelParams,
  match: knownMatch,
}: {
  projectId: string;
  provider: string;
  model: string;
  modelParams?: ModelConfig | null;
  match?: RegistryMatch<RegistryMatchEntry>;
}) {
  const foundMatch = useRegistryModelMatch({ projectId, provider, model });
  const match = knownMatch ?? foundMatch;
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
