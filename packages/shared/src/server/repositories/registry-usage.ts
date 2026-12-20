import { getClickhouseKysely } from "../query-ast/dialect";
import { queryClickhouseAst } from "../query-ast/exec";
import {
  aliasRef,
  anyIf,
  anyValue,
  count,
  groupUniqArray,
  ifNull,
  literal,
  mapFromArrays,
  mapValue,
  notEmpty,
  uniqExact,
  withoutDedup,
} from "../query-ast/extensions";
import { parseClickhouseUTCDateTimeFormat } from "./clickhouse";

/**
 * Where generations and embeddings are read from. Langfuse v4 writes them only to the events
 * tables, so a v4 user reads `events`. The legacy `observations` table stays empty for that data.
 */
export type RegistryUsageSource = "events" | "observations";

export type GenerationUsageRow = {
  /** The pricing definition the worker matched to the generation. */
  pricingModelId: string;
  /** The model name the generation was sent with; empty when none was recorded. */
  providedModelName: string;
  lastUsed: Date;
  generations: number;
};

const GENERATION_TYPES = [literal("GENERATION"), literal("EMBEDDING")];

/**
 * Generations and embeddings of a project in a time range, counted per matched pricing definition
 * and recorded model name.
 */
export async function getGenerationUsageByPricingModel(props: {
  projectId: string;
  source: RegistryUsageSource;
  pricingModelIds: string[];
  from: Date;
  to: Date;
}): Promise<GenerationUsageRow[]> {
  const { projectId, source, pricingModelIds, from, to } = props;
  const db = getClickhouseKysely();

  if (source === "observations") {
    const query = db
      .selectFrom("observations")
      .$call(
        withoutDedup(
          ["observations"],
          "uniqExact(id) counts each generation once across its row versions",
        ),
      )
      .select((eb) => [
        "internal_model_id as pricingModelId",
        ifNull(eb.ref("provided_model_name"), literal("")).as(
          "providedModelName",
        ),
        eb.fn.max("start_time").as("lastUsed"),
        uniqExact(eb.ref("id")).as("generations"),
      ])
      .where("type", "in", GENERATION_TYPES)
      .where("start_time", ">=", from)
      .where("start_time", "<=", to)
      .where("internal_model_id", "in", pricingModelIds)
      .groupBy((eb) => [
        eb.ref("internal_model_id"),
        ifNull(eb.ref("provided_model_name"), literal("")),
      ]);

    const rows = await queryClickhouseAst(query, {
      projectId,
      tags: { route: "modelRegistry.usage" },
      preferredClickhouseService: "ReadOnly",
    });

    return rows.map((row) => ({
      // The filter above keeps only rows that have a pricing definition.
      pricingModelId: row.pricingModelId ?? "",
      providedModelName: row.providedModelName,
      lastUsed: parseClickhouseUTCDateTimeFormat(row.lastUsed),
      generations: row.generations,
    }));
  }

  const query = db
    .selectFrom("events")
    .select((eb) => [
      "model_id as pricingModelId",
      "provided_model_name as providedModelName",
      eb.fn.max("start_time").as("lastUsed"),
      uniqExact(eb.ref("span_id")).as("generations"),
    ])
    .where("type", "in", GENERATION_TYPES)
    .where("start_time", ">=", from)
    .where("start_time", "<=", to)
    .where("model_id", "in", pricingModelIds)
    .groupBy(["model_id", "provided_model_name"]);

  const rows = await queryClickhouseAst(query, {
    projectId,
    tags: { route: "modelRegistry.usage" },
    preferredClickhouseService: "EventsReadOnly",
  });

  return rows.map((row) => ({
    pricingModelId: row.pricingModelId,
    providedModelName: row.providedModelName,
    lastUsed: parseClickhouseUTCDateTimeFormat(row.lastUsed),
    generations: row.generations,
  }));
}

export type ExperimentModelGroupRow = {
  provider: string;
  model: string;
  registryModelId: string;
  experiments: number;
  datasetIds: string[];
  lastRun: Date;
};

/**
 * In-app experiments of a project that started in a time range, counted per the provider, model
 * and registry id their run metadata records. An experiment is the set of events that share an
 * `experiment_id`; its metadata is the first non-empty one among them.
 */
export async function getExperimentModelGroups(props: {
  projectId: string;
  from: Date;
  to: Date;
}): Promise<ExperimentModelGroupRow[]> {
  const { projectId, from, to } = props;
  const db = getClickhouseKysely();

  const perExperiment = db
    .selectFrom("events")
    .select((eb) => [
      "experiment_id",
      anyValue(eb.ref("experiment_dataset_id")).as("datasetId"),
      anyIf(
        mapFromArrays(
          eb.ref("experiment_metadata_names"),
          eb.ref("experiment_metadata_values"),
        ),
        notEmpty(eb.ref("experiment_metadata_names")),
      ).as("metadata"),
      eb.fn.min("start_time").as("startedAt"),
    ])
    .where("experiment_id", "!=", literal(""))
    .where("start_time", ">=", from)
    .where("start_time", "<=", to)
    .groupBy("experiment_id");

  const recorded = (key: "provider" | "model" | "registry_model_id") =>
    mapValue<string>(
      aliasRef<Record<string, string>>("per_experiment.metadata"),
      literal(key),
    );

  const query = db
    .selectFrom(perExperiment.as("per_experiment"))
    .select((eb) => [
      recorded("provider").as("provider"),
      recorded("model").as("model"),
      recorded("registry_model_id").as("registryModelId"),
      count().as("experiments"),
      groupUniqArray(eb.ref("per_experiment.datasetId")).as("datasetIds"),
      eb.fn.max("per_experiment.startedAt").as("lastRun"),
    ])
    .groupBy([
      recorded("provider"),
      recorded("model"),
      recorded("registry_model_id"),
    ]);

  const rows = await queryClickhouseAst(query, {
    projectId,
    tags: { route: "modelRegistry.experimentUsage" },
    preferredClickhouseService: "EventsReadOnly",
  });

  return rows.map((row) => ({
    provider: row.provider,
    model: row.model,
    registryModelId: row.registryModelId,
    experiments: row.experiments,
    datasetIds: row.datasetIds,
    lastRun: parseClickhouseUTCDateTimeFormat(row.lastRun),
  }));
}
