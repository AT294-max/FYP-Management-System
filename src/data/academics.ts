import type { AcademicSession, EvaluationCriterion, Guideline, OfficialDeadline } from "@/types";

export const sessions: AcademicSession[] = [
  { id: "ses-1", name: "Fall 2025", startDate: "2025-09-01T09:00:00", endDate: "2026-01-16T17:00:00", status: "archived" },
  { id: "ses-2", name: "Spring 2026", startDate: "2026-02-02T09:00:00", endDate: "2026-06-30T17:00:00", status: "active" },
  { id: "ses-3", name: "Fall 2026", startDate: "2026-09-07T09:00:00", endDate: "2027-01-22T17:00:00", status: "upcoming" },
];

export const officialDeadlines: OfficialDeadline[] = [
  { id: "dl-1", sessionId: "ses-2", type: "proposal", title: "Project proposal report", dueDate: "2026-03-06T23:59:00", description: "Approved proposal document submitted through the portal." },
  { id: "dl-2", sessionId: "ses-2", type: "progress", title: "Progress report", dueDate: "2026-04-17T23:59:00", description: "Mid-semester progress against agreed milestones." },
  { id: "dl-3", sessionId: "ses-2", type: "final", title: "Final project report", dueDate: "2026-06-05T23:59:00", description: "Complete final report including testing and evaluation chapters." },
  { id: "dl-4", sessionId: "ses-2", type: "viva", title: "Viva & project demonstration", dueDate: "2026-06-19T17:00:00", description: "In-person demonstration and viva voce with the evaluation panel." },
  { id: "dl-5", sessionId: "ses-2", type: "publication", title: "Result publication", dueDate: "2026-06-26T17:00:00", description: "Official marks published by the FYP coordinator." },
];

/**
 * Official rubric (mirrors guideline g-3). Evaluation totals are always the
 * sum of criterion-level scores — a client-supplied total is never trusted
 * (agent.md §6).
 */
export const evaluationRubric: EvaluationCriterion[] = [
  { id: "crit-1", name: "Problem definition & objectives", maxMarks: 10 },
  { id: "crit-2", name: "Literature review & analysis", maxMarks: 15 },
  { id: "crit-3", name: "Design & implementation", maxMarks: 30 },
  { id: "crit-4", name: "Testing & evaluation", maxMarks: 15 },
  { id: "crit-5", name: "Documentation & presentation", maxMarks: 30 },
];

export const guidelines: Guideline[] = [
  {
    id: "g-1",
    title: "Proposal structure & formatting",
    category: "Submissions",
    content:
      "Proposals must include: abstract (max 200 words), problem statement, objectives (3–5, measurable), scope, related work, proposed methodology, tools & technologies, expected outcomes, and a semester timeline. Use the department template; PDF or DOCX, max 10 MB.",
    updatedAt: "2026-02-03T10:00:00",
  },
  {
    id: "g-2",
    title: "Plagiarism & academic integrity",
    category: "Policy",
    content:
      "All reports are screened through the plagiarism detection workflow. Similarity above institutional limits must be addressed through a revision and resubmission before the official deadline. Fabricated results or uncited sources may lead to referral to the departmental committee.",
    updatedAt: "2026-02-03T10:00:00",
  },
  {
    id: "g-3",
    title: "Evaluation rubric & marking scheme",
    category: "Assessment",
    content:
      "Projects are marked out of 100 across five criteria: problem definition & objectives (10), literature review & analysis (15), design & implementation (30), testing & evaluation (15), and documentation & presentation (30). Criterion scores are awarded by the advisor and released only after official publication by the coordinator.",
    updatedAt: "2026-02-05T10:00:00",
  },
  {
    id: "g-4",
    title: "Group formation rules",
    category: "Groups",
    content:
      "Groups consist of 2–4 students from the same academic session. A student may belong to only one active FYP group per session. Groups may be formed directly by the coordinator or proposed by students; every student proposal is reviewed before it becomes an approved, active group.",
    updatedAt: "2026-02-05T10:00:00",
  },
];
