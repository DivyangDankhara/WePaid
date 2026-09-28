import { cn } from "cn";

/** A roof over a tick — the house, paid for. Inherits `currentColor`. */
export function WePaidMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={className} fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 15.5 16 6.5l11 9" />
      <path d="m10.5 20.5 4.5 4.5 8-8" />
    </svg>
  );
}

export function Logo({
  className,
  withText = true,
  size = "md",
}: {
  className?: string;
  withText?: boolean;
  size?: "md" | "lg";
}) {
  return (
    <span className={cn("inline-flex items-center gap-2 font-semibold tracking-tight", className)}>
      <span
        className={cn(
          "inline-flex items-center justify-center rounded-lg bg-brand text-brand-foreground",
          size === "lg" ? "size-9 rounded-xl" : "size-7",
        )}
      >
        <WePaidMark className={size === "lg" ? "size-6" : "size-[18px]"} />
      </span>
      {withText ? <span className={size === "lg" ? "text-xl" : undefined}>WePaid</span> : null}
    </span>
  );
}
