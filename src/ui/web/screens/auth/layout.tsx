import Link from "next/link";
import { Logo } from "@/ui/web/components/app/logo";

/** Chrome for /login and /signup. Each page sends a signed-in visitor on itself: it can read `?next=`, a layout can't. */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-4 py-10">
      <Link href="/" className="mb-8 touch:inline-flex touch:min-h-11 touch:items-center" aria-label="WePaid home">
        <Logo className="text-lg" />
      </Link>
      <div className="w-full max-w-sm">{children}</div>
      <p className="mt-10 max-w-xs text-center text-xs text-muted-foreground">
        Household spending, tracked by the things you share — the car, the kitchen, the geyser.
      </p>
    </div>
  );
}
