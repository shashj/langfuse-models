import { type Prisma } from "@langfuse/shared/src/db";
import { ZodModelConfig } from "@langfuse/shared";
import {
  parseModelKinds,
  RegistryModelDetailsSchema,
} from "@/src/features/model-registry/modelKinds";
import {
  RegistryModelCapabilitiesSchema,
  RegistryModelStatusSchema,
  type RegistryConnection,
  type RegistryModelRow,
  type RegistryPricing,
} from "@/src/features/model-registry/validation";

export const registryModelInclude = {
  pricingModel: { select: { id: true, modelName: true } },
} satisfies Prisma.RegistryModelInclude;

type RegistryModelWithPricing = Prisma.RegistryModelGetPayload<{
  include: typeof registryModelInclude;
}>;

export function toRegistryModelRow(
  row: RegistryModelWithPricing,
  connection: RegistryConnection,
  pricing: RegistryPricing | null | undefined,
): RegistryModelRow {
  const status = RegistryModelStatusSchema.safeParse(row.status);
  const capabilities = RegistryModelCapabilitiesSchema.safeParse(
    row.capabilities,
  );
  const defaultParams = ZodModelConfig.safeParse(row.defaultParams);
  const details = RegistryModelDetailsSchema.safeParse(row.details);

  return {
    id: row.id,
    provider: row.provider,
    modelId: row.modelId,
    displayName: row.displayName,
    description: row.description,
    status: status.success ? status.data : "active",
    kinds: parseModelKinds(row.kinds),
    details: row.details && details.success ? details.data : null,
    contextWindow: row.contextWindow,
    maxOutputTokens: row.maxOutputTokens,
    capabilities: capabilities.success ? capabilities.data : {},
    defaultParams:
      row.defaultParams && defaultParams.success ? defaultParams.data : null,
    pricingModel: pricing,
    connection: connection.status,
    connectionScope: connection.scope,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}
