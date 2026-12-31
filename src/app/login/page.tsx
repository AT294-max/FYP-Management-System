"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowLeft, Award, GraduationCap, LockKeyhole, LogOut, Mail, ShieldCheck, Users } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { portalPathForRole } from "@/services/auth";
import { Button, Field, Input } from "@/components/ui";

export default function LoginPage() {
  const router = useRouter();
  const { signIn, signOut, user, status, profileStatus, profileError } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submissionError, setSubmissionError] = useState<string | null>(null);
  const [submissionSuccess, setSubmissionSuccess] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const error = profileStatus === "not_found"
    ? "Your sign-in succeeded, but your application profile and role setup is pending. Contact your administrator for access."
    : profileError ?? submissionError;
  const success = status === "unauthenticated" || profileError || profileStatus === "not_found"
    ? null
    : status === "authenticated" && profileStatus === "loading"
      ? "Sign-in succeeded. Loading your application profile..."
      : submissionSuccess;

  useEffect(() => {
    if (status === "authenticated" && profileStatus === "ready" && user) {
      router.replace(portalPathForRole(user.role));
    }
  }, [profileStatus, router, status, user]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSubmissionError(null);
    setSubmissionSuccess(null);
    setLoading(true);
    try {
      const result = await signIn(email, password);
      if (!result.ok) {
        setSubmissionError(result.error);
        return;
      }
      setSubmissionSuccess("Sign-in succeeded. Loading your application profile...");
    } catch (signInError) {
      setSubmissionError(signInError instanceof Error ? signInError.message : "Sign-in failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleSwitchAccount = async () => {
    setSubmissionError(null);
    setSubmissionSuccess(null);
    const result = await signOut();
    if (!result.ok) setSubmissionError(result.error);
  };

  const stuckAuthenticated = status === "authenticated" && profileStatus !== "ready" && profileStatus !== "loading";

  return (
    <div className="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      {/* Brand panel */}
      <div className="relative hidden overflow-hidden bg-brand-950 text-brand-100 lg:flex lg:flex-col">
        <div className="absolute inset-0 bg-dots-light opacity-40" aria-hidden />
        <div className="relative flex h-full flex-col px-12 py-10 xl:px-16">
          <Link href="/" className="inline-flex items-center gap-2.5 text-brand-100 transition hover:text-cream">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-800 ring-1 ring-brand-100/20">
              <GraduationCap className="h-5 w-5" />
            </span>
            <span className="font-display text-xl font-semibold tracking-tight text-cream">FYP Portal</span>
          </Link>
          <div className="mt-auto max-w-lg pb-6">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-brand-300">Spring 2026 cohort</p>
            <h1 className="mt-4 font-display text-[clamp(2rem,3.4vw,3rem)] font-semibold leading-[1.08] tracking-tight text-cream">
              The semester, <em className="italic text-brand-300">well run.</em>
            </h1>
            <p className="mt-4 text-[15px] leading-relaxed text-brand-200/90">
              Groups, advisors, versions, feedback, milestones, and marks — one disciplined system instead of a
              semester of scattered spreadsheets and email threads.
            </p>
            <ul className="mt-8 space-y-4">
              {[
                { icon: Users, text: "Role-based portals for students, advisors, and administrators" },
                { icon: LockKeyhole, text: "Marks stay hidden until officially published" },
                { icon: Award, text: "Criterion-based evaluation with a full audit trail" },
              ].map((item) => (
                <li key={item.text} className="flex items-center gap-3.5 text-sm text-brand-100">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand-800/80 ring-1 ring-brand-100/15">
                    <item.icon className="h-[18px] w-[18px]" />
                  </span>
                  {item.text}
                </li>
              ))}
            </ul>
          </div>
          <p className="relative mt-auto text-xs text-brand-200/70">
            Sign in with your registered account to access the FYP workspace.
          </p>
        </div>
      </div>

      {/* Form panel */}
      <div className="flex flex-col bg-paper px-5 py-8 sm:px-10">
        <div className="flex items-center justify-between">
          <Link href="/" className="inline-flex items-center gap-2 text-sm font-medium text-ink-soft transition hover:text-ink">
            <ArrowLeft className="h-4 w-4" /> Back to site
          </Link>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-brand-300 bg-brand-50 px-3 py-1 text-[11px] font-semibold text-brand-800">
            <ShieldCheck className="h-3 w-3" /> Account sign-in
          </span>
        </div>

        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-10">
          <h2 className="font-display text-3xl font-semibold tracking-tight text-ink">Sign in to your portal</h2>
          <p className="mt-2 text-sm leading-relaxed text-ink-soft">
            Enter your registered email address and password.
          </p>

          <form onSubmit={submit} className="mt-7 space-y-4" noValidate={false}>
            <Field label="Email address" required>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
                <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@university.edu" className="pl-9" autoComplete="email" required />
              </div>
            </Field>
            <Field label="Password" required>
              <div className="relative">
                <LockKeyhole className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
                <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••" className="pl-9" autoComplete="current-password" required />
              </div>
            </Field>
            {error ? (
              <div role="alert" className="space-y-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] font-medium text-red-700">
                <p>{error}</p>
                {stuckAuthenticated ? (
                  <button type="button" onClick={() => void handleSwitchAccount()} className="inline-flex items-center gap-1.5 text-xs font-semibold underline">
                    <LogOut className="h-3.5 w-3.5" /> Sign out and try another account
                  </button>
                ) : null}
              </div>
            ) : null}
            {success ? (
              <p role="status" className="rounded-xl border border-brand-200 bg-brand-50 px-3.5 py-2.5 text-[13px] font-medium text-brand-800">
                {success}
              </p>
            ) : null}
            <Button type="submit" className="w-full" loading={loading}>
              Sign in to portal
            </Button>
          </form>

          <p className="mt-6 rounded-xl bg-cream px-4 py-3 text-[11.5px] leading-relaxed text-stone-500">
            Portal access is assigned through your application profile. Signing in does not let you choose or change your role.
          </p>
        </div>
      </div>
    </div>
  );
}
