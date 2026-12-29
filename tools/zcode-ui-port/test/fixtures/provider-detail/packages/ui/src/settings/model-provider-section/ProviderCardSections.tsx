export function ProviderCardHeader() {
  return (
    <div className="flex items-center justify-between gap-3" data-testid="model-provider-header">
      <div className="flex min-w-0 items-center gap-2">
        <div className="min-w-0 truncate text-ui-lg font-semibold text-foreground">provider</div>
      </div>
      <div className="flex shrink-0 items-center gap-2">actions</div>
    </div>
  );
}
export function ProviderConnectionSection() {
  return (
    <>
      <div>
        <label className="mb-1 block text-ui-base text-foreground-subtle">Base URL</label>
      </div>
    </>
  );
}
export function ProviderApiKeySection() {
  return (
    <div>
      <div className="mb-1 flex items-center justify-between gap-2">
        <label className="block text-ui-base text-foreground-subtle">API key</label>
      </div>
    </div>
  );
}
