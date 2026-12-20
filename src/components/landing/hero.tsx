"use client";

import Link from "next/link";
import { ArrowRight, Award, BellRing, Check, CircleCheckBig, FileText, FlaskConical, ShieldCheck } from "lucide-react";

/** Hand-built CSS product preview — no screenshots, no fake data claims. */
function ProductPreview() {
  return (
    <div className="relative">
      {/* Main dashboard window */}
      <div className="relative overflow-hidden rounded-2xl border border-line bg-white shadow-panel">
        <div className="flex items-center gap-1.5 border-b border-line bg-cream px-4 py-2.5">
          <span className="h-2.5 w-2.5 rounded-full bg-stone-300" />
          <span className="h-2.5 w-2.5 rounded-full bg-stone-300" />
          <span className="h-2.5 w-2.5 rounded-full bg-brand-400" />
          <span className="ml-3 rounded-md bg-white px-2.5 py-1 text-[10px] font-medium text-stone-500 ring-1 ring-line">portal.fypms.demo/advisor</span>
        </div>
        <div className="flex">
          {/* mini sidebar */}
          <div className="hidden w-14 flex-col items-center gap-3 border-r border-line bg-cream py-4 sm:flex">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand-700 text-white"><FlaskConical className="h-4 w-4" /></span>
            {[0, 1, 2, 3].map((i) => (
              <span key={i} className={`h-8 w-8 rounded-lg ${i === 0 ? "bg-brand-100" : "bg-stone-200/70"}`} />
            ))}
          </div>
          <div className="flex-1 p-4 sm:p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-stone-400">Advisor workspace</p>
                <p className="mt-0.5 font-display text-[15px] font-semibold text-ink">Spring 2026 · FYP cohort</p>
              </div>
              <span className="relative grid h-8 w-8 place-items-center rounded-lg border border-line bg-white text-stone-500">
                <BellRing className="h-3.5 w-3.5" />
                <span className="absolute -right-1 -top-1 h-3.5 w-3.5 rounded-full bg-red-600 text-[8px] font-bold text-white grid place-items-center">3</span>
              </span>
            </div>
            {/* stat row */}
            <div className="mt-4 grid grid-cols-3 gap-2.5">
              {[
                { label: "Groups", value: "3" },
                { label: "To review", value: "2" },
                { label: "Milestones", value: "5" },
              ].map((s) => (
                <div key={s.label} className="rounded-xl border border-line bg-cream/70 p-3">
                  <p className="text-[9.5px] font-medium uppercase tracking-wide text-stone-400">{s.label}</p>
                  <p className="mt-1 font-display text-xl font-semibold text-ink">{s.value}</p>
                </div>
              ))}
            </div>
            {/* review queue */}
            <div className="mt-3 space-y-2">
              {[
                { name: "CampusNav_Progress_v1.pdf", tone: "bg-amber-100 text-amber-800", label: "Awaiting review" },
                { name: "StockPulse_Proposal_v2.pdf", tone: "bg-amber-100 text-amber-800", label: "Awaiting review" },
                { name: "CampusNav_Proposal_v2.pdf", tone: "bg-brand-100 text-brand-800", label: "Approved" },
              ].map((row) => (
                <div key={row.name} className="flex items-center gap-2.5 rounded-xl border border-line bg-white p-2.5">
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-red-50 text-red-700"><FileText className="h-4 w-4" /></span>
                  <span className="min-w-0 flex-1 truncate text-[11px] font-medium text-ink">{row.name}</span>
                  <span className={`shrink-0 rounded-full px-2 py-0.5 text-[9px] font-semibold ${row.tone}`}>{row.label}</span>
                </div>
              ))}
            </div>
            {/* progress */}
            <div className="mt-3 rounded-xl border border-line bg-white p-3">
              <div className="flex items-center justify-between text-[10px] font-medium text-stone-500">
                <span>CodeAtlas — project progress</span><span className="text-brand-700">62%</span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-stone-200">
                <div className="h-full w-[62%] rounded-full bg-brand-600" />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* floating: published marks */}
      <div className="absolute -right-3 -top-5 w-44 rounded-2xl border border-line bg-white p-3.5 shadow-lift animate-float sm:-right-8">
        <div className="flex items-center gap-2">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand-50 text-brand-700"><Award className="h-4 w-4" /></span>
          <div>
            <p className="text-[10px] font-semibold text-ink">Marks published</p>
            <p className="text-[9px] text-stone-500">Criterion breakdown</p>
          </div>
        </div>
        <div className="mt-2 space-y-1.5">
          {[80, 60, 90].map((w, i) => (
            <div key={i} className="h-1 overflow-hidden rounded-full bg-stone-200">
              <div className="h-full rounded-full bg-brand-500" style={{ width: `${w}%` }} />
            </div>
          ))}
        </div>
      </div>

      {/* floating: revision requested */}
      <div className="absolute -bottom-6 -left-3 w-52 rounded-2xl border border-line bg-white p-3.5 shadow-lift animate-float sm:-left-8" style={{ animationDelay: "1.2s" }}>
        <div className="flex items-start gap-2">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-amber-50 text-amber-700"><CircleCheckBig className="h-4 w-4" /></span>
          <div>
            <p className="text-[10px] font-semibold text-ink">Revision requested</p>
            <p className="mt-0.5 text-[9.5px] leading-snug text-stone-500">“Add per-class accuracy and a confusion matrix…”</p>
          </div>
        </div>
      </div>
    </div>
  );
}

export function Hero() {
  return (
    <section className="relative overflow-hidden pb-24 pt-[136px] sm:pt-[160px]">
      <div className="absolute inset-0 bg-dots opacity-60 [mask-image:radial-gradient(ellipse_75%_65%_at_50%_35%,black,transparent)]" aria-hidden />
      <div className="relative mx-auto grid max-w-6xl items-center gap-16 px-5 sm:px-8 lg:grid-cols-[1.05fr_0.95fr]">
        <div>
          <div className="animate-fade-up inline-flex items-center gap-2 rounded-full border border-brand-200 bg-brand-50 px-3.5 py-1.5 text-xs font-semibold text-brand-800">
            <ShieldCheck className="h-3.5 w-3.5" />
            Final year project management · Spring 2026 cohort
          </div>
          <h1 className="animate-fade-up mt-6 font-display text-[clamp(2.6rem,6vw,4.4rem)] font-semibold leading-[1.02] tracking-tight text-ink" style={{ animationDelay: "80ms" }}>
            From first proposal to{" "}
            <em className="font-display italic text-brand-700">published marks</em>, one portal.
          </h1>
          <p className="animate-fade-up mt-6 max-w-xl text-lg leading-relaxed text-ink-soft" style={{ animationDelay: "160ms" }}>
            Students form groups, advisors guide and review, and coordinators keep the whole semester honest —
            with versioned submissions, structured feedback, and criterion-based evaluation.
          </p>
          <div className="animate-fade-up mt-9 flex flex-wrap items-center gap-3" style={{ animationDelay: "240ms" }}>
            <Link
              href="/login"
              className="group inline-flex items-center gap-2.5 rounded-xl bg-brand-700 px-6 py-3.5 text-[15px] font-semibold text-white shadow-lift transition-all duration-300 hover:-translate-y-0.5 hover:bg-brand-800"
            >
              Enter the portal
              <ArrowRight className="h-4.5 w-4.5 transition-transform duration-300 group-hover:translate-x-1" />
            </Link>
            <a
              href="#how-it-works"
              className="inline-flex items-center gap-2 rounded-xl border border-line bg-white px-6 py-3.5 text-[15px] font-semibold text-ink transition hover:border-brand-400 hover:text-brand-800"
            >
              See how it works
            </a>
          </div>
          <ul className="animate-fade-up mt-10 flex flex-wrap gap-x-6 gap-y-2 text-sm text-ink-soft" style={{ animationDelay: "320ms" }}>
            {["Three role-based portals", "Versioned PDF/DOCX submissions", "Marks hidden until publication"].map((item) => (
              <li key={item} className="inline-flex items-center gap-2">
                <span className="grid h-5 w-5 place-items-center rounded-full bg-brand-100 text-brand-800">
                  <Check className="h-3 w-3" strokeWidth={3} />
                </span>
                {item}
              </li>
            ))}
          </ul>
        </div>
        <div className="animate-fade-up pb-10 pr-2" style={{ animationDelay: "200ms" }}>
          <ProductPreview />
        </div>
      </div>
    </section>
  );
}
