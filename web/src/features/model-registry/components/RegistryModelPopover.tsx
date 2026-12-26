import Link from "next/link";
import { useState, type ReactNode } from "react";

import { Popover, PopoverContent } from "@/src/components/ui/popover";
import { registryModelsHref } from "@/src/features/model-registry/registryHref";
import {
  MODEL_KIND_LABELS,
  modelHasKind,
} from "@/src/features/model-registry/modelKinds";
import { getCapabilityState } from "@/src/features/model-registry/capabilityState";
import { getConnectionProblem } from "@/src/features/model-registry/connectionProblem";
import { describeParams } from "@/src/features/model-registry/paramDifferences";
import type {
  RegistryMatch,
  RegistryMatchEntry,
} from "@/src/features/model-registry/registryMatchState";
import {
  CAPABILITY_KEYS,
  CAPABILITY_LABELS,
} from "@/src/features/model-registry/validation";
import { api } from "@/src/utils/api";

type Match = RegistryMatch<RegistryMatchEntry>;

const CAPABILITY_STATE_TEXT = {
  supported: "Supported",
  unsupported: "Not supported",
  unknown: "Not set",
} as const;

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex gap-2 text-sm">
      <span className="text-muted-foreground w-28 shrink-0">{label}</span>
      <span className="min-w-0 break-words">{value}</span>
    </div>
  );
}

/** What a registry entry sets for a model: its parameters, limits, capabilities, pricing. */
function RegistryModelDetails({
  projectId,
  entry,
}: {
  projectId: string;
  entry: RegistryMatchEntry;
}) {
  const model = api.modelRegistry.getById.useQuery(
    { projectId, id: entry.id },
    { refetchOnWindowFocus: false, retry: false },
  );
  if (model.isPending) {
    return <p className="text-muted-foreground text-sm">Loading…</p>;
  }
  if (model.isError) {
    return (
      <p className="text-muted-foreground text-sm">
        The registry entry could not be read.
      </p>
    );
  }
  const data = model.data;
  const params = describeParams(data.defaultParams);
  const connectionProblem = getConnectionProblem(data);
  return (
    <div className="flex flex-col gap-1.5">
      <div>
        <p className="font-bold">{data.displayName}</p>
        <p className="text-muted-foreground text-xs">
          {data.provider} · {data.modelId}
        </p>
      </div>
      <Row
        label="Kinds"
        value={data.kinds.map((kind) => MODEL_KIND_LABELS[kind]).join(", ")}
      />
      <Row label="Status" value={data.status} />
      <Row
        label="Connection"
        value={
          connectionProblem?.summary ??
          (data.connectionScope === "organization"
            ? "Can run, on the organization's connection"
            : "Can run")
        }
      />
      {modelHasKind(data.kinds, "embedding") ? (
        <>
          <Row
            label="Dimensions"
            value={
              data.details?.embedding?.dimensions
                ? String(data.details.embedding.dimensions)
                : "Not set"
            }
          />
          <Row
            label="Max input"
            value={
              data.details?.embedding?.maxInputTokens
                ? `${data.details.embedding.maxInputTokens} tokens`
                : "Not set"
            }
          />
        </>
      ) : null}
      {modelHasKind(data.kinds, "chat") ? (
        <>
          <Row
            label="Context window"
            value={
              data.contextWindow ? `${data.contextWindow} tokens` : "Not set"
            }
          />
          <Row
            label="Max output"
            value={
              data.maxOutputTokens
                ? `${data.maxOutputTokens} tokens`
                : "Not set"
            }
          />
          {CAPABILITY_KEYS.map((key) => (
            <Row
              key={key}
              label={CAPABILITY_LABELS[key]}
              value={
                CAPABILITY_STATE_TEXT[
                  getCapabilityState(data.capabilities, key)
                ]
              }
            />
          ))}
        </>
      ) : null}
      <Row
        label="Pricing"
        value={data.pricingModel?.modelName ?? "No pricing definition"}
      />
      {modelHasKind(data.kinds, "chat") && params.length === 0 ? (
        <Row label="Default params" value="None set" />
      ) : null}
      {modelHasKind(data.kinds, "chat")
        ? params.map(({ label, value }) => (
            <Row key={label} label={label} value={value} />
          ))
        : null}
    </div>
  );
}

function RegistryMatchContent({
  projectId,
  match,
  modelName,
}: {
  projectId: string;
  match: Match;
  modelName: string;
}) {
  if (match.state === "none") {
    return (
      <p className="text-sm">
        {modelName} has no entry in the model registry. Add it on the Models
        page to give it parameters, capabilities and pricing.
      </p>
    );
  }
  if (match.state === "ambiguous") {
    return (
      <div className="flex flex-col gap-2 text-sm">
        <p>
          {modelName} is in the registry under several connections, and this
          view does not say which one it ran on.
        </p>
        <ul className="list-disc pl-5">
          {match.entries.map((entry) => (
            <li key={entry.id}>
              {entry.displayName} ({entry.provider})
            </li>
          ))}
        </ul>
      </div>
    );
  }
  return <RegistryModelDetails projectId={projectId} entry={match.entry} />;
}

type RegistryModelBadgeProps = {
  match: Match;
  modelName: string;
};

/** What the registry entry of a model sets, opened from a `RegistryModelBadgeTrigger`. */
export function RegistryModelPopover({
  projectId,
  match,
  modelName,
  children,
}: RegistryModelBadgeProps & { projectId: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      {children}
      <PopoverContent className="w-80 p-3" align="start">
        <div className="flex flex-col gap-3">
          <RegistryMatchContent
            projectId={projectId}
            match={match}
            modelName={modelName}
          />
          <Link
            href={registryModelsHref(projectId, modelName)}
            className="text-primary-accent text-sm hover:underline"
          >
            {match.state === "none"
              ? "Open the Models page"
              : "Open in the registry"}
          </Link>
        </div>
      </PopoverContent>
    </Popover>
  );
}
