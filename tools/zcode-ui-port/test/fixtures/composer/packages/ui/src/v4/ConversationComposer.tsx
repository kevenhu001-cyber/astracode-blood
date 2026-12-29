import { cn } from './cn';
export function ConversationComposerImpl({ centered, contextHeader }: any) {
  return <div className={cn("chat-composer-region z-20 w-full shrink-0 @container/composer", centered && "max-w-2xl")}>
    <div className="mb-6 w-full shrink-0"><ChatErrorBanner /></div>
    <div className={cn("chat-composer-input-surface relative w-full", contextHeader && "rounded-2xl bg-surface shadow-xl/5")}>
      {contextHeader ? <div className="relative z-10 p-1.5 flex min-w-0 flex-wrap items-center gap-0">header</div> : null}
    </div>
  </div>;
}
