import { cn } from "@/lib/utils";

/**
 * The CALLIVIO AI product identity in the application shell. A temporary
 * text-based lockup: the mark and wordmark are deliberately simple so a final
 * brand asset can replace this component without touching any layout.
 * The host's own business name stays in the workspace switcher below it.
 */
export function CallivioBrandMark({ className }: { className?: string }) {
  return (
    <div aria-label="CALLIVIO AI" className={cn("flex min-w-0 items-center gap-2.5", className)}>
      <span
        aria-hidden="true"
        className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary font-heading text-sm font-semibold text-primary-foreground"
      >
        C
      </span>
      <span className="flex min-w-0 flex-col group-data-[collapsible=icon]:hidden">
        <span className="truncate font-heading text-sm font-semibold tracking-[0.01em] text-sidebar-foreground">
          CALLIVIO <span className="text-brand-accent">AI</span>
        </span>
        <span className="type-caption truncate leading-none text-muted-foreground">
          Every Call. Every Opportunity.
        </span>
      </span>
    </div>
  );
}

/** Subtle operator attribution, kept below the product brand in the shell footer. */
export function PoweredByNote({ className }: { className?: string }) {
  return (
    <p className={cn("type-caption truncate leading-none text-muted-foreground group-data-[collapsible=icon]:hidden", className)}>
      Powered by 100Solutionz Lab
    </p>
  );
}
