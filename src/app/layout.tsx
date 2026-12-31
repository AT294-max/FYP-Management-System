import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import { ToastProvider } from "@/hooks/use-toast";
import { AuthProvider } from "@/hooks/use-auth";

export const metadata: Metadata = {
  title: {
    default: "FYP Portal — Final Year Project Management",
    template: "%s · FYP Portal",
  },
  description:
    "One portal for students, advisors, and administrators to manage final year projects: group formation, advisor assignment, versioned submissions, structured feedback, milestones, and criterion-based evaluation.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-paper text-ink antialiased">
        <ToastProvider>
          <AuthProvider>{children}</AuthProvider>
        </ToastProvider>
      </body>
    </html>
  );
}
