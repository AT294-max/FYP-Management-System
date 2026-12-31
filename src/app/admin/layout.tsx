"use client";

import type { ReactNode } from "react";
import {
  ArrowLeftRight,
  Award,
  BookOpen,
  CalendarClock,
  ClipboardList,
  FolderKanban,
  GraduationCap,
  LayoutDashboard,
  ScrollText,
  UserCog,
  Users,
} from "lucide-react";
import { PortalShell, type NavEntry } from "@/components/portal/shell";

const nav: NavEntry[] = [
  { href: "/admin", label: "Dashboard", icon: LayoutDashboard },
  { type: "label", label: "Directory" },
  { href: "/admin/users", label: "User Management", icon: UserCog },
  { href: "/admin/students", label: "Students", icon: GraduationCap },
  { href: "/admin/advisors", label: "Advisors", icon: Users },
  { type: "label", label: "Academic setup" },
  { href: "/admin/groups", label: "Groups & Proposals", icon: ClipboardList },
  { href: "/admin/sessions", label: "Sessions & Deadlines", icon: CalendarClock },
  { href: "/admin/assignments", label: "Advisor Assignment", icon: ArrowLeftRight },
  { type: "label", label: "Oversight" },
  { href: "/admin/projects", label: "Project Oversight", icon: FolderKanban },
  { href: "/admin/guidelines", label: "Guidelines & Notices", icon: BookOpen },
  { href: "/admin/results", label: "Results Publication", icon: Award },
  { href: "/admin/audit", label: "Audit Log", icon: ScrollText },
];

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <PortalShell role="admin" nav={nav}>
      {children}
    </PortalShell>
  );
}
