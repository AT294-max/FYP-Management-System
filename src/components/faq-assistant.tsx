"use client";

import { useEffect, useRef, useState } from "react";
import { CornerDownLeft, MessageCircleQuestion, Sparkles, X } from "lucide-react";
import { answerQuestion } from "@/services/faq-bot";
import { suggestedFaqQuestions } from "@/data/faq";
import { cn } from "@/lib/utils";

/**
 * Public FAQ assistant — anonymous visitors, predefined answers, keyword
 * matching only. Deliberately separate from the Student AI Project Assistant
 * (docs/AI_ASSISTANT.md); no AI provider is involved here.
 */

interface ChatMessage {
  id: number;
  from: "bot" | "user";
  text: string;
  related?: string[];
}

const GREETING: ChatMessage = {
  id: 0,
  from: "bot",
  text: "Hi! I'm the portal FAQ assistant. Ask me about group formation, submissions, advisors, deadlines, or how marks work — or tap a suggestion below.",
};

export function FaqAssistant() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([GREETING]);
  const [input, setInput] = useState("");
  const [typing, setTyping] = useState(false);
  const counter = useRef(1);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = scrollRef.current;
    if (node) node.scrollTo({ top: node.scrollHeight, behavior: "smooth" });
  }, [messages, typing, open]);

  const ask = (question: string) => {
    const trimmed = question.trim();
    if (!trimmed || typing) return;
    setInput("");
    setMessages((list) => [...list, { id: counter.current++, from: "user", text: trimmed }]);
    setTyping(true);
    window.setTimeout(() => {
      const result = answerQuestion(trimmed);
      setMessages((list) => [
        ...list,
        {
          id: counter.current++,
          from: "bot",
          text: result.answer,
          related: result.related.map((r) => r.question),
        },
      ]);
      setTyping(false);
    }, 620);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={open ? "Close FAQ assistant" : "Open FAQ assistant"}
        className={cn(
          "fixed bottom-5 right-5 z-[60] grid h-14 w-14 place-items-center rounded-full shadow-panel transition-all duration-300 hover:-translate-y-1",
          open ? "bg-ink text-cream" : "bg-brand-700 text-white hover:bg-brand-800",
        )}
      >
        {open ? <X className="h-6 w-6" /> : <MessageCircleQuestion className="h-6 w-6" />}
      </button>

      {open ? (
        <div className="fixed bottom-[84px] right-5 z-[60] flex h-[min(560px,calc(100dvh-120px))] w-[min(92vw,392px)] flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-panel animate-scale-in">
          <div className="flex items-center gap-3 bg-brand-950 px-4 py-3.5 text-cream">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-800 ring-1 ring-brand-100/20">
              <MessageCircleQuestion className="h-[18px] w-[18px]" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold">Portal FAQ Assistant</p>
              <p className="text-[11px] text-brand-200/85">Instant answers from a predefined knowledge base — no sign-in, no AI calls.</p>
            </div>
          </div>

          <div ref={scrollRef} className="scroll-slim flex-1 space-y-3 overflow-y-auto bg-cream/60 px-4 py-4">
            {messages.map((message) => (
              <div key={message.id} className={cn("flex", message.from === "user" ? "justify-end" : "justify-start")}>
                <div
                  className={cn(
                    "max-w-[86%] rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed shadow-sm",
                    message.from === "user"
                      ? "rounded-br-md bg-brand-700 text-white"
                      : "rounded-bl-md border border-line bg-white text-ink",
                  )}
                >
                  {message.from === "bot" && message.id === 0 ? (
                    <span className="mb-1 flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-brand-700">
                      <Sparkles className="h-3 w-3" /> FAQ assistant
                    </span>
                  ) : null}
                  <p className="whitespace-pre-line">{message.text}</p>
                  {message.related && message.related.length > 0 ? (
                    <div className="mt-2 space-y-1 border-t border-line/80 pt-2">
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-stone-400">Related</p>
                      {message.related.map((question) => (
                        <button
                          key={question}
                          type="button"
                          onClick={() => ask(question)}
                          className="block text-left text-xs font-medium text-brand-700 underline decoration-brand-300 underline-offset-2 hover:text-brand-800"
                        >
                          {question}
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>
              </div>
            ))}
            {typing ? (
              <div className="flex justify-start">
                <div className="flex items-center gap-1.5 rounded-2xl rounded-bl-md border border-line bg-white px-4 py-3 shadow-sm">
                  {[0, 1, 2].map((i) => (
                    <span key={i} className="h-1.5 w-1.5 rounded-full bg-stone-400 animate-dot-bounce" style={{ animationDelay: `${i * 150}ms` }} />
                  ))}
                </div>
              </div>
            ) : null}
          </div>

          <div className="border-t border-line bg-white p-3">
            <div className="scroll-slim mb-2 flex gap-1.5 overflow-x-auto pb-1">
              {suggestedFaqQuestions.map((question) => (
                <button
                  key={question}
                  type="button"
                  onClick={() => ask(question)}
                  className="shrink-0 rounded-full border border-brand-200 bg-brand-50 px-3 py-1.5 text-[11px] font-medium text-brand-800 transition hover:bg-brand-100"
                >
                  {question}
                </button>
              ))}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                ask(input);
              }}
              className="flex items-center gap-2"
            >
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask about groups, marks, submissions…"
                aria-label="Ask the FAQ assistant"
                className="min-w-0 flex-1 rounded-xl border border-line bg-cream px-3.5 py-2.5 text-sm text-ink placeholder:text-stone-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
              />
              <button
                type="submit"
                disabled={!input.trim() || typing}
                aria-label="Send question"
                className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-700 text-white transition hover:bg-brand-800 disabled:opacity-45"
              >
                <CornerDownLeft className="h-4 w-4" />
              </button>
            </form>
          </div>
        </div>
      ) : null}
    </>
  );
}
