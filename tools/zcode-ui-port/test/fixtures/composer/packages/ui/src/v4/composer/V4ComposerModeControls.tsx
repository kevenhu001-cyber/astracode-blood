import { cn } from './cn';
export function V4ComposerModeSwitchImpl() {
  return <div>
    <Button className={cn("group/mode h-7 gap-1 rounded-lg px-2 text-ui-base", false && "w-7")}>mode</Button>
    <DropdownMenuContent className="w-64">menu</DropdownMenuContent>
    <DropdownMenuRadioItem className="min-h-13 items-start gap-3 py-2">item</DropdownMenuRadioItem>
  </div>;
}
