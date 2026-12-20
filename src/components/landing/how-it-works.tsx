import { GraduationCap, ShieldCheck, Users } from "lucide-react";
import { Reveal } from "./reveal";

const steps = [
  {
    n: "01",
    title: "Form your group",
    body: "Propose a group and project idea, or join one created by the coordinator. Proposals are reviewed before activation.",
  },
  {
    n: "02",
    title: "Develop with your advisor",
    body: "Hit internal milestones, exchange structured feedback, and keep your project details and objectives current.",
  },
  {
    n: "03",
    title: "Submit versions",
    body: "Upload proposal, progress, and final reports as PDF or DOCX. Each version keeps its review trail.",
  },
  {
    n: "04",
    title: "Get evaluated & published",
    body: "Advisors score against the official rubric; the coordinator publishes. Only then do marks become visible.",
  },
];

const roles = [
  {
    icon: GraduationCap,
    role: "Students",
    points: ["Propose groups & invite teammates", "Submit versions, track feedback", "See marks after publication"],
  },
  {
    icon: Users,
    role: "Advisors",
    points: ["Review only assigned groups", "Set internal milestones", "Score with the official rubric"],
  },
  {
    icon: ShieldCheck,
    role: "Administrators",
    points: ["Manage people, groups & sessions", "Assign advisors, keep history", "Publish results with full audit"],
  },
];

export function HowItWorks() {
  return (
    <section id="how-it-works" className="relative scroll-mt-24 overflow-hidden py-24">
      <div className="absolute inset-0 bg-dots opacity-40 [mask-image:radial-gradient(ellipse_70%_60%_at_50%_0%,black,transparent)]" aria-hidden />
      <div className="relative mx-auto max-w-6xl px-5 sm:px-8">
        <Reveal className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand-700">How it works</p>
          <h2 className="mt-3 font-display text-[clamp(1.9rem,4vw,2.9rem)] font-semibold leading-tight tracking-tight text-ink">
            One semester, <em className="italic text-brand-700">four clear stages.</em>
          </h2>
        </Reveal>

        <ol className="relative mt-16 grid gap-10 sm:grid-cols-2 lg:grid-cols-4 lg:gap-6">
          <div className="absolute left-0 right-0 top-7 hidden border-t-2 border-dashed border-brand-200 lg:block" aria-hidden />
          {steps.map((step, i) => (
            <Reveal as="li" key={step.n} delay={i * 90} className="relative">
              <span className="relative z-10 grid h-14 w-14 place-items-center rounded-2xl border border-brand-200 bg-white font-display text-xl font-semibold italic text-brand-700 shadow-card">
                {step.n}
              </span>
              <h3 className="mt-5 font-display text-xl font-semibold tracking-tight text-ink">{step.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-ink-soft">{step.body}</p>
            </Reveal>
          ))}
        </ol>

        <div className="mt-20 grid gap-5 md:grid-cols-3">
          {roles.map((role, i) => (
            <Reveal key={role.role} delay={i * 80}>
              <div className="h-full rounded-2xl border border-line bg-white p-6 shadow-card">
                <div className="flex items-center gap-3">
                  <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-700 text-white">
                    <role.icon className="h-5 w-5" />
                  </span>
                  <h3 className="font-display text-lg font-semibold tracking-tight text-ink">{role.role}</h3>
                </div>
                <ul className="mt-4 space-y-2.5">
                  {role.points.map((point) => (
                    <li key={point} className="flex items-start gap-2.5 text-sm leading-snug text-ink-soft">
                      <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-brand-500" />
                      {point}
                    </li>
                  ))}
                </ul>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
