import { faqEntries } from "@/data/faq";
import type { FaqEntry } from "@/types";

/**
 * Public FAQ assistant — pure keyword matching over a predefined knowledge
 * base. No AI provider, no backend, works for anonymous visitors.
 *
 * Scoring (documented for the DSA lab): each entry earns +2 per matched
 * keyword and +1 per overlapping content word; the argmax above a small
 * threshold wins, otherwise a safe fallback is returned. O(E · W) over E
 * entries and W query words — trivial at this knowledge-base size.
 */

const STOP_WORDS = new Set([
  "the", "a", "an", "and", "or", "of", "to", "in", "on", "for", "is", "are", "do", "does", "how", "what", "when",
  "who", "can", "i", "my", "me", "we", "you", "your", "it", "this", "that", "with", "about", "tell", "please",
]);

export interface FaqAnswer {
  matched: boolean;
  question?: string;
  answer: string;
  related: FaqEntry[];
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 1 && !STOP_WORDS.has(w));
}

export function answerQuestion(query: string): FaqAnswer {
  const tokens = tokenize(query);
  const related: FaqEntry[] = [];
  let best: { entry: FaqEntry; score: number } | null = null;

  if (tokens.length > 0) {
    for (const entry of faqEntries) {
      let score = 0;
      const questionWords = new Set(tokenize(entry.question));
      for (const token of tokens) {
        if (entry.keywords.some((k) => k === token || k.startsWith(token) || token.startsWith(k))) score += 2;
        else if (questionWords.has(token)) score += 1;
      }
      if (score > 0) related.push(entry);
      if (best === null || score > best.score) best = { entry, score };
    }
  }

  if (best && best.score >= 3) {
    return {
      matched: true,
      question: best.entry.question,
      answer: best.entry.answer,
      related: related.filter((e) => e.id !== best!.entry.id).slice(0, 3),
    };
  }

  return {
    matched: false,
    answer:
      "I don't have a predefined answer for that yet. Try one of the suggested questions, or ask about groups, submissions, advisors, deadlines, evaluations, or published results.",
    related: related.slice(0, 3),
  };
}
