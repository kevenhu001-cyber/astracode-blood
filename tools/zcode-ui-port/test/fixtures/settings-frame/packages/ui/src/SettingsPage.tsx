export function SettingsSidebarButton({ active }: { active?: boolean }) {
  return <button className={cn("flex h-8 w-full items-center gap-2 rounded-xl px-2.5 text-left transition-colors", active ? "bg-surface-hover text-foreground" : "text-remote-foreground-muted hover:bg-surface-hover hover:text-foreground")} />;
}

export function SettingsPage({ isDesktop, isWindowsDesktop, items }: any) {
  return <div className="relative grid h-screen min-h-full w-full grid-cols-[68px_minmax(0,1fr)] grid-rows-[minmax(0,1fr)] lg:grid-cols-[268px_minmax(0,1fr)] compact-web:grid-cols-1 compact-web:grid-rows-[auto_minmax(0,1fr)]">
    <aside className="min-w-0">
      <nav className="flex-1 overflow-y-auto px-2 pb-3">
        <div className="space-y-4 compact-web:flex">
          {items.map((item: string) => {
            const label = item;
            return <div className="space-y-1 compact-web:flex" key={item}>
              <div className="px-2.5 pb-1 text-ui-sm font-medium text-remote-foreground-muted">{label}</div>
            </div>;
          })}
        </div>
      </nav>
    </aside>
    <section className={cn("flex min-h-0 flex-col", isDesktop ? (isWindowsDesktop ? "pr-1.5 pb-1.5" : "pr-1 pb-1") : "p-0")}>
      <div className={cn("shrink-0 [app-region:drag]", isDesktop && (isWindowsDesktop ? "h-1.5" : "h-1"))} />
      <div className={cn("relative flex flex-col min-h-0 h-full border border-border bg-background", isWindowsDesktop ? "rounded-md" : "rounded-xl")}>
        <div className="flex h-12 shrink-0" />
        <main className="min-h-0 flex-1 overflow-y-auto [scrollbar-gutter:stable]">
          <h2 className="text-ui-settings-title font-semibold tracking-tight text-foreground lg:text-ui-settings-title-lg" />
        </main>
      </div>
    </section>
  </div>;
}
