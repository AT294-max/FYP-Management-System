/** Human-readable labels for values stored as internal workflow identifiers. */
export function formatFormationMethod(method: string): string {
  const trimmed = method.trim();
  const key = trimmed.toLowerCase().replace(/[\s_-]+/g, "");
  switch (key) {
    case "admincreated": return "Administrator-created";
    case "studentproposal": return "Student proposal";
    default: return trimmed.replace(/([a-z0-9])([A-Z])/g, "$1 $2") || "Not specified";
  }
}

export function formatEntityType(entityType: string): string {
  const labels: Record<string, string> = {
    fypgroup: "Group",
    groupinvitation: "Group invitation",
    evaluation: "Evaluation",
    evaluationcorrection: "Mark correction",
    academicsession: "Academic session",
    rubriccriterion: "Rubric criterion",
    milestone: "Milestone",
    submission: "Submission",
    project: "Project",
    student: "Student",
    advisor: "Advisor",
    guidelinedocument: "Guideline",
    deadlinechangerequest: "Deadline request",
  };
  const trimmed = entityType.trim();
  const key = trimmed.toLowerCase().replace(/[\s_-]+/g, "");
  return labels[key] ?? trimmed.replace(/([a-z0-9])([A-Z])/g, "$1 $2");
}

export function formatRole(role: string): string {
  switch (role.trim().toLowerCase()) {
    case "admin": return "Administrator";
    case "advisor": return "Advisor";
    case "student": return "Student";
    default: return role;
  }
}

export function formatStatusLabel(status: string): string {
  const normalized = status.trim().toLowerCase().replace(/[\s_]+/g, "-");
  const labels: Record<string, string> = {
    approved: "Approved",
    "revision-requested": "Revision requested",
    revisionrequested: "Revision requested",
    rejected: "Rejected",
    submitted: "Submitted",
    pendingreview: "Awaiting review",
    "pending-review": "Awaiting review",
    pending: "Pending",
    completed: "Completed",
    published: "Published",
    draft: "Draft",
    proposed: "Proposed",
    inprogress: "In progress",
    "in-progress": "In progress",
  };
  return labels[normalized] ?? status;
}
