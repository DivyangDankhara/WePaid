"use client";

import { useCallback, useEffect, useState, useTransition } from "react";
import { LaptopIcon, SmartphoneIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/ui/web/components/ui/button";
import { Spinner } from "@/ui/web/components/ui/spinner";
import { authClient } from "@/ui/web/lib/auth-client";

type Session = { id: string; token: string; userAgent?: string | null; createdAt: Date | string; updatedAt: Date | string; expiresAt: Date | string };

/** "Chrome on macOS", "Safari on iPhone", "WePaid app"… from a user agent, good enough to recognise a device. */
function deviceName(ua: string | null | undefined) {
  if (!ua) return "Unknown device";
  if (/okhttp|expo|cfnetwork|darwin/i.test(ua) && !/mozilla/i.test(ua)) return "WePaid app";
  const browser = /edg\//i.test(ua) ? "Edge" : /chrome\//i.test(ua) ? "Chrome" : /firefox\//i.test(ua) ? "Firefox" : /safari\//i.test(ua) ? "Safari" : "Browser";
  const os = /iphone/i.test(ua) ? "iPhone" : /ipad/i.test(ua) ? "iPad" : /android/i.test(ua) ? "Android" : /mac os/i.test(ua) ? "macOS" : /windows/i.test(ua) ? "Windows" : /linux/i.test(ua) ? "Linux" : "";
  return os ? `${browser} on ${os}` : browser;
}

const isPhone = (ua: string | null | undefined) => /iphone|android|mobile/i.test(ua ?? "");
const when = (d: Date | string) => new Date(d).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

/**
 * Where you are signed in. A session lasts a year from its last use, so a lost phone or a shared
 * computer stays signed in until it is ended here.
 */
export function SessionsCard() {
  const [sessions, setSessions] = useState<Session[] | null>(null);
  const [current, setCurrent] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [pending, start] = useTransition();

  const load = useCallback(async () => {
    const [list, mine] = await Promise.all([authClient.listSessions(), authClient.getSession()]);
    if (list.error || !list.data) return setFailed(true);
    setFailed(false);
    setSessions(list.data as Session[]);
    setCurrent(mine.data?.session.id ?? null);
  }, []);

  useEffect(() => {
    let cancelled = false;
    Promise.all([authClient.listSessions(), authClient.getSession()]).then(([list, mine]) => {
      if (cancelled) return;
      if (list.error || !list.data) return setFailed(true);
      setSessions(list.data as Session[]);
      setCurrent(mine.data?.session.id ?? null);
    }, () => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, []);

  const end = (token: string) =>
    start(async () => {
      const res = await authClient.revokeSession({ token });
      if (res.error) return void toast.error(res.error.message ?? "Couldn't sign that device out");
      toast.success("Signed out on that device");
      await load();
    });
  const endOthers = () =>
    start(async () => {
      const res = await authClient.revokeOtherSessions();
      if (res.error) return void toast.error(res.error.message ?? "Couldn't sign the other devices out");
      toast.success("Signed out everywhere else");
      await load();
    });

  if (failed) return <p className="text-sm text-muted-foreground">Couldn&apos;t load your devices. Reload the page to try again.</p>;
  if (!sessions) return <Spinner />;
  const others = sessions.filter((s) => s.id !== current);
  const sorted = [...sessions].sort((a, b) => (a.id === current ? -1 : b.id === current ? 1 : +new Date(b.updatedAt) - +new Date(a.updatedAt)));

  return (
    <div className="flex flex-col gap-3 text-sm">
      <ul className="divide-y rounded-lg border">
        {sorted.map((s) => {
          const Icon = isPhone(s.userAgent) ? SmartphoneIcon : LaptopIcon;
          return (
            <li key={s.id} className="flex items-center gap-3 px-3 py-2.5">
              <Icon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
              <div className="min-w-0 flex-1">
                <div className="truncate font-medium">
                  {deviceName(s.userAgent)}
                  {s.id === current ? <span className="font-normal text-muted-foreground"> · this device</span> : null}
                </div>
                <div className="text-xs text-muted-foreground">
                  Signed in {when(s.createdAt)} · last used {when(s.updatedAt)}
                </div>
              </div>
              {s.id !== current ? (
                <Button variant="ghost" size="sm" disabled={pending} onClick={() => end(s.token)}>
                  Sign out
                </Button>
              ) : null}
            </li>
          );
        })}
      </ul>
      {others.length ? (
        <Button variant="outline" className="self-start" disabled={pending} onClick={endOthers}>
          {pending ? <Spinner /> : null} Sign out all other devices
        </Button>
      ) : (
        <p className="text-muted-foreground">You&apos;re signed in only here.</p>
      )}
    </div>
  );
}
