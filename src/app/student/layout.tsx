"use client";

import type { ReactNode } from "react";
import {
  Award,
  CalendarCheck,
  FileUp,
  FolderKanban,
  LayoutDashboard,
  Lightbulb,
  MessageSquareText,
  Sparkles,
  Users,
} from "lucide-react";
import { PortalShell, type NavEntry } from "@/components/portal/shell";

const nav: NavEntry[] = [
  { href: "/student", label: "Dashboard", icon: LayoutDashboard },
  { type: "label", label: "My project" },
  { href: "/student/group", label: "My Group", icon: Users },
  { href: "/student/propose", label: "Propose a Group", icon: Lightbulb },
  { href: "/student/project", label: "Project Details", icon: FolderKanban },
  { type: "label", label: "Progress" },
  { href: "/student/submissions", label: "Submissions", icon: FileUp },
  { href: "/student/feedback", label: "Advisor Feedback", icon: MessageSquareText },
  { href: "/student/milestones", label: "Milestones", icon: CalendarCheck },
  { href: "/student/results", label: "Results", icon: Award },
  { type: "label", label: "Support" },
  { href: "/student/assistant", label: "Guideline Assistant", icon: Sparkles },
];

export default function StudentLayout({ children }: { children: ReactNode }) {
  return (
    <PortalShell role="student" nav={nav}>
      {children}
    </PortalShell>
  );
}
