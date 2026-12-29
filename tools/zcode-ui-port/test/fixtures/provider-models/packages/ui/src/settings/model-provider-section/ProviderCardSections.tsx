export function ProviderModelsSection() {
  return (
    <div>
      <div className="mb-1 flex flex-wrap items-center justify-between gap-3">
        <span className="text-ui-base text-foreground-subtle">Models</span>
      </div>
      {true ? (
        <div className="overflow-hidden rounded-lg border border-input-border bg-input">rows</div>
      ) : (
        <div className="mt-1 flex h-12 items-center justify-start gap-2 rounded-lg border border-dashed border-border px-4 text-left text-ui-base text-foreground-subtle">empty</div>
      )}
    </div>
  );
}
