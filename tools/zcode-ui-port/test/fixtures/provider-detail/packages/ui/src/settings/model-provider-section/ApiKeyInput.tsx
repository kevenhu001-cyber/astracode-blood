export function ApiKeyInput() {
  return (
    <div className="relative">
      <Input className="pr-10 h-auto min-h-9" />
      <Button className="absolute top-1/2 right-1.5 -translate-y-1/2">
        {visible ? <EyeOffIcon className="size-3.5" /> : <EyeIcon className="size-3.5" />}
      </Button>
    </div>
  );
}
