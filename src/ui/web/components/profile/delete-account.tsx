"use client";

import { useState, useTransition } from "react";
import { Trash2Icon } from "lucide-react";
import { toast } from "sonner";
import { deleteAccount } from "@/interface/web/actions/account";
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
import { Field, FieldError, FieldLabel } from "@/ui/web/components/ui/field";
import { Input } from "@/ui/web/components/ui/input";
import { ACTION_FAILED, runAction } from "@/ui/web/lib/run-action";

/** Delete your account, after typing your email. Success redirects to the landing page, signed out. */
export function DeleteAccount({ email, ownerWithMembers }: { email: string; ownerWithMembers: boolean }) {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const matches = typed.trim().toLowerCase() === email.toLowerCase();

  return (
    <div className="flex flex-col gap-3 text-sm">
      <p className="text-muted-foreground">
        Deletes your own money, your friends list and your sign-in. Expenses other people share with you, and what you paid
        for a household, stay for them under &ldquo;Former member&rdquo;, so their totals don&apos;t change.
      </p>
      {ownerWithMembers ? (
        <p className="text-muted-foreground">You own a household with other members: hand over ownership in Household settings first.</p>
      ) : null}
      <AlertDialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) {
            setTyped("");
            setError(null);
          }
        }}
      >
        <AlertDialogTrigger render={<Button variant="destructive" className="self-start" disabled={ownerWithMembers} />}>
          <Trash2Icon data-icon="inline-start" /> Delete account
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete your account?</AlertDialogTitle>
            <AlertDialogDescription>This can&apos;t be undone. Type your email address to confirm.</AlertDialogDescription>
          </AlertDialogHeader>
          <Field data-invalid={!!error}>
            <FieldLabel htmlFor="confirm-email">Your email</FieldLabel>
            <Input id="confirm-email" type="email" autoComplete="off" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={email} />
            {error ? <FieldError>{error}</FieldError> : null}
          </Field>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep my account</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={!matches || pending}
              onClick={() =>
                start(async () => {
                  // Success redirects (signed out); only a failure comes back here.
                  const res = await runAction(() => deleteAccount({ confirmEmail: typed }), ACTION_FAILED);
                  if (res && !res.ok) {
                    setError(res.error);
                    toast.error(res.error, { id: res.error });
                  }
                })
              }
            >
              Delete account
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
