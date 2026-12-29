import { memo } from 'react';
export const MemoExample = memo(function MemoExample() {
  return <div className={`flex flex-col gap-1 px-2 py-3 ${false ? 'hidden' : ''}`}>Memo</div>;
});
