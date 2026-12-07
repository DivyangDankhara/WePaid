"use client";

import Link from "next/link";
import { useTheme } from "next-themes";
import { HousePlusIcon, LogOutIcon, MonitorIcon, MoonIcon, SettingsIcon, SunIcon, UserRoundIcon } from "lucide-react";
import {
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
} from "@/ui/web/components/ui/dropdown-menu";
import { useSignOut } from "@/ui/web/lib/use-sign-out";

/**
 * Everything about your account, in one list: the desktop sidebar's "⋯" menu renders it. Phones have
 * the same on the Me tab's page (screens/app/account.tsx), so keep the two in step.
 */
export function AccountMenuItems({ hasHousehold = true }: { hasHousehold?: boolean }) {
  const signOut = useSignOut();
  const { theme, setTheme } = useTheme();
  return (
    <>
      <DropdownMenuGroup>
        <DropdownMenuItem render={<Link href="/profile" />}>
          <UserRoundIcon /> Your profile
        </DropdownMenuItem>
        {hasHousehold ? (
          <DropdownMenuItem render={<Link href="/settings" />}>
            <SettingsIcon /> Household settings
          </DropdownMenuItem>
        ) : (
          <DropdownMenuItem render={<Link href="/onboarding" />}>
            <HousePlusIcon /> Start or join a household
          </DropdownMenuItem>
        )}
      </DropdownMenuGroup>
      <DropdownMenuSeparator />
      <DropdownMenuGroup>
        <DropdownMenuLabel>Theme</DropdownMenuLabel>
        <DropdownMenuRadioGroup value={theme ?? "system"} onValueChange={(v) => setTheme(String(v))}>
          <DropdownMenuRadioItem value="light">
            <SunIcon /> Light
          </DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="dark">
            <MoonIcon /> Dark
          </DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="system">
            <MonitorIcon /> System
          </DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
      </DropdownMenuGroup>
      <DropdownMenuSeparator />
      <DropdownMenuItem onClick={signOut}>
        <LogOutIcon /> Sign out
      </DropdownMenuItem>
    </>
  );
}
