import { memo } from 'react';
import { cn } from './cn';
export const MemoExample = memo(function MemoExample() {
  return <div className={cn('flex flex-col gap-1 px-2 py-3', false && 'rounded-2xl bg-surface', true ? 'h-8' : 'h-12')}>Memo</div>;
});
