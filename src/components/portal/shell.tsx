"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ComponentType, type ReactNode } from "react";
import { useRemoteRequest } from "@/hooks/use-remote-request";
import { Bell, CalendarClock, CheckCheck, CircleAlert, CircleCheck, GraduationCap, Info, LogOut, Menu, X } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { portalPathForRole } from "@/services/auth";
import { getMyNotifications, markAllNotificationsRead, markNotificationRead, type BackendNotification } from "@/services/lifecycle-api";
import type { Role } from "@/types";
import { cn, relativeTime } from "@/lib/utils";
import { Avatar } from "@/components/ui";

export interface NavEntry {
  type?: "item" | "label";
  href?: string;
  label: string;
  icon?: ComponentType<{ className?: string }>;
}

const roleLabels: Record<Role, string> = {
  admin: "Administrator",
  advisor: "Advisor",
  student: "Student",
};

function notifIcon(type: string): ComponentType<{ className?: string }> {
  switch (type.toLowerCase()) {
    case "success": return CircleCheck;
    case "warning": return CircleAlert;
    case "deadline": return CalendarClock;
    default: return Info;
  }
}

function notifTone(type: string): string {
  switch (type.toLowerCase()) {
    case "success": return "text-brand-700 bg-brand-50";
    case "warning": return "text-amber-700 bg-amber-50";
    case "deadline": return "text-violet-700 bg-violet-50";
    default: return "text-sky-700 bg-sky-50";
  }
}

function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState<BackendNotification[]>([]);
  const [unread, setUnread] = useState(0);
  const [reloadKey, setReloadKey] = useState(0);
  const [actionError, setActionError] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const { loading, error } = useRemoteRequest(
    isActive => getMyNotifications(20).then(data => {
      if (isActive()) {
        setNotifications(data.items);
        setUnread(data.unreadCount);
      }
    }),
    [open, reloadKey],
  );

  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);

  const handleMarkOne = async (id: string) => {
    setActionError(null);
    try {
      await markNotificationRead(id);
      setNotifications(list => list.map(item => (item.id === id ? { ...item, isRead: true } : item)));
      setUnread(count => Math.max(0, count - 1));
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : "Could not mark the notification as read.");
    }
  };

  const handleMarkAll = async () => {
    setActionError(null);
    try {
      await markAllNotificationsRead();
      setNotifications(list => list.map(item => ({ ...item, isRead: true })));
      setUnread(0);
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : "Could not mark all notifications as read.");
    }
  };

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`}
        className="relative grid h-10 w-10 place-items-center rounded-xl border border-line bg-white text-ink-soft transition hover:border-brand-300 hover:text-brand-700"
      >
        <Bell className="h-[18px] w-[18px]" />
        {unread > 0 ? (
          <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">
            {unread}
          </span>
        ) : null}
      </button>
      {open ? (
        <div className="absolute right-0 z-50 mt-2 w-[min(92vw,380px)] overflow-hidden rounded-2xl border border-line bg-white shadow-panel animate-scale-in">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <p className="text-sm font-semibold text-ink">Notifications</p>
            {unread > 0 ? (
              <button
                type="button"
                onClick={() => void handleMarkAll()}
                className="inline-flex items-center gap-1 text-xs font-medium text-brand-700 hover:text-brand-800"
              >
                <CheckCheck className="h-3.5 w-3.5" /> Mark all read
              </button>
            ) : null}
          </div>
          {actionError ? <p role="alert" className="border-b border-red-100 bg-red-50 px-4 py-2 text-xs text-red-700">{actionError}</p> : null}
          <div className="scroll-slim max-h-[380px] overflow-y-auto">
            {error ? (
              <div className="px-4 py-6 text-center">
                <p role="alert" className="text-sm text-red-700">Could not load notifications. {error}</p>
                <button type="button" className="mt-3 text-xs font-semibold text-brand-700 underline" onClick={() => setReloadKey(key => key + 1)}>Retry</button>
              </div>
            ) : loading && notifications.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-ink-soft">Loading notifications…</p>
            ) : notifications.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-ink-soft">You are all caught up.</p>
            ) : (
              notifications.slice(0, 15).map((n) => {
                const Icon = notifIcon(n.type);
                return (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => !n.isRead && void handleMarkOne(n.id)}
                    className={cn("flex w-full items-start gap-3 border-b border-line/70 px-4 py-3 text-left transition hover:bg-cream", !n.isRead && "bg-brand-50/40")}
                  >
                    <span className={cn("mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg", notifTone(n.type))}>
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span className="truncate text-[13px] font-semibold text-ink">{n.title}</span>
                        {!n.isRead ? <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-brand-600" /> : null}
                      </span>
                      <span className="mt-0.5 line-clamp-2 block text-xs leading-relaxed text-ink-soft">{n.message}</span>
                      <span className="mt-1 block text-[11px] font-medium text-stone-400">{relativeTime(n.createdAt)}</span>
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function SidebarContent({ role, nav, onNavigate }: { role: Role; nav: NavEntry[]; onNavigate?: () => void }) {
  const pathname = usePathname();
  const { user, signOut } = useAuth();
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState<string | null>(null);

  const handleSignOut = async () => {
    setSigningOut(true);
    setSignOutError(null);
    try {
      const result = await signOut();
      if (result.ok) {
        router.replace("/login");
      } else {
        setSignOutError(result.error);
      }
    } catch (error) {
      setSignOutError(error instanceof Error ? error.message : "Could not sign out. Please try again.");
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <div className="flex h-full flex-col">
      <Link href="/" className="flex items-center gap-3 px-6 pb-6 pt-6" onClick={onNavigate}>
        <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-700 text-white shadow-sm">
          <GraduationCap className="h-5 w-5" />
        </span>
        <span>
          <span className="block font-display text-[17px] font-semibold leading-tight tracking-tight text-ink">FYP Portal</span>
          <span className="block text-[11px] font-medium uppercase tracking-[0.14em] text-stone-500">{roleLabels[role]}</span>
        </span>
      </Link>
      <nav className="scroll-slim flex-1 space-y-0.5 overflow-y-auto px-3 pb-4">
        {nav.map((entry, i) =>
          entry.type === "label" ? (
            <p key={`label-${i}`} className="px-3 pb-1.5 pt-5 text-[10px] font-semibold uppercase tracking-[0.16em] text-stone-400">
              {entry.label}
            </p>
          ) : (
            <Link
              key={entry.href}
              href={entry.href!}
              onClick={onNavigate}
              aria-current={pathname === entry.href ? "page" : undefined}
              className={cn(
                "group flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-all",
                pathname === entry.href
                  ? "bg-brand-700 text-white shadow-sm"
                  : "text-ink-soft hover:bg-stone-100 hover:text-ink",
              )}
            >
              {entry.icon ? <entry.icon className={cn("h-[18px] w-[18px] shrink-0", pathname === entry.href ? "text-brand-100" : "text-stone-400 group-hover:text-brand-700")} /> : null}
              {entry.label}
            </Link>
          ),
        )}
      </nav>
      <div className="border-t border-line p-3">
        <div className="rounded-xl bg-cream p-3">
          <div className="flex items-center gap-3">
            <Avatar name={user?.name ?? "?"} size="sm" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-semibold text-ink">{user?.name}</p>
              <p className="truncate text-xs text-ink-soft">{user?.title ?? user?.email}</p>
            </div>
          </div>
          <button
            type="button"
            disabled={signingOut}
            onClick={() => void handleSignOut()}
            className="mt-2.5 flex w-full items-center justify-center gap-2 rounded-lg border border-line bg-white px-3 py-2 text-xs font-medium text-ink-soft transition hover:border-red-200 hover:text-red-700 disabled:opacity-50"
          >
            <LogOut className="h-3.5 w-3.5" /> {signingOut ? "Signing out…" : "Sign out"}
          </button>
          {signOutError ? <p role="alert" className="mt-2 text-xs leading-relaxed text-red-700">{signOutError}</p> : null}
        </div>
      </div>
    </div>
  );
}

export function PortalShell({ role, nav, children }: { role: Role; nav: NavEntry[]; children: ReactNode }) {
  const { user, ready, status, profileError } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const wrongRole = ready && user !== null && user.role !== role;
  const needsLogin = ready && status === "unauthenticated";

  useEffect(() => {
    if (wrongRole && user) {
      router.replace(portalPathForRole(user.role));
    } else if (needsLogin) {
      router.replace("/login");
    }
  }, [needsLogin, wrongRole, user, router]);

  const title = useMemo(() => {
    const match = [...nav].filter((n) => n.href).sort((a, b) => (b.href!.length - a.href!.length)).find((n) => pathname === n.href || pathname.startsWith(`${n.href}/`));
    return match?.label ?? roleLabels[role];
  }, [nav, pathname, role]);

  if (!ready || wrongRole || needsLogin) {
    return (
      <div className="grid min-h-screen place-items-center bg-paper">
        <div className="flex flex-col items-center gap-3 text-ink-soft">
          <span className="h-8 w-8 animate-spin rounded-full border-2 border-line border-t-brand-700" />
          <p className="text-sm">{ready ? (user ? `Redirecting to ${user.role} portal…` : "Redirecting to sign in…") : "Loading workspace…"}</p>
        </div>
      </div>
    );
  }

  if (status === "authenticated" && !user) {
    return (
      <div className="grid min-h-screen place-items-center bg-paper px-5">
        <div role="alert" className="w-full max-w-md rounded-2xl border border-red-200 bg-white p-6 shadow-card">
          <h2 className="font-display text-xl font-semibold text-ink">We could not load your portal profile</h2>
          <p className="mt-2 text-sm leading-relaxed text-ink-soft">
            {profileError ?? "Your account is signed in, but its application role is unavailable. Contact an administrator or return to sign in."}
          </p>
          <Link href="/login" className="mt-5 inline-flex rounded-lg bg-brand-700 px-4 py-2 text-sm font-medium text-white hover:bg-brand-800">
            Return to sign in
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-paper lg:pl-[264px]">
      <aside className="fixed inset-y-0 left-0 hidden w-[264px] border-r border-line bg-white lg:block">
        <SidebarContent role={role} nav={nav} />
      </aside>

      {drawerOpen ? (
        <div className="fixed inset-0 z-[70] lg:hidden">
          <div className="absolute inset-0 bg-brand-950/45 backdrop-blur-[2px]" onClick={() => setDrawerOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-[280px] bg-white shadow-panel animate-fade-in">
            <button type="button" onClick={() => setDrawerOpen(false)} aria-label="Close menu" className="absolute right-3 top-4 rounded-lg p-1.5 text-ink-soft hover:bg-stone-100">
              <X className="h-5 w-5" />
            </button>
            <SidebarContent role={role} nav={nav} onNavigate={() => setDrawerOpen(false)} />
          </div>
        </div>
      ) : null}

      <header className="sticky top-0 z-40 border-b border-line bg-paper/85 backdrop-blur-md">
        <div className="flex items-center gap-3 px-4 py-3 sm:px-6 lg:px-9">
          <button type="button" onClick={() => setDrawerOpen(true)} aria-label="Open menu" className="grid h-10 w-10 place-items-center rounded-xl border border-line bg-white text-ink-soft lg:hidden">
            <Menu className="h-5 w-5" />
          </button>
          <div className="min-w-0 flex-1">
            <h1 className="truncate font-display text-xl font-semibold tracking-tight text-ink sm:text-[22px]">{title}</h1>
          </div>
          <NotificationBell />
        </div>
      </header>

      <main className="px-4 py-6 sm:px-6 lg:px-9 lg:py-8">
        {children}
      </main>
    </div>
  );
}
