export function ProviderModelMetadataDialog() {
  return (
    <Dialog>
      <DialogContent className="max-h-[min(48rem,calc(100vh-4rem))] max-w-2xl grid-rows-[auto_minmax(0,1fr)_auto_auto] overflow-clip">
        <DialogHeader className="pr-8"><DialogTitle className="truncate">Edit</DialogTitle></DialogHeader>
        <div className="min-h-0 min-w-0 -mr-3 space-y-4 overflow-y-auto pr-4">
          <ModelSettingsGroup group="basic">
            <div data-model-identity-row="true" className="flex flex-col gap-4">
              <label className="mb-1 block text-ui-base text-foreground-subtle">Model ID</label>
            </div>
          </ModelSettingsGroup>
          <ModelSettingsGroup group="tokens"><div className="space-y-3">tokens</div></ModelSettingsGroup>
        </div>
      </DialogContent>
    </Dialog>
  );
}
