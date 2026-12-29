import { InfoIcon } from "lucide-react";
export function ChatErrorBanner() {
  return <div className="flex w-full justify-center"><div className="w-full flex flex-wrap items-center gap-2 rounded-xl bg-surface backdrop-blur-md border-[0.5px] border-border py-2 pl-3 pr-2"><div className="flex min-w-0 flex-1 items-center gap-2 text-ui-base text-foreground"><InfoIcon className="size-4 shrink-0" /><div>Message</div></div></div></div>;
}
