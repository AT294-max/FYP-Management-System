/**
 * Student AI Project Assistant — MOCK response engine.
 *
 * This module exists so the chat experience is fully interactive during the
 * frontend phase without calling any AI provider. In production the UI will
 * POST the conversation to an ASP.NET Core endpoint which holds the provider
 * key server-side (docs/AI_ASSISTANT.md). Keep these responses clearly
 * separated and generic: they must never present invented university rules,
 * deadlines, or marks as verified facts.
 */

export interface AssistantReply {
  text: string;
  topic: string;
}

interface Topic {
  name: string;
  triggers: string[];
  reply: string;
}

const TOPICS: Topic[] = [
  {
    name: "feedback",
    triggers: ["feedback", "comment", "revision", "review", "advisor said", "rejected", "improve", "fix"],
    reply: `Here's a practical way to work through your advisor's feedback:

- **Restate each comment in your own words.** If you can't summarise it, ask your advisor for one clarifying example before editing.
- **Sort comments into "quick fixes" and "structural".** Fix the quick ones first, then block focused time for structural changes like objectives or methodology.
- **Turn every request into a checkable edit.** For example, "objectives must be measurable" becomes: each objective names a metric, a target value, and how you'll measure it.
- **Reply with a change log.** When you resubmit, list what changed and where — advisors review revisions much faster this way.

Remember: your advisor's written feedback in the portal is the authoritative version, not my interpretation of it.`,
  },
  {
    name: "objectives",
    triggers: ["objective", "goal", "aim", "scope", "measurable", "smart"],
    reply: `Strong FYP objectives are specific, measurable, and individually testable. A reliable pattern:

- **Verb + artefact + metric.** "Implement a positioning engine achieving a median error under 3 metres across 20 test routes" is measurable; "build a good navigation system" is not.
- **3–5 objectives** is the range most departments expect — check your official guidelines for the exact requirement.
- **Map each objective to an evaluation.** If you can't say how you'll demonstrate success, the objective needs work.
- **Order them by dependency.** Dataset → engine → application → evaluation reads as a plan, not a wish list.

Your published guidelines and proposal template define the required format — treat those as the source of truth.`,
  },
  {
    name: "milestones",
    triggers: ["milestone", "plan", "schedule", "timeline", "week", "behind", "stuck", "procrastinating", "organize", "organise", "manage"],
    reply: `Here's a simple way to plan milestones that survives contact with reality:

- **Work backwards from the official deadlines** shown in your portal — never from today's optimism.
- **Make milestones verifiable.** "Positioning engine runs on 10 recorded traces" can be checked off; "work on engine" cannot.
- **Timebox to 1–2 weeks per milestone.** Longer spans hide risk until it's expensive.
- **Surface blockers in writing to your advisor early** — a flagged risk with a mitigation plan reads as professionalism, not failure.

The milestone dates that actually bind you are the ones your advisor and coordinator set in the portal.`,
  },
  {
    name: "proposal",
    triggers: ["proposal", "structure", "abstract", "literature", "methodology", "chapter", "write", "report", "document"],
    reply: `A well-structured proposal typically covers these sections:

- **Abstract** — the whole project in ~200 words, written last.
- **Problem statement** — who hurts, how you know, and why existing answers fall short.
- **Objectives & scope** — measurable goals plus an explicit "out of scope" list.
- **Related work** — 5–8 sources compared on what they actually do, not just summarised.
- **Methodology** — your technical approach with justification for each choice.
- **Timeline & risks** — milestones plus what could go wrong and your mitigation.

Check the official "Proposal structure & formatting" guideline in your portal for the required template, citation style, and page limits.`,
  },
  {
    name: "evaluation",
    triggers: ["rubric", "marks", "grade", "evaluation", "score", "criteria", "viva", "present"],
    reply: `Your project is marked against the published rubric — the exact criteria and weightings are defined in the official guidelines in your portal. General advice that holds regardless:

- **Read each criterion as a question to answer in your report.** If a criterion covers testing, have a testing chapter with real numbers.
- **Show evidence, not adjectives.** Tables, accuracy figures, and before/after comparisons score better than "works well".
- **Prepare the viva from your limitations.** Examiners trust students who can explain what their system *cannot* do and why.

I can't tell you your marks — only officially published results in the Results screen are authoritative.`,
  },
  {
    name: "deadlines",
    triggers: ["deadline", "due", "late", "extension", "overdue", "submission window"],
    reply: `For anything date-related, trust only what the portal shows:

- **Official deadlines** are set by the coordinator and appear on your dashboard and the milestones screen.
- **Internal milestones and revision deadlines** are set by your advisor for your group specifically.
- If you need an official deadline changed, **your advisor can request it — only the coordinator can change it.**

If something in the schedule looks impossible, raise it with your advisor now rather than after the deadline passes.`,
  },
];

const FALLBACK = `I can help you think through your project — try asking about:

- Understanding or acting on **advisor feedback**
- Writing **measurable objectives** or a **proposal structure**
- **Planning milestones** when you're behind
- Preparing for **evaluation or the viva**

I'll always defer to your official guidelines and your advisor for anything that counts as policy.`;

const REFUSAL_NOTE =
  "";

export const assistantSuggestedPrompts = [
  "My advisor asked for measurable objectives — what does that mean?",
  "Help me plan milestones for the next four weeks",
  "How should I structure my proposal document?",
  "I got a revision request, where do I start?",
  "How can I prepare for the viva?",
];

function detectTopic(prompt: string): Topic | null {
  const text = prompt.toLowerCase();
  let best: { topic: Topic; hits: number } | null = null;
  for (const topic of TOPICS) {
    const hits = topic.triggers.filter((t) => text.includes(t)).length;
    if (hits > 0 && (!best || hits > best.hits)) best = { topic, hits };
  }
  return best?.topic ?? null;
}

/**
 * Generates a reply with a simulated "thinking" delay followed by streamed
 * chunks, so the UI can show typing and progressive rendering exactly as it
 * will with the real backend endpoint.
 */
export async function generateAssistantReply(
  prompt: string,
  onChunk: (partial: string) => void,
  signal?: { cancelled: boolean },
): Promise<AssistantReply> {
  await new Promise((resolve) => setTimeout(resolve, 700 + Math.random() * 500));
  const topic = detectTopic(prompt);
  const text = (topic?.reply ?? FALLBACK) + REFUSAL_NOTE;
  const words = text.split(/(\s+)/); // keep whitespace so rejoining is lossless
  let emitted = "";
  for (let i = 0; i < words.length; i += 5) {
    if (signal?.cancelled) break;
    emitted += words.slice(i, i + 5).join("");
    onChunk(emitted);
    await new Promise((resolve) => setTimeout(resolve, 26));
  }
  return { text, topic: topic?.name ?? "general" };
}
