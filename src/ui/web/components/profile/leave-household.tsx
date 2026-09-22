"use client";

import Link from "next/link";
import { useTransition } from "react";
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
import { Button } from "@/ui/web/components/ui/button";

type Props = {
  householdName: string;
  inviteCode: string;
  isOwner: boolean;
  /** Active members other than the current user. */
  othersCount: number;
};

export function LeaveHousehold({ householdName, inviteCode, isOwner, othersCount }: Props) {
  const [pending, start] = useTransition();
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
          ? "You are the only member. Leaving keeps the household and its history; you can come back any time with the invite code."
          : "You lose access to the household. Everything you paid for stays in its history and totals, and you can rejoin with the invite code."}
      </p>
      <AlertDialog>
        <AlertDialogTrigger render={<Button variant="destructive" className="self-start" disabled={pending} />}>
          <LogOutIcon data-icon="inline-start" /> Leave {householdName}
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Leave {householdName}?</AlertDialogTitle>
            <AlertDialogDescription>
              You will be taken to set up or join another household.{" "}
              {soleOwner ? (
                <>
                  Keep this code to return: <code className="tnum font-semibold tracking-widest text-foreground">{inviteCode}</code>
                </>
              ) : (
                "Ask the owner for the invite code if you want to come back."
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Stay</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() =>
                start(async () => {
                  const res = await leaveHousehold();
                  // A successful leave redirects; only failures come back.
                  if (res && !res.ok) toast.error(res.error);
                })
              }
            >
              Leave household
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
