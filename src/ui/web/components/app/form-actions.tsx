import { cn } from "cn";

/**
 * A form's submit row. On phones it sticks to the bottom of the screen — just
 * above the tab bar and the home-indicator inset, or at the bottom of a sheet —
 * so the primary action is reachable without scrolling past the whole form.
 * Put the primary button first. The row runs left to right in the order the buttons are written, so
 * Tab reaches them in the order they are seen (a reversed row tabbed right to left). On desktop the
 * buttons keep their own width, left-aligned, like every other form's.
 */
export function FormActions({ inSheet, className, children }: { inSheet?: boolean; className?: string; children: React.ReactNode }) {
  return (
    <div
      className={cn(
        "sticky z-10 -mx-4 flex gap-2 border-t px-4 py-3 backdrop-blur *:flex-1 lg:*:flex-none",
        inSheet
          ? "bottom-0 bg-popover/95 pb-[calc(0.75rem+var(--safe-bottom))] supports-[backdrop-filter]:bg-popover/80"
          : "bottom-[calc(3.5rem+var(--safe-bottom))] [@media(max-height:500px)]:bottom-(--safe-bottom) bg-background/95 supports-[backdrop-filter]:bg-background/80 lg:bottom-0 lg:mx-0 lg:px-0",
        className,
      )}
    >
      {children}
    </div>
  );
}
