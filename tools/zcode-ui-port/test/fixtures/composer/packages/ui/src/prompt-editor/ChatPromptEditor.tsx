import { cn } from './cn';
export function ChatPromptEditor({ isInline }: any) {
  return <form><div data-composer-layout="default" className={cn("relative flex flex-col gap-3 overflow-hidden rounded-2xl border-[0.5px] border-input-border bg-input p-3", isInline && "flex-row gap-1.5")}>
    <div className={cn("group/toolbar flex items-end gap-3", isInline && "gap-1.5")}>toolbar</div>
  </div></form>;
}
