import { useMemo } from "react";
import { useRouter } from "next/router";
import { Download, PlusIcon } from "@langfuse/icons";
import { StringParam, useQueryParams, withDefault } from "use-query-params";

import Page from "@/src/components/layouts/Page";
import { Banner } from "@/src/components/design-system/Banner/Banner";
import { ConfirmationDialogController } from "@/src/components/design-system/ConfirmationDialogController/ConfirmationDialogController";
import { DialogController } from "@/src/components/design-system/DialogController/DialogController";
import { type AsyncTableData } from "@/src/components/design-system/table/Table";
import { useReadPath } from "@/src/features/events/hooks/useReadPath";
import { getRegistryModelExperimentsHref } from "@/src/features/model-registry/getExperimentsHref";
import { getRegistryModelGenerationsHref } from "@/src/features/model-registry/getGenerationsHref";
import { RegistryModelsTable } from "@/src/features/model-registry/components/RegistryModelsTable";
import { UpsertRegistryModelDialog } from "@/src/features/model-registry/components/UpsertRegistryModelDialog";
import { ModelKindSchema } from "@/src/features/model-registry/modelKinds";
import { type RegistryModelRow } from "@/src/features/model-registry/validation";
import { useHasProjectAccess } from "@/src/features/rbac/utils/checkProjectAccess";
import { usePaginationState } from "@/src/hooks/usePaginationState";
import { api, reportTrpcErrorWithoutToast } from "@/src/utils/api";
import { TimeRangePicker } from "@/src/components/date-picker";
import { PageHeaderControlsPortal } from "@/src/components/layouts/page-header-controls-slot";
import { useTableDateRange } from "@/src/hooks/useTableDateRange";
import {
  rangeToString,
  TABLE_AGGREGATION_OPTIONS,
  toAbsoluteTimeRange,
} from "@/src/utils/date-range-utils";

/** ModelRegistryPage lists the project's registered models and manages them. */
export default function ModelRegistryPage() {
  const router = useRouter();
  const projectId = router.query.projectId as string;
  const utils = api.useUtils();
  const { isV4 } = useReadPath();

  // The usage columns and both row links follow the time range the tracing tables use.
  const { timeRange, setTimeRange } = useTableDateRange(projectId, {
    defaultRelativeAggregation: "last30Days",
    persistAsDefault: false,
  });
  const usageRange = useMemo(() => toAbsoluteTimeRange(timeRange), [timeRange]);
  const dateRange = rangeToString(timeRange);

  const [paginationState, setPaginationState] = usePaginationState(0, 50, {
    page: "pageIndex",
    limit: "pageSize",
  });
  const [queryParams, setQueryParams] = useQueryParams({
    search: withDefault(StringParam, ""),
    kind: withDefault(StringParam, "all"),
  });
  const hasWriteAccess = useHasProjectAccess({
    projectId,
    scope: "models:CUD",
  });

  const models = api.modelRegistry.getAll.useQuery(
    {
      projectId,
      searchString: queryParams.search,
      kind: ModelKindSchema.safeParse(queryParams.kind).data,
      page: paginationState.pageIndex,
      limit: paginationState.pageSize,
    },
    { enabled: Boolean(projectId), refetchOnWindowFocus: false },
  );

  // The usage queries cover the whole registry, so paging the table does not read them again.
  const usage = api.modelRegistry.usage.useQuery(
    {
      projectId,
      from: usageRange?.from as Date,
      to: usageRange?.to as Date,
    },
    {
      enabled: Boolean(projectId && usageRange),
      refetchOnWindowFocus: false,
      staleTime: 1000 * 60 * 5,
    },
  );

  // Experiments are read from the events table, so they exist only on the v4 read path.
  const experimentUsage = api.modelRegistry.experimentUsage.useQuery(
    {
      projectId,
      from: usageRange?.from as Date,
      to: usageRange?.to as Date,
    },
    {
      enabled: isV4 && Boolean(projectId && usageRange),
      refetchOnWindowFocus: false,
      staleTime: 1000 * 60 * 5,
    },
  );

  const deleteModel = api.modelRegistry.delete.useMutation({
    onSuccess: () => utils.modelRegistry.invalidate(),
  });
  const importModels = api.modelRegistry.importFromConnections.useMutation({
    onSuccess: () => utils.modelRegistry.invalidate(),
    onError: (error) => reportTrpcErrorWithoutToast(error, "modelRegistry"),
  });

  const data = useMemo<AsyncTableData<RegistryModelRow[]>>(() => {
    if (models.isPending) return { status: "loading" };
    if (models.isError) return { status: "error", error: models.error.message };
    return { status: "success", data: models.data.models };
  }, [models.isPending, models.isError, models.error, models.data]);

  return (
    <Page
      scrollable
      headerProps={{
        title: "Models",
        help: {
          description:
            "The models your project uses, what they can do, and their default parameters. Prompts can reference a model from here.",
          href: "https://langfuse.com/docs/prompt-management/overview",
        },
      }}
    >
      <PageHeaderControlsPortal>
        <TimeRangePicker
          compact
          timeRange={timeRange}
          onTimeRangeChange={setTimeRange}
          timeRangePresets={TABLE_AGGREGATION_OPTIONS}
          className="my-0"
        />
      </PageHeaderControlsPortal>
      {importModels.data ? (
        <div className="pb-2">
          <Banner
            variant="success"
            role="status"
            title="Import complete"
            onDismiss={importModels.reset}
          >
            {`Added ${importModels.data.created} model${
              importModels.data.created === 1 ? "" : "s"
            }${
              importModels.data.skipped > 0
                ? `, ${importModels.data.skipped} already registered`
                : ""
            }.`}
          </Banner>
        </div>
      ) : null}
      {importModels.error ? (
        <div className="pb-2">
          <Banner
            variant="error"
            title="Import failed"
            onDismiss={importModels.reset}
          >
            {importModels.error.message}
          </Banner>
        </div>
      ) : null}
      <DialogController<{ model?: RegistryModelRow }>
        renderDialog={({ state, closeDialog }) => (
          <UpsertRegistryModelDialog
            projectId={projectId}
            model={state.model}
            closeDialog={closeDialog}
          />
        )}
      >
        {({ openDialog }) => (
          <ConfirmationDialogController<RegistryModelRow>
            title="Delete model?"
            text="This removes the model from the registry. Pricing and past generations are not affected."
            confirmLabel="Delete model"
            variant="destructive"
            loading={deleteModel.isPending}
            error={deleteModel.error?.message}
            onAfterDismiss={deleteModel.reset}
            onConfirm={async (model) => {
              try {
                await deleteModel.mutateAsync({ projectId, id: model.id });
              } catch (error) {
                reportTrpcErrorWithoutToast(error, "modelRegistry");
                throw error;
              }
            }}
          >
            {({ openDialog: openDeleteDialog }) => (
              <RegistryModelsTable
                data={data}
                usage={usage.isError ? {} : usage.data}
                experimentUsage={
                  isV4 && !experimentUsage.isError ? experimentUsage.data : null
                }
                canViewExperiments={isV4}
                pagination={{
                  mode: "offset",
                  totalCount: models.data?.totalCount ?? null,
                  onChange: setPaginationState,
                  state: paginationState,
                }}
                search={{
                  value: queryParams.search,
                  onChange: (search) => setQueryParams({ search }),
                }}
                kindFilter={{
                  value: queryParams.kind,
                  onChange: (kind) => setQueryParams({ kind }),
                }}
                canEdit={hasWriteAccess}
                onEdit={(model) => openDialog({ model })}
                onViewExperiments={(model) =>
                  router.push(
                    getRegistryModelExperimentsHref({
                      projectId,
                      provider: model.provider,
                      modelId: model.modelId,
                      registryModelId: model.id,
                      matchByRegistryId:
                        experimentUsage.data?.[model.id]?.underOtherName ??
                        false,
                      dateRange,
                    }),
                  )
                }
                onViewGenerations={(model) => {
                  if (!model.pricingModel) return;
                  router.push(
                    getRegistryModelGenerationsHref({
                      projectId,
                      pricingModelId: model.pricingModel.id,
                      otherModelNames:
                        usage.data?.[model.id]?.otherModelNames ?? [],
                      isV4,
                      dateRange,
                    }),
                  );
                }}
                onDelete={(model) => {
                  deleteModel.reset();
                  openDeleteDialog(model);
                }}
                toolbarActions={[
                  {
                    id: "import-from-connections",
                    label: "Import from connections",
                    variant: "secondary",
                    icon: <Download size="base" />,
                    hasAccess: hasWriteAccess,
                    loading: importModels.isPending,
                    onClick: () => importModels.mutate({ projectId }),
                  },
                  {
                    id: "add-model",
                    label: "Add model",
                    variant: "secondary",
                    icon: <PlusIcon size="base" />,
                    hasAccess: hasWriteAccess,
                    onClick: () => openDialog({}),
                  },
                ]}
              />
            )}
          </ConfirmationDialogController>
        )}
      </DialogController>
    </Page>
  );
}
