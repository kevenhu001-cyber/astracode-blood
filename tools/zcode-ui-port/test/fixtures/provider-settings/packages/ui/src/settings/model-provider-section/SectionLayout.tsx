export function ModelProviderSectionLayout() {
  return <div className="space-y-4">
    <div className="flex items-start justify-between gap-3"><p className="text-ui-base leading-6 text-foreground-subtle">desc</p><SettingsResourceHeaderActions /></div>
    <div className="overflow-clip rounded-xl border border-border bg-card">
      <div className="grid min-h-[36rem] grid-cols-[56px_minmax(0,1fr)] gap-0 md:grid-cols-[224px_minmax(0,1fr)]">
        <div className="min-w-0 border-r border-border"><ModelProviderSectionNavigation /></div>
        <div className="relative min-w-0 p-4 pb-20 sm:p-6 sm:pb-24">detail</div>
      </div>
    </div>
  </div>;
}
