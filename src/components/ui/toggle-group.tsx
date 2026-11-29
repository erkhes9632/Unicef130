"use client";

import { cva, type VariantProps } from "class-variance-authority";
import { ToggleGroup as ToggleGroupPrimitive } from "radix-ui";
import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * shadcn ToggleGroup, restyled: `segmented` = filter buttons (6 px, active item tinted);
 * `compact` = the small «МН | EN» segmented switch (32 px tall pill, 24 px items).
 */
const toggleGroupVariants = cva("inline-flex w-fit items-center", {
  variants: {
    variant: {
      segmented: "flex-wrap gap-2",
      compact: "h-8 gap-0.5 rounded-full bg-surface-1 p-1",
    },
  },
  defaultVariants: { variant: "segmented" },
});

const toggleItemVariants = cva(
  "inline-flex shrink-0 items-center justify-center whitespace-nowrap transition-colors duration-150 outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        segmented:
          "min-h-10 gap-2 rounded-full border border-border bg-card px-4 text-[15px] font-medium text-foreground hover:border-foreground data-[state=on]:border-foreground data-[state=on]:bg-foreground data-[state=on]:text-background pointer-coarse:min-h-11",
        compact:
          "h-6 rounded-full px-2.5 text-xs leading-none font-semibold text-muted-foreground hover:text-foreground data-[state=on]:bg-foreground data-[state=on]:text-background",
      },
    },
    defaultVariants: { variant: "segmented" },
  },
);

const ToggleGroupContext = React.createContext<VariantProps<typeof toggleItemVariants>>({
  variant: "segmented",
});

function ToggleGroup({
  className,
  variant,
  children,
  ...props
}: React.ComponentProps<typeof ToggleGroupPrimitive.Root> &
  VariantProps<typeof toggleGroupVariants>) {
  return (
    <ToggleGroupPrimitive.Root
      data-slot="toggle-group"
      className={cn(toggleGroupVariants({ variant }), className)}
      {...props}
    >
      <ToggleGroupContext.Provider value={{ variant }}>{children}</ToggleGroupContext.Provider>
    </ToggleGroupPrimitive.Root>
  );
}

function ToggleGroupItem({
  className,
  children,
  ...props
}: React.ComponentProps<typeof ToggleGroupPrimitive.Item>) {
  const { variant } = React.useContext(ToggleGroupContext);
  return (
    <ToggleGroupPrimitive.Item
      data-slot="toggle-group-item"
      className={cn(toggleItemVariants({ variant }), className)}
      {...props}
    >
      {children}
    </ToggleGroupPrimitive.Item>
  );
}

export { ToggleGroup, ToggleGroupItem };
