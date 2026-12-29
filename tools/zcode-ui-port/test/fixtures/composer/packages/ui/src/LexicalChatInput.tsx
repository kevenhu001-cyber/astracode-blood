export function LexicalChatInput() {
  const contentEditable = <ContentEditable className={`min-h-10 max-h-40 overflow-y-auto text-foreground outline-none`} />;
  return <div className="relative flex-1">{contentEditable}</div>;
}
