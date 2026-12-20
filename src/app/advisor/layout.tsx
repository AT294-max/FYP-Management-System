"use client";

import type { ReactNode } from "react";
import { Award, CalendarCheck, FileSearch, LayoutDashboard, Users } from "lucide-react";
import { PortalShell, type NavEntry } from "@/components/portal/shell";

const nav: NavEntry[] = [
  { href: "/advisor", label: "Dashboard", icon: LayoutDashboard },
  { href: "/advisor/groups", label: "My Groups", icon: Users },
  { href: "/advisor/submissions", label: "Submission Reviews", icon: FileSearch },
  { href: "/advisor/milestones", label: "Milestones", icon: CalendarCheck },
  { href: "/advisor/evaluations", label: "Evaluations", icon: Award },
];

export default function AdvisorLayout({ children }: { children: ReactNode }) {
  return (
    <PortalShell role="advisor" nav={nav}>
      {children}
    </PortalShell>
  );
}
