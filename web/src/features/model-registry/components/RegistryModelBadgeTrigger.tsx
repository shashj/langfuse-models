import { forwardRef, type ComponentPropsWithoutRef } from "react";

import { Boxes } from "@langfuse/icons";

import { Badge } from "@/src/components/design-system/Badge/Badge";
import type { RegistryLookupEntry } from "@/src/features/model-registry/hooks/useRegistryModelMatches";
import type { RegistryMatch } from "@/src/features/model-registry/registryMatchState";
import { cn } from "@/src/utils/tailwind";

type Match = RegistryMatch<RegistryLookupEntry>;

const BADGES = {
  registry: { text: "Registry", color: "filled" },
  deprecated: { text: "Deprecated", color: "warning" },
  none: { text: "Not in registry", color: "outline" },
} as const;

function getBadge(match: Match) {
  if (match.state === "ambiguous") {
    return {
      text: `${match.entries.length} registry models`,
      color: "outline" as const,
    };
  }
  return BADGES[match.state];
}

/**
 * The trigger of a registry badge: says that a model is a registry model, or that it is
 * deprecated, is in the registry under several connections, or is not in the registry. Place it in
 * a `PopoverTrigger` inside `RegistryModelPopover`.
 */
export const RegistryModelBadgeTrigger = forwardRef<
  HTMLButtonElement,
  {
    match: Match;
    modelName: string;
    /** Only the registry icon, for a table cell or a dense list. The badge text is its title. */
    compact?: boolean;
  } & Omit<ComponentPropsWithoutRef<"button">, "children" | "className">
>(({ match, modelName, compact = false, ...buttonProps }, ref) => {
  const badge = getBadge(match);
  if (compact) {
    return (
      <button
        {...buttonProps}
        ref={ref}
        type="button"
        className="inline-flex shrink-0 items-center"
        title={badge.text}
        aria-label={`Registry details of ${modelName}`}
      >
        <Boxes
          size="sm"
          color={match.state === "deprecated" ? "inherit" : "muted"}
          __rawClassName={cn(
            match.state === "deprecated" && "text-dark-yellow",
            match.state === "none" && "opacity-50",
          )}
        />
      </button>
    );
  }
  return (
    <button
      {...buttonProps}
      ref={ref}
      type="button"
      className="inline-flex max-w-full"
      aria-label={`Registry details of ${modelName}`}
    >
      <Badge text={badge.text} color={badge.color} interactive />
    </button>
  );
});
RegistryModelBadgeTrigger.displayName = "RegistryModelBadgeTrigger";
