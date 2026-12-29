import { cva } from "class-variance-authority";
const inputVariants = cva("w-full min-w-0 border border-input-border bg-input", {
  variants: {
    size: {
      lg: "h-8 rounded-lg px-3 py-1.5 text-ui-base file:h-6 file:text-ui-base",
    },
  },
});
