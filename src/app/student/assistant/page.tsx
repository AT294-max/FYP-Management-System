"use client";

import { useRef, useState } from "react";
import { useRemoteRequest } from "@/hooks/use-remote-request";
import { BookOpen, Send, Sparkles } from "lucide-react";
import { Badge, Button, Card, CardHeader, EmptyState, Input } from "@/components/ui";
import {
  askGuidelineAssistant,
  getActiveGuidelines,
  type AssistantChatResponse,
  type GuidelineRecord,
} from "@/services/lifecycle-api";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  sources?: AssistantChatResponse["sources"];
  fallbackUsed?: boolean;
  usedAiProvider?: boolean;
}

const SUGGESTIONS = [
  "What are the group formation size rules?",
  "How do I submit my proposal or thesis PDF?",
  "How are final year project evaluations graded?",
];

export default function StudentAssistantPage() {
  const [guidelines, setGuidelines] = useState<GuidelineRecord[]>([]);
  const [question, setQuestion] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [guidelineReloadKey, setGuidelineReloadKey] = useState(0);
  const messageCounter = useRef(0);

  const { loading: loadingGuidelines, error: guidelineError } = useRemoteRequest(
    isActive => getActiveGuidelines().then(rows => {
      if (isActive()) setGuidelines(rows);
    }),
    [guidelineReloadKey],
  );

  const sendPrompt = async (text?: string) => {
    const prompt = (text ?? question).trim();
    if (!prompt || sending) return;
    setError(null);
    setSending(true);
    if (!text) setQuestion("");

    messageCounter.current += 1;
    const userMsg: ChatMessage = {
      id: `user-${messageCounter.current}`,
      role: "user",
      content: prompt,
    };
    setMessages(prev => [...prev, userMsg]);

    try {
      const reply = await askGuidelineAssistant(prompt);
      setMessages(prev => [
        ...prev,
        {
          id: `assistant-${messageCounter.current}`,
          role: "assistant",
          content: reply.answer,
          sources: reply.sources,
          fallbackUsed: reply.fallbackUsed,
          usedAiProvider: reply.usedAiProvider,
        },
      ]);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not reach the guideline assistant.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-display text-[26px] font-semibold tracking-tight text-ink">Guideline Assistant</h2>
          <Badge tone="brand">Grounded in approved guidelines</Badge>
        </div>
        <p className="mt-1 text-sm text-ink-soft">
          Ask questions about FYP rules, group sizes, submission formats, and evaluation policies. Answers cite coordinator-approved guidelines only.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="flex flex-col lg:col-span-3">
          <CardHeader
            title="Ask the assistant"
            subtitle="Ask about official FYP rules and guidelines"
          />
          <div className="flex-1 space-y-4 px-5 py-5 sm:px-6">
            {messages.length === 0 ? (
              <div className="space-y-4">
                <EmptyState
                  icon={<Sparkles className="h-5 w-5" />}
                  title="Ask about official FYP guidelines"
                  body="Try one of the common questions below or enter your own question."
                />
                <div className="flex flex-wrap justify-center gap-2">
                  {SUGGESTIONS.map(s => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => void sendPrompt(s)}
                      className="rounded-full border border-line bg-cream px-3.5 py-1.5 text-xs font-medium text-ink transition hover:border-brand-300 hover:bg-brand-50"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {messages.map(msg => (
                  <div
                    key={msg.id}
                    className={
                      msg.role === "user"
                        ? "ml-auto max-w-[85%] rounded-2xl bg-brand-700 px-4 py-3 text-sm text-white"
                        : "mr-auto max-w-[92%] rounded-2xl border border-line bg-cream/60 px-4 py-3 text-sm text-ink"
                    }
                  >
                    <p className="whitespace-pre-line leading-relaxed">{msg.content}</p>
                    {msg.role === "assistant" ? (
                      <div className="mt-3 space-y-2 border-t border-line/60 pt-2.5">
                        {msg.fallbackUsed ? (
                          <p className="text-[11px] font-medium text-amber-700">
                            I couldn&apos;t find an exact match. Here is general guideline guidance.
                          </p>
                        ) : (
                          <p className="text-[11px] font-medium text-brand-700">
                            Answered using approved guidelines.
                          </p>
                        )}
                        {msg.sources && msg.sources.length > 0 ? (
                          <div className="flex flex-wrap gap-1.5">
                            {msg.sources.map(src => (
                              <Badge key={src.id} tone="stone">
                                {src.title} · {src.category} · v{src.version}
                              </Badge>
                            ))}
                          </div>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
            )}

            {error ? (
              <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
                {error}
              </p>
            ) : null}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendPrompt();
            }}
            className="flex items-center gap-2 border-t border-line/70 px-5 py-4 sm:px-6"
          >
            <Input
              value={question}
              onChange={e => setQuestion(e.target.value)}
              placeholder="Ask a question about official FYP guidelines…"
              maxLength={1000}
              disabled={sending}
            />
            <Button type="submit" loading={sending} disabled={!question.trim()}>
              <Send className="h-4 w-4" /> Ask
            </Button>
          </form>
        </Card>

        <Card className="h-fit lg:col-span-2">
          <CardHeader
            title="Approved guideline library"
            subtitle={`${guidelines.length} active document${guidelines.length === 1 ? "" : "s"}`}
          />
          <div className="space-y-3 px-5 py-5 sm:px-6">
            {guidelineError ? (
              <div className="rounded-xl border border-red-200 bg-red-50 p-3">
                <p role="alert" className="text-sm text-red-700">Could not load approved guidelines: {guidelineError}</p>
                <button type="button" className="mt-2 text-xs font-semibold text-brand-700 underline" onClick={() => setGuidelineReloadKey(key => key + 1)}>Retry</button>
              </div>
            ) : loadingGuidelines ? (
              <p role="status" className="text-sm text-ink-soft">Loading approved guidelines…</p>
            ) : guidelines.length === 0 ? (
              <EmptyState
                icon={<BookOpen className="h-5 w-5" />}
                title="No active guidelines"
                body="Coordinators have not published active guideline documents yet."
              />
            ) : (
              guidelines.map(g => (
                <div key={g.id} className="rounded-xl border border-line p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-ink">{g.title}</p>
                    <Badge tone="stone">{g.category} · v{g.version}</Badge>
                  </div>
                  {g.contentText ? (
                    <p className="mt-1.5 line-clamp-3 text-xs leading-relaxed text-ink-soft">
                      {g.contentText}
                    </p>
                  ) : null}
                </div>
              ))
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
