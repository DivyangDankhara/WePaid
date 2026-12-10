"use client";

import { isEmoji } from "@wepaid/core/domain/text";
import { cn } from "cn";

/** The last user-perceived character, so typing a new emoji replaces the old one. */
function lastGrapheme(value: string): string {
  if (typeof Intl !== "undefined" && "Segmenter" in Intl) {
    const parts = [...new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(value)];
    return parts.at(-1)?.segment ?? "";
  }
  return Array.from(value).at(-1) ?? "";
}

/**
 * The chosen icon as a square tile. Pick from the chips next to it, or tap the
 * tile and type or paste any emoji — it replaces the current one.
 *
 * A plain <input> rather than the shadcn Input: that one is `w-full` and
 * `md:text-sm`, and inside a Field (`*:w-full`) it stretched to 420px on phones.
 */
export function EmojiInput({
  id,
  value,
  onChange,
  onBlur,
  invalid,
  size = "lg",
  describedBy,
}: {
  id: string;
  value: string;
  onChange: (emoji: string) => void;
  onBlur?: () => void;
  invalid?: boolean;
  size?: "md" | "lg";
  describedBy?: string;
}) {
  return (
    <input
      id={id}
      value={value}
      onChange={(e) => {
        // Only an emoji replaces the icon: a letter typed into the tile is ignored (it isn't an icon),
        // and deleting it clears the field so the form can say an icon is needed.
        const next = lastGrapheme(e.target.value);
        if (next === "" || isEmoji(next)) onChange(next);
      }}
      onFocus={(e) => e.currentTarget.select()}
      onBlur={onBlur}
      autoComplete="off"
      autoCorrect="off"
      spellCheck={false}
      enterKeyHint="done"
      aria-invalid={invalid}
      aria-describedby={describedBy}
      className={cn(
        "shrink-0 cursor-pointer rounded-xl border border-input bg-muted p-0 text-center leading-none caret-transparent transition-colors",
        "hover:border-foreground/30",
        "aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20",
        // `!` beats the Field's `*:w-full` when this is a direct child of one.
        size === "lg" ? "size-14 w-14! text-3xl" : "size-12 w-12! text-2xl",
      )}
    />
  );
}
