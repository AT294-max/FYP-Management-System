import type { AuditLog, NotificationItem } from "@/types";

export const notifications: NotificationItem[] = [
  // Student demo user (stu-1)
  { id: "ntf-1", userId: "stu-1", title: "Proposal v2 approved", body: "Dr. Sara Ahmed approved CampusNav Proposal v2. Proceed to the beacon survey milestone.", type: "success", read: true, createdAt: "2026-02-28T09:35:00" },
  { id: "ntf-2", userId: "stu-1", title: "Revision requested", body: "Proposal v1 needs measurable objectives and a risk section. See feedback for details.", type: "warning", read: true, createdAt: "2026-02-22T10:05:00" },
  { id: "ntf-3", userId: "stu-1", title: "Milestone completed", body: "“Positioning engine prototype” was marked complete by your advisor.", type: "info", read: false, createdAt: "2026-03-15T12:10:00" },
  { id: "ntf-4", userId: "stu-1", title: "Official deadline: progress report", body: "The official progress report deadline for Spring 2026 is 17 Apr 2026.", type: "deadline", read: false, createdAt: "2026-03-14T09:00:00" },
  // Advisor demo user (adv-1)
  { id: "ntf-5", userId: "adv-1", title: "New submission to review", body: "CodeAtlas submitted Progress v1 (CampusNav_Progress_v1.pdf).", type: "info", read: false, createdAt: "2026-03-12T18:10:00" },
  { id: "ntf-6", userId: "adv-1", title: "New submission to review", body: "NeuraLabs submitted Proposal v2 (StockPulse_Proposal_v2.pdf).", type: "info", read: false, createdAt: "2026-03-14T16:45:00" },
  { id: "ntf-7", userId: "adv-1", title: "Milestone due soon", body: "“Android app integration” for CodeAtlas is due 10 Apr 2026.", type: "deadline", read: true, createdAt: "2026-03-13T09:00:00" },
  // Admin demo user (usr-admin)
  { id: "ntf-8", userId: "usr-admin", title: "Group proposal awaiting review", body: "Bilal Hussain proposed “FleetIQ — route optimisation for campus shuttles” (3 members).", type: "warning", read: false, createdAt: "2026-03-10T15:50:00" },
  { id: "ntf-9", userId: "usr-admin", title: "Evaluation submitted", body: "Dr. Hina Yousuf submitted evaluation marks for ByteForge (AgriSense).", type: "info", read: false, createdAt: "2026-03-16T10:05:00" },
  { id: "ntf-10", userId: "usr-admin", title: "Evaluation submitted", body: "Dr. Omar Farooq submitted evaluation marks for Visionary (SignSpeak).", type: "info", read: true, createdAt: "2026-03-15T14:05:00" },
];

export const auditLogs: AuditLog[] = [
  { id: "log-1", actorName: "Ayesha Khan", actorRole: "student", action: "Submitted proposal", entity: "GroupProposal prop-2", details: "“MessMate” proposal submitted for review (2 members).", at: "2026-02-05T09:00:00" },
  { id: "log-2", actorName: "Prof. Nadia Rahman", actorRole: "admin", action: "Rejected proposal", entity: "GroupProposal prop-2", details: "Rejected: scope too narrow; duplicates existing tooling.", at: "2026-02-06T11:00:00" },
  { id: "log-3", actorName: "Ayesha Khan", actorRole: "student", action: "Submitted proposal", entity: "GroupProposal prop-0", details: "“CampusNav” proposal submitted for review (3 members).", at: "2026-02-08T13:20:00" },
  { id: "log-4", actorName: "Prof. Nadia Rahman", actorRole: "admin", action: "Created group", entity: "Group grp-2", details: "Admin-created group FYP-26-01 (Visionary) with 2 members.", at: "2026-02-09T09:00:00" },
  { id: "log-5", actorName: "Prof. Nadia Rahman", actorRole: "admin", action: "Assigned advisor", entity: "Group grp-2", details: "Dr. Hina Yousuf assigned to Visionary.", at: "2026-02-09T09:30:00" },
  { id: "log-6", actorName: "Prof. Nadia Rahman", actorRole: "admin", action: "Approved proposal", entity: "GroupProposal prop-0", details: "Proposal approved; group FYP-26-03 (CodeAtlas) activated.", at: "2026-02-12T10:30:00" },
  { id: "log-7", actorName: "Prof. Nadia Rahman", actorRole: "admin", action: "Assigned advisor", entity: "Group grp-1", details: "Dr. Sara Ahmed assigned to CodeAtlas.", at: "2026-02-12T11:00:00" },
  { id: "log-8", actorName: "Ayesha Khan", actorRole: "student", action: "Submitted document", entity: "Submission sub-1", details: "Proposal v1 uploaded (CampusNav_Proposal_v1.pdf, 1.8 MB).", at: "2026-02-20T16:10:00" },
  { id: "log-9", actorName: "Dr. Sara Ahmed", actorRole: "advisor", action: "Requested revision", entity: "Submission sub-1", details: "Revision requested on Proposal v1: measurable objectives + risk section.", at: "2026-02-22T10:00:00" },
  { id: "log-10", actorName: "Dr. Sara Ahmed", actorRole: "advisor", action: "Approved submission", entity: "Submission sub-2", details: "Proposal v2 approved.", at: "2026-02-28T09:30:00" },
  { id: "log-11", actorName: "Prof. Nadia Rahman", actorRole: "admin", action: "Reassigned advisor", entity: "Group grp-2", details: "Visionary reassigned from Dr. Hina Yousuf to Dr. Omar Farooq. History preserved.", at: "2026-03-02T10:00:00" },
  { id: "log-12", actorName: "Daniyal Raza", actorRole: "student", action: "Submitted document", entity: "Submission sub-3", details: "Progress v1 uploaded (CampusNav_Progress_v1.pdf, 3.3 MB).", at: "2026-03-12T18:05:00" },
  { id: "log-13", actorName: "Bilal Hussain", actorRole: "student", action: "Submitted proposal", entity: "GroupProposal prop-3", details: "“FleetIQ” proposal submitted for review (3 members).", at: "2026-03-10T15:45:00" },
  { id: "log-14", actorName: "Dr. Hina Yousuf", actorRole: "advisor", action: "Submitted evaluation", entity: "Evaluation eval-1", details: "Criterion-based evaluation submitted for ByteForge (81/100). Awaiting publication.", at: "2026-03-16T10:00:00" },
];
