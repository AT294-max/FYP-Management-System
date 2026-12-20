"use client";

import { useState } from "react";
import { MessageCircleQuestion, Plus } from "lucide-react";
import { faqEntries } from "@/data/faq";
import { cn } from "@/lib/utils";
import { Reveal } from "./reveal";

export function Faq() {
  const [openId, setOpenId] = useState<string | null>(faqEntries[1]?.id ?? null);
  const items = faqEntries.slice(0, 6);

  return (
    <section id="faq" className="scroll-mt-24 border-y border-line bg-cream py-24">
      <div className="mx-auto grid max-w-6xl gap-12 px-5 sm:px-8 lg:grid-cols-[0.9fr_1.1fr]">
        <Reveal>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand-700">FAQ</p>
          <h2 className="mt-3 font-display text-[clamp(1.9rem,4vw,2.7rem)] font-semibold leading-tight tracking-tight text-ink">
            Questions, <em className="italic text-brand-700">answered plainly.</em>
          </h2>
          <p className="mt-4 max-w-md text-[15px] leading-relaxed text-ink-soft">
            The essentials about groups, submissions, advisors, and marks. For anything else, use the instant FAQ
            assistant in the corner — it answers from this same knowledge base, no sign-in needed.
          </p>
          <div className="mt-6 inline-flex items-center gap-3 rounded-2xl border border-brand-200 bg-brand-50 px-4 py-3 text-sm text-brand-900">
            <MessageCircleQuestion className="h-5 w-5 shrink-0" />
            <span>The FAQ assistant works without an account — try a suggested question.</span>
          </div>
        </Reveal>
        <Reveal delay={120}>
          <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-white shadow-card">
            {items.map((item) => {
              const open = openId === item.id;
              return (
                <div key={item.id}>
                  <button
                    type="button"
                    onClick={() => setOpenId(open ? null : item.id)}
                    aria-expanded={open}
                    className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition hover:bg-cream/70 sm:px-6"
                  >
                    <span className="text-[15px] font-semibold text-ink">{item.question}</span>
                    <span className={cn("grid h-7 w-7 shrink-0 place-items-center rounded-full border border-line text-ink-soft transition-transform duration-300", open && "rotate-45 border-brand-300 bg-brand-50 text-brand-800")}>
                      <Plus className="h-4 w-4" />
                    </span>
                  </button>
                  <div className={cn("grid transition-all duration-300 ease-out", open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0")}>
                    <div className="overflow-hidden">
                      <p className="px-5 pb-5 text-sm leading-relaxed text-ink-soft sm:px-6">{item.answer}</p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </Reveal>
      </div>
    </section>
  );
}
