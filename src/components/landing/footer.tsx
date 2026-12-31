import Link from "next/link";
import { ArrowRight, GraduationCap } from "lucide-react";

export function Footer() {
  return (
    <footer className="relative overflow-hidden bg-brand-950 text-brand-100">
      <div className="absolute inset-0 bg-dots-light opacity-40" aria-hidden />
      <div className="relative mx-auto max-w-6xl px-5 py-16 sm:px-8">
        {/* CTA band */}
        <div className="flex flex-col items-start justify-between gap-6 border-b border-brand-100/15 pb-12 md:flex-row md:items-center">
          <div>
            <h2 className="font-display text-[clamp(1.7rem,3.5vw,2.4rem)] font-semibold leading-tight tracking-tight text-cream">
              Ready to run your FYP semester <em className="italic text-brand-300">properly?</em>
            </h2>
            <p className="mt-2 max-w-lg text-sm leading-relaxed text-brand-200/90">
              Sign in with your university account to access the student, advisor, or administrator portal.
            </p>
          </div>
          <Link
            href="/login"
            className="group inline-flex shrink-0 items-center gap-2.5 rounded-xl bg-cream px-6 py-3.5 text-[15px] font-semibold text-brand-950 transition-all duration-300 hover:-translate-y-0.5 hover:bg-white"
          >
            Sign in to portal
            <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" />
          </Link>
        </div>

        <div className="grid gap-10 py-12 md:grid-cols-[1.4fr_1fr_1fr]">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-800 text-brand-100 ring-1 ring-brand-100/20">
                <GraduationCap className="h-[18px] w-[18px]" />
              </span>
              <span className="font-display text-lg font-semibold tracking-tight text-cream">FYP Portal</span>
            </div>
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-brand-200/85">
              A final year project management system for students, advisors, and administrators.
            </p>
          </div>
          <nav aria-label="Product">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-300">Product</p>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li><a className="text-brand-200/85 transition hover:text-cream" href="#features">Features</a></li>
              <li><a className="text-brand-200/85 transition hover:text-cream" href="#how-it-works">How it works</a></li>
              <li><a className="text-brand-200/85 transition hover:text-cream" href="#faq">FAQ</a></li>
            </ul>
          </nav>
          <nav aria-label="Portals">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-300">Portals</p>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li><Link className="text-brand-200/85 transition hover:text-cream" href="/login">Student portal</Link></li>
              <li><Link className="text-brand-200/85 transition hover:text-cream" href="/login">Advisor portal</Link></li>
              <li><Link className="text-brand-200/85 transition hover:text-cream" href="/login">Administrator portal</Link></li>
            </ul>
          </nav>
        </div>

        <div className="flex flex-col items-start justify-between gap-3 border-t border-brand-100/15 pt-8 text-xs text-brand-200/75 sm:flex-row sm:items-center">
          <p>© 2026 FYP Portal. Final Year Project Management System.</p>
          <p>Role-based academic workspace for students, advisors, and administrators.</p>
        </div>
      </div>
    </footer>
  );
}
