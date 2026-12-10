"use client";

import { EllipsisIcon } from "lucide-react";
import { MemberAvatar } from "@/ui/web/components/app/member-avatar";
import { AccountMenuItems } from "@/ui/web/components/app/user-menu";
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@/ui/web/components/ui/dropdown-menu";

/**
 * The bottom of the desktop sidebar, always in view however long the nav above it scrolls: who is
 * signed in, and a "⋯" menu with the profile, household settings, theme and sign-out (the same list
 * as the phone's avatar menu). The whole card is the button, so the menu opens right above it at
 * its width instead of hanging over the page.
 */
export function SidebarFooter({ name, color, email, hasHousehold = true }: { name: string; color: string; email: string; hasHousehold?: boolean }) {
  return (
    <div className="shrink-0 border-t pt-3">
      <DropdownMenu>
        {/* Spans only: this is a button. The visible name stays in the accessible name. */}
        <DropdownMenuTrigger className="group flex w-full items-center gap-2.5 rounded-xl bg-background p-2 text-left ring-1 ring-foreground/10 transition-colors hover:bg-muted/60 data-popup-open:bg-muted/60">
          <MemberAvatar name={name} color={color} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium" title={name}>{name}</span>
            <span className="block truncate text-xs text-muted-foreground" title={email}>
              {email}
            </span>
          </span>
          <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors group-hover:text-foreground group-data-popup-open:bg-muted group-data-popup-open:text-foreground">
            <EllipsisIcon className="size-4" />
            <span className="sr-only">Account menu</span>
          </span>
        </DropdownMenuTrigger>
        <DropdownMenuContent side="top" sideOffset={8}>
          <AccountMenuItems hasHousehold={hasHousehold} />
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
