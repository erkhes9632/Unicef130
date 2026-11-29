import { cn } from "cn";
import * as React from "react";

/** shadcn Card, restyled: 6 px, 1 px border on the card surface, no shadow. */
function Card({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card"
      className={cn(
        "flex flex-col gap-4 overflow-hidden rounded-lg border border-border bg-card px-5 py-[18px] text-sm text-card-foreground",
        className,
      )}
      {...props}
    />
  );
}

export { Card };
