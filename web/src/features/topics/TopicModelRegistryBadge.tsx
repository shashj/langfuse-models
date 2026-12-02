import { PopoverTrigger } from "@/src/components/ui/popover";
import { type JudgeModel } from "@/src/features/evals/v2/judgeModel";
import { RegistryModelBadgeTrigger } from "@/src/features/model-registry/components/RegistryModelBadgeTrigger";
import { RegistryModelPopover } from "@/src/features/model-registry/components/RegistryModelPopover";
import { useRegistryModelMatch } from "@/src/features/model-registry/hooks/useRegistryModelMatches";

/**
 * Says whether the model of a Topics slot is a registry model, and opens what its entry sets.
 * The slot knows the connection, so the match is on provider and model together.
 */
export function TopicModelRegistryBadge({
  projectId,
  model,
}: {
  projectId: string;
  model: JudgeModel;
}) {
  const match = useRegistryModelMatch({
    projectId,
    provider: model.provider,
    model: model.model,
  });
  return (
    <span className="inline-flex shrink-0">
      {match ? (
        <RegistryModelPopover
          projectId={projectId}
          match={match}
          modelName={model.model}
        >
          <PopoverTrigger asChild>
            <RegistryModelBadgeTrigger match={match} modelName={model.model} />
          </PopoverTrigger>
        </RegistryModelPopover>
      ) : null}
    </span>
  );
}
