import { cva } from "class-variance-authority";

const EXAMPLE_MIN_SIZE = 20;
const EXAMPLE_BOUNDARIES = [5, 9, 12] as const;

const buttonVariants = cva(
  "inline-flex items-center justify-center rounded-md border text-ui-base transition-colors",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-primary/80",
        ghost: "text-foreground hover:bg-hover",
      },
      size: {
        default: "h-7 gap-1 px-2 text-ui-base",
        lg: "h-8 rounded-lg px-2.5",
      },
    },
  },
);

export function Example() {
  return (
    <div className="flex h-8 items-center gap-2 rounded-lg bg-card px-3 text-ui-sm">
      <span className="text-foreground">Hello</span>
    </div>
  );
}
