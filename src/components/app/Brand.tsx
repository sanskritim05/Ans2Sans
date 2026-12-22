import { Plane } from "lucide-react";

/** Compact wordmark for navigation; original artwork remains in the scrapbook and loading screen. */
export function Brand() {
  return (
    <span className="inline-flex items-center gap-2.5">
      <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-primary text-primary-foreground shadow-soft">
        <Plane className="size-5 -rotate-12" strokeWidth={1.8} />
      </span>
      <span className="font-display text-[1.38rem] font-bold tracking-tight">
        Ans2Sans<span className="text-primary">.</span>
      </span>
    </span>
  );
}
