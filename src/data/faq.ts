import type { FaqEntry } from "@/types";

/**
 * Knowledge base for the PUBLIC landing-page FAQ assistant.
 * Keyword matching only — no AI provider, no backend (agent.md § frontend phase).
 * Answers describe the portal itself; they never invent official policy,
 * dates, or marks.
 */
export const faqEntries: FaqEntry[] = [
  {
    id: "faq-1",
    question: "What is the FYP Portal?",
    answer:
      "The FYP Portal is a single system where students, advisors, and administrators manage final year projects: forming groups, assigning advisors, submitting documents, exchanging feedback, tracking milestones, and publishing criterion-based results.",
    keywords: ["what", "portal", "about", "system", "fyp", "purpose"],
  },
  {
    id: "faq-2",
    question: "How do students form or join a group?",
    answer:
      "Two ways: an administrator can create a group directly, or a student can propose a group with 2–4 members from the proposal screen. Every student proposal is reviewed by an administrator before it becomes an active group. A student can only belong to one active group per session.",
    keywords: ["group", "form", "join", "create", "members", "propose", "team", "invite"],
  },
  {
    id: "faq-3",
    question: "How are advisors assigned?",
    answer:
      "The administrator assigns one advisor to each active group. If a group is reassigned, the previous assignment is preserved in the assignment history — nothing is silently overwritten. Advisors only see the groups currently assigned to them.",
    keywords: ["advisor", "assign", "supervisor", "reassign", "allocation"],
  },
  {
    id: "faq-4",
    question: "What file types can I submit?",
    answer:
      "Submissions accept PDF or DOCX files up to 10 MB. Every document you submit becomes a new version — previous versions and their review history are kept, so you can always trace what changed.",
    keywords: ["file", "upload", "submit", "pdf", "docx", "format", "size", "submission", "document"],
  },
  {
    id: "faq-5",
    question: "How does the review and feedback flow work?",
    answer:
      "Your advisor reviews each submission and can approve it, request a revision, or reject it — always with written comments. If a revision is requested, you submit a corrected version which continues the version history.",
    keywords: ["review", "feedback", "approve", "revision", "reject", "comments", "status"],
  },
  {
    id: "faq-6",
    question: "How are projects marked?",
    answer:
      "Advisors score each project against a published rubric (five criteria totalling 100 marks, such as problem definition, literature review, and implementation). The total is computed from criterion-level scores — never typed in directly.",
    keywords: ["marks", "evaluation", "rubric", "grade", "score", "criteria", "marking"],
  },
  {
    id: "faq-7",
    question: "When do students see their marks?",
    answer:
      "Marks stay hidden until the administrator officially publishes results for the session. Once published, your results screen shows the criterion-by-criterion breakdown, the total, and your advisor's remarks.",
    keywords: ["result", "publish", "see", "marks", "when", "release", "visible"],
  },
  {
    id: "faq-8",
    question: "What deadlines does the portal track?",
    answer:
      "Administrators set official session deadlines (proposal, progress report, final report, viva, publication). Advisors can add internal milestones and revision deadlines for their own groups within those limits. Your dashboard always shows the most urgent items first.",
    keywords: ["deadline", "milestone", "schedule", "date", "due", "timeline"],
  },
  {
    id: "faq-9",
    question: "Who can see my submissions?",
    answer:
      "Access follows role boundaries: students see their own group, advisors see only their assigned groups, and administrators oversee the whole session. Files are meant to be downloaded through authorized requests, not public links.",
    keywords: ["privacy", "see", "access", "permission", "who", "secure", "security"],
  },
  {
    id: "faq-10",
    question: "How do I get access to the portal?",
    answer:
      "Accounts for students, advisors, and administrators are provisioned by the department coordinator and authenticated through server-verified credentials. Sign in with your registered email and password to access your role-specific workspace.",
    keywords: ["account", "login", "access", "sign in", "portal", "live", "real"],
  },
];

export const suggestedFaqQuestions = [
  "How do students form a group?",
  "What file types can I submit?",
  "When do students see their marks?",
  "How are advisors assigned?",
];
