import { cn } from "cn";
import { inkOn } from "@wepaid/core/domain/colors";

// Shared with the mobile app; re-exported for the web components that already import it from here.
export { inkOn };


function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  const first = [...parts[0]];
  if (parts.length === 1) return first.slice(0, 2).join("").toUpperCase();
  return (first[0] + [...parts[parts.length - 1]][0]).toUpperCase();
}

// Initials scale with the circle; the smallest two stay at 10–11px bold, which with the
// contrast-picked ink reads fine at 20–24px (they always sit next to the person's name).
const sizes = {
  xs: "size-5 text-[10px] tracking-tight",
  sm: "size-6 text-[11px] tracking-tight",
  md: "size-8 text-xs",
  lg: "size-12 text-base",
};

export function MemberAvatar({
  name,
  color,
  size = "md",
  className,
}: {
  name: string;
  color: string;
  size?: "xs" | "sm" | "md" | "lg";
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full leading-none font-semibold select-none",
        sizes[size],
        className,
      )}
      style={{ backgroundColor: color, color: inkOn(color) }}
    >
      {initials(name)}
    </span>
  );
}
