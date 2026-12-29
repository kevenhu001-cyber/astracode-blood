export function ModelRowInput() {
  return (
    <div className="space-y-2 px-3 py-2">
      <div className="flex items-center gap-2">
        <span className="min-w-0 truncate font-mono text-ui-base text-foreground">model</span>
        <span className="inline-flex h-5 max-w-20 shrink-0 items-center truncate rounded-md border border-border bg-surface px-1.5 font-mono text-ui-sm text-foreground-subtle">128K</span>
      </div>
    </div>
  );
}
