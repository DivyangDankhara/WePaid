import type { KeyboardEvent } from "react";

const STEP: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

/**
 * Where a key moves the selection in a radio group of `length` options, or
 * null for keys the group doesn't handle. Arrows wrap around; Home/End jump.
 * With nothing selected (`index` -1) the first arrow lands on the first/last.
 */
export function nextRadioIndex(key: string, index: number, length: number): number | null {
  if (length === 0) return null;
  if (key === "Home") return 0;
  if (key === "End") return length - 1;
  const step = STEP[key];
  if (step === undefined) return null;
  if (index < 0) return step > 0 ? 0 : length - 1;
  return (index + step + length) % length;
}

/**
 * Arrow-key handling for a `role="radiogroup"` of `role="radio"` buttons with a
 * roving tabindex (see `radioTabIndex`): like native radios, the arrows move
 * and select, and the whole group is one Tab stop.
 */
export function handleRadioGroupKeyDown<T>(e: KeyboardEvent<HTMLElement>, values: readonly T[], current: T | undefined, select: (value: T) => void) {
  const index = nextRadioIndex(e.key, current === undefined ? -1 : values.indexOf(current), values.length);
  if (index === null) return;
  e.preventDefault();
  select(values[index]);
  e.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]')[index]?.focus();
}

/** The one Tab stop of a radio group: the selected option, or the first when none is. */
export const radioTabIndex = (selected: boolean, index: number, anySelected: boolean) => (selected || (!anySelected && index === 0) ? 0 : -1);
