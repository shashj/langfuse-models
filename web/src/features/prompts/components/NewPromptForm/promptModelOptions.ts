import { NO_MODEL } from "./promptModelFormValues";

/**
 * The options of the prompt form's model select. "No model" is not a search result, so it is only
 * offered while the list is not being searched. Deprecated models are not offered for a new
 * version; one that is already chosen stays shown through the select's value instead.
 */
export function promptModelOptions(
  models: readonly {
    id: string;
    displayName: string;
    provider: string;
    status: string;
  }[],
  query: string,
) {
  return [
    ...(query ? [] : [{ value: NO_MODEL, label: "No model" }]),
    ...models
      .filter((model) => model.status === "active")
      .map((model) => ({
        value: model.id,
        label: `${model.displayName} (${model.provider})`,
      })),
  ];
}
