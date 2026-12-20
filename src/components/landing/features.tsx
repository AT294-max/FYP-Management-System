import { ArrowLeftRight, CalendarClock, ClipboardCheck, FileStack, MessageSquareText, Users } from "lucide-react";
import { Reveal } from "./reveal";

const features = [
  {
    icon: Users,
    title: "Group formation & approval",
    body: "Students propose groups of 2–4, or coordinators create them directly. Every proposal is reviewed before a group becomes active — one active group per student, per session, always.",
    tag: "Reviewed workflows",
  },
  {
    icon: ArrowLeftRight,
    title: "Advisor assignment with history",
    body: "One advisor per group, capacity-aware assignment, and clean reassignment. Previous supervisors are preserved in the assignment history — never silently overwritten.",
    tag: "Audited records",
  },
  {
    icon: FileStack,
    title: "Versioned submissions",
    body: "Proposals, progress reports, and final reports as PDF or DOCX. Every upload is a new version with its full review history intact, so “what changed?” is always answerable.",
    tag: "Full provenance",
  },
  {
    icon: MessageSquareText,
    title: "Structured feedback",
    body: "Advisors approve, request revisions, or reject — always with written comments. Students see one clear feedback thread per submission instead of scattered emails.",
    tag: "Actionable reviews",
  },
  {
    icon: ClipboardCheck,
    title: "Criterion-based evaluation",
    body: "Marks are scored against the published rubric, criterion by criterion. Totals are computed from the parts — never typed in — and stay hidden until official publication.",
    tag: "Rubric-driven marks",
  },
  {
    icon: CalendarClock,
    title: "Deadlines & milestones",
    body: "Official session deadlines from the coordinator, internal milestones from advisors, and dashboards that surface the most urgent items first.",
    tag: "Priority ordering",
  },
];

export function Features() {
  return (
    <section id="features" className="relative scroll-mt-24 border-y border-line bg-cream py-24">
      <div className="mx-auto max-w-6xl px-5 sm:px-8">
        <Reveal className="max-w-2xl">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand-700">What the portal does</p>
          <h2 className="mt-3 font-display text-[clamp(1.9rem,4vw,2.9rem)] font-semibold leading-tight tracking-tight text-ink">
            Everything an FYP semester needs, <em className="italic text-brand-700">nothing it doesn&apos;t.</em>
          </h2>
          <p className="mt-4 text-[15px] leading-relaxed text-ink-soft">
            Built around the real lifecycle of a final year project — formation, supervision, submission, review, and evaluation —
            with role boundaries enforced on every screen.
          </p>
        </Reveal>
        <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {features.map((feature, i) => (
            <Reveal key={feature.title} delay={i * 70}>
              <article className="group flex h-full flex-col rounded-2xl border border-line bg-white p-6 shadow-card transition-all duration-300 hover:-translate-y-1.5 hover:border-brand-300 hover:shadow-lift">
                <span className="grid h-11 w-11 place-items-center rounded-xl bg-brand-50 text-brand-700 ring-1 ring-brand-100 transition-colors duration-300 group-hover:bg-brand-700 group-hover:text-white">
                  <feature.icon className="h-[22px] w-[22px]" strokeWidth={1.9} />
                </span>
                <h3 className="mt-5 font-display text-[19px] font-semibold tracking-tight text-ink">{feature.title}</h3>
                <p className="mt-2.5 flex-1 text-sm leading-relaxed text-ink-soft">{feature.body}</p>
                <p className="mt-5 border-t border-line pt-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-stone-400">{feature.tag}</p>
              </article>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
