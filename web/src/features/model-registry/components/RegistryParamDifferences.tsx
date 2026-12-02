import { Button } from "@/src/components/ui/button";

/**
 * Says how a copied model's parameters differ from a registry entry's defaults, and offers to
 * take the entry's when given a way to. A difference is stated, not warned about: the parameters may have been tuned
 * on purpose, and the copy does not remember what the entry said when it was made.
 */
export function RegistryParamDifferences({
  displayName,
  differences,
  onUseRegistryDefaults,
}: {
  displayName: string;
  differences: Array<{ label: string; own: string; registry: string }>;
  onUseRegistryDefaults?: () => void;
}) {
  return (
    <div className="text-muted-foreground flex flex-wrap items-center gap-x-2 text-xs">
      <span>
        Differs from the registry defaults of {displayName}:{" "}
        {differences
          .map((d) => `${d.label} ${d.own} (registry ${d.registry})`)
          .join(", ")}
        .
      </span>
      {onUseRegistryDefaults ? (
        <Button
          type="button"
          variant="link"
          size="xs"
          onClick={onUseRegistryDefaults}
        >
          Use registry defaults
        </Button>
      ) : null}
    </div>
  );
}
