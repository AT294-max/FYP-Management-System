"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowLeft, CheckCircle2, GraduationCap, LockKeyhole, ShieldCheck } from "lucide-react";
import { Button, Field, Input } from "@/components/ui";
import { supabase } from "@/lib/supabase/client";

export default function ResetPasswordPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [sessionReady, setSessionReady] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [completed, setCompleted] = useState(false);

  useEffect(() => {
    let active = true;

    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (event === "PASSWORD_RECOVERY" || session) {
        setSessionReady(true);
        setCheckingSession(false);
      }
    });

    void supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      if (data.session) {
        setSessionReady(true);
      }
      setCheckingSession(false);
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);

    if (password.length < 6) {
      setError("New password must be at least 6 characters long.");
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setSubmitting(true);
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) {
        setError(updateError.message);
        return;
      }

      await supabase.auth.signOut();
      setCompleted(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update password. Please request a new recovery email.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-paper px-5 py-8 sm:px-10">
      <div className="mx-auto flex w-full max-w-5xl items-center justify-between">
        <Link href="/login" className="inline-flex items-center gap-2 text-sm font-medium text-ink-soft transition hover:text-ink">
          <ArrowLeft className="h-4 w-4" /> Back to sign in
        </Link>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-brand-300 bg-brand-50 px-3 py-1 text-[11px] font-semibold text-brand-800">
          <ShieldCheck className="h-3 w-3" /> Password recovery
        </span>
      </div>

      <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-10">
        <div className="mb-6 flex items-center gap-2.5">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-700 text-white">
            <GraduationCap className="h-5 w-5" />
          </span>
          <span className="font-display text-xl font-semibold tracking-tight text-ink">FYP Portal</span>
        </div>

        {completed ? (
          <div className="space-y-4 rounded-2xl border border-brand-200 bg-brand-50 p-6">
            <div className="flex items-center gap-2.5 text-brand-900">
              <CheckCircle2 className="h-5 w-5 shrink-0" />
              <h1 className="font-display text-xl font-semibold">Password updated</h1>
            </div>
            <p className="text-sm leading-relaxed text-brand-900/85">
              Your new password has been saved securely. You can now sign in with your updated credentials.
            </p>
            <Button className="w-full" onClick={() => router.push("/login")}>
              Continue to sign in
            </Button>
          </div>
        ) : (
          <div className="rounded-2xl border border-line bg-white p-6 shadow-card">
            <h1 className="font-display text-2xl font-semibold tracking-tight text-ink">Set a new password</h1>
            <p className="mt-2 text-sm leading-relaxed text-ink-soft">
              Choose a strong password for your FYP Portal account.
            </p>

            {checkingSession ? (
              <p className="mt-6 text-sm text-ink-soft">Verifying recovery link…</p>
            ) : !sessionReady ? (
              <div className="mt-6 space-y-4">
                <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-sm text-amber-900">
                  This recovery link is invalid or has expired. Ask your administrator to send a new password recovery email.
                </div>
                <Button variant="outline" className="w-full" onClick={() => router.push("/login")}>
                  Return to sign in
                </Button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="mt-6 space-y-4">
                <Field label="New password" required hint="Minimum 6 characters.">
                  <div className="relative">
                    <LockKeyhole className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
                    <Input
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••"
                      className="pl-9"
                      autoComplete="new-password"
                      required
                    />
                  </div>
                </Field>
                <Field label="Confirm new password" required>
                  <div className="relative">
                    <LockKeyhole className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
                    <Input
                      type="password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="••••••"
                      className="pl-9"
                      autoComplete="new-password"
                      required
                    />
                  </div>
                </Field>
                {error ? (
                  <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] font-medium text-red-700">
                    {error}
                  </div>
                ) : null}
                <Button type="submit" className="w-full" loading={submitting}>
                  Save new password
                </Button>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
