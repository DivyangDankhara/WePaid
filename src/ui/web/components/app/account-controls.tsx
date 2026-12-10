"use client";

import { useSyncExternalStore } from "react";
import { useTheme } from "next-themes";
import { LogOutIcon, MonitorIcon, MoonIcon, SunIcon } from "lucide-react";
import { cn } from "cn";
import { handleRadioGroupKeyDown, radioTabIndex } from "@/ui/web/components/app/radio-group-keys";
import { useSignOut } from "@/ui/web/lib/use-sign-out";

const THEMES = [
  { value: "light", label: "Light", icon: SunIcon },
  { value: "dark", label: "Dark", icon: MoonIcon },
  { value: "system", label: "System", icon: MonitorIcon },
] as const;
const THEME_VALUES: string[] = THEMES.map((t) => t.value);

const noSubscription = () => () => {};

/**
 * Light / Dark / System as one radio group. The choice lives in this browser, so the server renders
 * none of them checked and the real one appears once the page is running (no hydration mismatch).
 */
export function ThemeChoice() {
  const { theme, setTheme } = useTheme();
  const running = useSyncExternalStore(
    noSubscription,
    () => true,
    () => false,
  );
  const current = running ? (theme ?? "system") : undefined;
  return (
    <div
      role="radiogroup"
      aria-label="Theme"
      className="grid grid-cols-3 gap-1 rounded-xl bg-muted p-1"
      onKeyDown={(e) => handleRadioGroupKeyDown(e, THEME_VALUES, current, setTheme)}
    >
      {THEMES.map(({ value, label, icon: Icon }, index) => {
        const selected = current === value;
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={selected}
            tabIndex={radioTabIndex(selected, index, current !== undefined)}
            onClick={() => setTheme(value)}
            className={cn(
              "flex min-h-10 items-center justify-center gap-2 rounded-lg text-sm font-medium transition-colors touch:min-h-11",
              selected ? "bg-background text-foreground shadow-sm ring-1 ring-input" : "text-muted-foreground hover:text-foreground",
            )}
          >
            <Icon className="size-4" />
            {label}
          </button>
        );
      })}
    </div>
  );
}

/** Sign out, as a full-width row at the end of your page. */
export function SignOutRow() {
  const signOut = useSignOut();
  return (
    <button
      type="button"
      onClick={signOut}
      className="flex min-h-12 w-full items-center gap-3 rounded-xl bg-card px-4 py-3 ring-1 ring-foreground/10 text-left text-sm font-medium transition-colors hover:bg-muted/50 touch:min-h-14"
    >
      <LogOutIcon className="size-5 text-muted-foreground" />
      Sign out
    </button>
  );
}
