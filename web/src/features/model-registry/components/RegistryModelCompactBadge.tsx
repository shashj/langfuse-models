import { PopoverTrigger } from "@/src/components/ui/popover";
import { RegistryModelBadgeTrigger } from "@/src/features/model-registry/components/RegistryModelBadgeTrigger";
import { RegistryModelPopover } from "@/src/features/model-registry/components/RegistryModelPopover";
import { useRegistryModelMatch } from "@/src/features/model-registry/hooks/useRegistryModelMatches";

/**
 * The registry icon for a model name that is shown in a table cell: it says whether the model is
 * a registry model and opens what its entry sets. The generation or row carries no provider, so
 * the match is on the model id alone. Clicks stay inside, so a row that opens a view on click
 * does not open it from here.
 */
export function RegistryModelCompactBadge({
  projectId,
  model,
}: {
  projectId: string;
  model: string;
}) {
  const match = useRegistryModelMatch({ projectId, model });
  return (
    <span
      className="inline-flex shrink-0"
      role="presentation"
      onClick={(event) => event.stopPropagation()}
    >
      {match ? (
        <RegistryModelPopover
          projectId={projectId}
          match={match}
          modelName={model}
        >
          <PopoverTrigger asChild>
            <RegistryModelBadgeTrigger
              compact
              match={match}
              modelName={model}
            />
          </PopoverTrigger>
        </RegistryModelPopover>
      ) : null}
    </span>
  );
}
