import { SwitchInput } from "@/src/components/design-system/SwitchInput/SwitchInput";

/**
 * Lets an evaluator follow the registry entry for its model: it then runs on the entry's current
 * connection, model and default parameters, not on the copy it was saved with.
 */
export function FollowRegistryModelSwitch({
  displayName,
  currentParams,
  withParameters = true,
  checked,
  disabled,
  onCheckedChange,
}: {
  displayName: string;
  /** False for a model that has no parameters, such as a decision model. */
  withParameters?: boolean;
  /** The entry's parameters as they are now, shown while following: the evaluator's own copy may be older. */
  currentParams?: Array<{ label: string; value: string }>;
  checked: boolean;
  disabled?: boolean;
  onCheckedChange: (checked: boolean) => void;
}) {
  return (
    <SwitchInput
      id="follow-registry-model"
      description={
        checked
          ? `Follows ${displayName} in the registry: it runs on the entry's current ${withParameters ? `connection, model and parameters${describeCurrent(currentParams)}. Changing the parameters here stops following.` : "connection and model. Choosing another model here stops following."}`
          : `Follow ${displayName} in the registry, so later changes to its ${withParameters ? "connection, model and default parameters" : "connection and model"} apply to this evaluator. Without it the evaluator keeps a copy.`
      }
      checked={checked}
      disabled={disabled}
      onCheckedChange={onCheckedChange}
    />
  );
}

function describeCurrent(
  params: Array<{ label: string; value: string }> | undefined,
) {
  if (!params) return "";
  if (params.length === 0) return " (no parameters set)";
  return ` (${params.map(({ label, value }) => `${label} ${value}`).join(", ")})`;
}
