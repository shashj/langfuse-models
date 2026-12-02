import { useEffect, useRef } from "react";

import type { ModelParamsContext } from "@/src/components/ModelParameters";
import type { RegistryModelRow } from "@/src/features/model-registry/validation";
import { api } from "@/src/utils/api";

/**
 * Starts a model that a user picks in a provider and model form from its registry entry's default
 * parameters. Wrap the form's `updateModelParamValue` with the returned function: once a change
 * of provider or model has settled on a model the connections offer, its registry entry (added if
 * missing) is passed to `onEntry`, or null when there is none. Models loaded into the form, such
 * as a saved one, are not touched, because they do not go through the wrapped function.
 *
 * A change of provider makes the form choose its model itself a moment later, so the entry is
 * looked up once the selection is a valid combination rather than at the change.
 */
export function useRegistryDefaultsOnModelChange({
  projectId,
  provider,
  model,
  providerModelCombinations,
  onEntry,
}: {
  projectId: string;
  provider: string;
  model: string;
  providerModelCombinations: string[];
  onEntry: (entry: RegistryModelRow | null) => void;
}) {
  const utils = api.useUtils();
  const changedByUser = useRef(false);
  const offered = providerModelCombinations.includes(`${provider}: ${model}`);

  useEffect(() => {
    if (!changedByUser.current || !offered) return;
    changedByUser.current = false;
    let stale = false;
    utils.modelRegistry.resolve
      .fetch({ projectId, provider, modelId: model })
      .catch(() => null)
      .then((entry) => {
        if (!stale) onEntry(entry);
      });
    return () => {
      stale = true;
    };
  }, [provider, model, offered, projectId, utils, onEntry]);

  return (
    update: ModelParamsContext["updateModelParamValue"],
  ): ModelParamsContext["updateModelParamValue"] =>
    (key, value) => {
      if (key === "provider" || key === "model") changedByUser.current = true;
      update(key, value);
    };
}
