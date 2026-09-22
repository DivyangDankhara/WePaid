import Link from "next/link";
import { redirect } from "next/navigation";
import { Logo } from "@/ui/web/components/app/logo";
import { getMembership } from "@/interface/web/session";

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  if (await getMembership()) redirect("/home");
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-4 py-10">
      <Link href="/" className="mb-8" aria-label="Sharehold home">
        <Logo className="text-lg" />
      </Link>
      <div className="w-full max-w-sm">{children}</div>
      <p className="mt-10 max-w-xs text-center text-xs text-muted-foreground">
        Household spending, tracked by the things you share — the car, the kitchen, the geyser.
      </p>
    </div>
  );
}
