"use client";

import Link from "next/link";
import { useTheme } from "next-themes";
import { LogOutIcon, MonitorIcon, MoonIcon, SettingsIcon, SunIcon, UserRoundIcon } from "lucide-react";
import { MemberAvatar } from "@/ui/web/components/app/member-avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/ui/web/components/ui/dropdown-menu";
import { useSignOut } from "@/ui/web/lib/use-sign-out";

/**
 * Everything about your account, in one list: the phone's avatar menu and the desktop sidebar's
 * "⋯" menu both render it, so the two never drift apart.
 */
export function AccountMenuItems() {
  const signOut = useSignOut();
  const { theme, setTheme } = useTheme();
  return (
    <>
      <DropdownMenuGroup>
        <DropdownMenuItem render={<Link href="/profile" />}>
          <UserRoundIcon /> Your profile
        </DropdownMenuItem>
        <DropdownMenuItem render={<Link href="/settings" />}>
          <SettingsIcon /> Household settings
        </DropdownMenuItem>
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

/** Phones and tablets: the account menu behind the avatar. Wide screens use the sidebar's "⋯" menu. */
export function UserMenu({ name, color, email }: { name: string; color: string; email: string }) {
  return (
    <DropdownMenu>
      {/* 32px avatar, 44px target on touch; the negative margin keeps the header layout as it was. */}
      <DropdownMenuTrigger
        className="inline-flex items-center justify-center rounded-full touch:-m-1.5 touch:size-11"
        aria-label="Account menu"
      >
        <MemberAvatar name={name} color={color} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        {/* Plain header — Base UI's GroupLabel is only valid inside a Group. */}
        <div className="flex items-center gap-2.5 px-1.5 py-1.5">
          <MemberAvatar name={name} color={color} />
          <div className="min-w-0">
            <div className="truncate text-sm font-medium">{name}</div>
            <div className="truncate text-xs text-muted-foreground">{email}</div>
          </div>
        </div>
        <DropdownMenuSeparator />
        <AccountMenuItems />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
