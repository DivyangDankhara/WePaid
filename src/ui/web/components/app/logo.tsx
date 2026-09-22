import { cn } from "cn";

/** Two halves under one roof — the Sharehold mark. Inherits `currentColor`. */
export function ShareholdMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={className} fill="none">
      <path d="M5 15.5 16 6.5l11 9" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
      <rect x="8" y="15" width="6.5" height="11" rx="1.5" fill="currentColor" />
      <rect x="17.5" y="15" width="6.5" height="11" rx="1.5" fill="currentColor" />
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
          "inline-flex items-center justify-center rounded-lg bg-brand text-white",
          size === "lg" ? "size-9 rounded-xl" : "size-7",
        )}
      >
        <ShareholdMark className={size === "lg" ? "size-6" : "size-[18px]"} />
      </span>
      {withText ? <span className={size === "lg" ? "text-xl" : undefined}>Sharehold</span> : null}
    </span>
  );
}
