"use client";

import { useState, useTransition, type ComponentProps, type ReactNode } from "react";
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
import { Spinner } from "@/ui/web/components/ui/spinner";

/**
 * A button that asks first, in the app's own dialog — never the browser's
 * `confirm()`, which ignores dark mode and shows the site's origin. The dialog
 * stays open while the action runs and closes only when `onConfirm` reports
 * success, so a failure (shown by the caller, e.g. as a toast) leaves the
 * person where they were.
 */
export function ConfirmButton({
  children,
  trigger,
  title,
  description,
  confirmLabel,
  cancelLabel = "Cancel",
  destructive = false,
  onConfirm,
}: {
  /** The trigger's content. */
  children: ReactNode;
  /** Props for the trigger button (variant, size, aria-label, className…). */
  trigger?: ComponentProps<typeof Button>;
  title: string;
  description?: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  destructive?: boolean;
  /** Resolve true to close the dialog. */
  onConfirm: () => Promise<boolean>;
}) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger render={<Button type="button" {...trigger} disabled={pending || trigger?.disabled} />}>{children}</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          {description ? <AlertDialogDescription>{description}</AlertDialogDescription> : null}
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{cancelLabel}</AlertDialogCancel>
          <AlertDialogAction
            variant={destructive ? "destructive" : "default"}
            disabled={pending}
            onClick={() =>
              startTransition(async () => {
                if (await onConfirm()) setOpen(false);
              })
            }
          >
            {pending ? <Spinner /> : null}
            {confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
