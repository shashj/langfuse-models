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
  followsRegistry = false,
  match: knownMatch,
}: {
  projectId: string;
  provider: string;
  model: string;
  modelParams?: ModelConfig | null;
  /**
   * The copy belongs to something that follows the registry entry: it runs on the entry as it is
   * when it runs, so the copy is only what the entry was when it was saved.
   */
  followsRegistry?: boolean;
  match?: RegistryMatch<RegistryMatchEntry>;
}) {
  const foundMatch = useRegistryModelMatch({ projectId, provider, model });
  const match = knownMatch ?? foundMatch;
  const isCopy = modelParams !== undefined;
  const differences = useRegistryParamDifferences({
    projectId,
    provider: isCopy && !followsRegistry ? provider : "",
    model: isCopy && !followsRegistry ? model : "",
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
      {followsRegistry ? (
        <p className="text-muted-foreground text-xs">
          Follows this registry model: it runs on the entry&apos;s current{" "}
          {isCopy
            ? "connection, model and parameters."
            : "connection and model."}
          {isCopy
            ? ` Saved with: ${params.length === 0 ? "no model parameters" : params.map(({ label, value }) => `${label} ${value}`).join(", ")}.`
            : ""}
        </p>
      ) : null}
      {isCopy && !followsRegistry ? (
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
