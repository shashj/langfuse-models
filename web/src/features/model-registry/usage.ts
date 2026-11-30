export type RegistryModelUsage = {
  lastUsed: Date | null;
  generationsInWindow: number;
  /**
   * The model names of the other entries that share this entry's pricing definition. A generation
   * with one of those names belongs to that entry, so it is not counted here and the link to the
   * generations leaves it out.
   */
  otherModelNames: string[];
};

export type RegistryExperimentUsage = {
  experiments: number;
  datasets: number;
  lastRun: Date | null;
  /**
   * True when a run counted for this entry was recorded under a provider or model other than the
   * entry's current ones, because the entry was edited afterwards. Only the registry id the run
   * stored still finds such a run, so the link to the experiments filters on the id then.
   */
  underOtherName: boolean;
};
