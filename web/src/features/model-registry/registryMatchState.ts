type MatchableEntry = { provider: string; status: string };

/** What the registry badge and popover need of an entry: enough to name it and open it. */
export type RegistryMatchEntry = MatchableEntry & {
  id: string;
  displayName: string;
};

/**
 * How a model that is shown somewhere relates to the registry. `ambiguous` means several active
 * entries have the model id under different connections and the place that shows the model does
 * not say which one it is. Deprecated entries do not count against an active one: they are no
 * longer offered for new use.
 */
export type RegistryMatch<T extends MatchableEntry> =
  | { state: "registry"; entry: T }
  | { state: "deprecated"; entry: T }
  | { state: "ambiguous"; entries: T[] }
  | { state: "none" };

/**
 * Classifies the registry entries that name a model. `provider` narrows them to one connection
 * when the place that shows the model knows it.
 */
export function registryMatchState<T extends MatchableEntry>(
  entries: readonly T[],
  provider?: string,
): RegistryMatch<T> {
  const named = provider
    ? entries.filter((entry) => entry.provider === provider)
    : entries;
  const active = named.filter((entry) => entry.status === "active");
  if (active.length === 1) return { state: "registry", entry: active[0] };
  if (active.length > 1) return { state: "ambiguous", entries: active };
  if (named.length > 0) return { state: "deprecated", entry: named[0] };
  return { state: "none" };
}
