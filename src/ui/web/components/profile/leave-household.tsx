"use client";

import { ACTION_FAILED, runAction } from "@/ui/web/lib/run-action";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { LogOutIcon } from "lucide-react";
import { toast } from "sonner";
import { leaveHousehold } from "@/interface/web/actions/household";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/ui/web/components/ui/alert-dialog";
import { ShareInvite } from "@/ui/web/components/settings/settings-forms";
import { Button } from "@/ui/web/components/ui/button";

type Props = {
  householdName: string;
  isOwner: boolean;
  /** Active members other than the current user. */
  othersCount: number;
};

export function LeaveHousehold({ householdName, isOwner, othersCount }: Props) {
  const [pending, start] = useTransition();
  const router = useRouter();
  /** Set after the last member leaves: the rotated invite code, their only way back. */
  const [returnCode, setReturnCode] = useState<string | null>(null);
  /** The confirmation is closed when the code is shown, so the two dialogs never stack. */
  const [confirmOpen, setConfirmOpen] = useState(false);
  const blocked = isOwner && othersCount > 0;

  if (blocked) {
    return (
      <div className="flex flex-col gap-2 text-sm">
        <p className="text-muted-foreground">
          You own this household, so you cannot leave while {othersCount === 1 ? "someone else is" : `${othersCount} others are`} still
          in it. Make someone else the owner first, then leave.
        </p>
        <Button variant="outline" className="self-start" render={<Link href="/settings#members" />}>
          Transfer ownership
        </Button>
      </div>
    );
  }

  const soleOwner = isOwner && othersCount === 0;

  return (
    <div className="flex flex-col gap-2 text-sm">
      <p className="text-muted-foreground">
        {soleOwner
          ? "You are the only member. Leaving keeps the household and its history. The invite code changes as you leave, and you'll be shown the new one — the only way back in."
          : "You lose access to the household. Everything you paid for stays in its history and totals. You can rejoin with the invite code."}
      </p>
      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogTrigger render={<Button variant="destructive" className="self-start" disabled={pending} />}>
          {/* The name is in the dialog: on the button a long one broke the layout at 360px. */}
          <LogOutIcon data-icon="inline-start" /> Leave household
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Leave {householdName}?</AlertDialogTitle>
            <AlertDialogDescription>
              You will be taken to set up or join another household.{" "}
              {soleOwner
                ? "The current invite code stops working, so nobody else can walk in; you'll get a new one to come back with."
                : "Ask the owner for the invite code if you want to come back."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Stay</AlertDialogCancel>
            <AlertDialogAction
              disabled={pending}
              variant="destructive"
              onClick={() =>
                start(async () => {
                  const res = await runAction(() => leaveHousehold(), ACTION_FAILED);
                  // A successful leave redirects — except for the last member, who gets the new code first.
                  if (!res) return;
                  if (!res.ok) toast.error(res.error, { id: res.error });
                  else if (res.data.inviteCode) {
                    setConfirmOpen(false);
                    setReturnCode(res.data.inviteCode);
                  }
                })
              }
            >
              Leave household
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog open={returnCode !== null}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>You have left {householdName}</AlertDialogTitle>
            <AlertDialogDescription>
              Keep this code to come back: the old one no longer works, and it isn&apos;t shown anywhere else once you continue.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {returnCode ? (
            <div className="flex flex-col items-start gap-3">
              <code className="tnum text-lg font-semibold tracking-widest select-all">{returnCode}</code>
              <ShareInvite code={returnCode} householdName={householdName} />
            </div>
          ) : null}
          <AlertDialogFooter>
            <AlertDialogAction
              onClick={() => {
                router.replace("/onboarding");
                router.refresh();
              }}
            >
              Continue
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
