import { cn } from "cn";

export function ItemEmoji({
  emoji,
  size = "md",
  className,
}: {
  emoji: string;
  size?: "sm" | "md" | "lg" | "xl";
  className?: string;
}) {
  const sizes = {
    sm: "size-8 text-base rounded-lg",
    md: "size-10 text-xl rounded-xl",
    lg: "size-12 text-2xl rounded-xl",
    xl: "size-16 text-4xl rounded-2xl",
  };
  return (
    <span
      aria-hidden
      className={cn("inline-flex shrink-0 items-center justify-center bg-muted leading-none select-none", sizes[size], className)}
    >
      {emoji}
    </span>
  );
}
