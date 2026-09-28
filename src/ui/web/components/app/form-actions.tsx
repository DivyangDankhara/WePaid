import { cn } from "cn";

/**
 * A form's submit row. On phones it sticks to the bottom of the screen — just
 * above the tab bar and the home-indicator inset, or at the bottom of a sheet —
 * so the primary action is reachable without scrolling past the whole form.
 * Put the primary button first: the row is reversed so it ends up on the right.
 */
export function FormActions({ inSheet, className, children }: { inSheet?: boolean; className?: string; children: React.ReactNode }) {
  return (
    <div
      className={cn(
        "sticky z-10 -mx-4 flex flex-row-reverse gap-2 border-t px-4 py-3 backdrop-blur",
        inSheet
          ? "bottom-0 bg-popover/95 pb-[calc(0.75rem+var(--safe-bottom))] supports-[backdrop-filter]:bg-popover/80"
          : "bottom-[calc(3.5rem+var(--safe-bottom))] bg-background/95 supports-[backdrop-filter]:bg-background/80 lg:static lg:mx-0 lg:border-0 lg:bg-transparent lg:p-0 lg:backdrop-blur-none",
        className,
      )}
    >
      {children}
    </div>
  );
}
