"use client";

import { cn } from "cn";
import { handleRadioGroupKeyDown, radioTabIndex } from "@/ui/web/components/app/radio-group-keys";

/**
 * One icon out of a set: a radio group, so it is a single Tab stop and the arrow keys move
 * and select (as every other single choice in the app). Used by items, categories and groups.
 * A custom emoji typed elsewhere (not in `icons`) leaves nothing checked here.
 */
export function IconPicker({
  icons,
  value,
  onChange,
  label = "Pick an icon",
  describedBy,
  size = "md",
  className,
}: {
  icons: readonly string[];
  value: string | undefined;
  onChange: (icon: string) => void;
  label?: string;
  describedBy?: string;
  size?: "sm" | "md";
  className?: string;
}) {
  const current = value !== undefined && icons.includes(value) ? value : undefined;
  return (
    <div
      role="radiogroup"
      aria-label={label}
      aria-describedby={describedBy}
      className={cn("flex flex-wrap gap-1.5", className)}
      onKeyDown={(e) => handleRadioGroupKeyDown(e, icons, current, onChange)}
    >
      {icons.map((icon, index) => {
        const selected = icon === current;
        return (
          <button
            key={icon}
            type="button"
            role="radio"
            aria-checked={selected}
            tabIndex={radioTabIndex(selected, index, current !== undefined)}
            onClick={() => onChange(icon)}
            className={cn(
              "inline-flex items-center justify-center rounded-lg leading-none transition-colors touch:size-11",
              size === "sm" ? "size-8 text-lg" : "size-9 text-xl",
              selected ? "bg-primary text-primary-foreground" : "hover:bg-muted",
            )}
          >
            {icon}
          </button>
        );
      })}
    </div>
  );
}
