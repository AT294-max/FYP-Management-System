import type {
  AssignmentRecord,
  Evaluation,
  Group,
  GroupProposal,
  Milestone,
  Project,
  Submission,
} from "@/types";

export const groups: Group[] = [
  { id: "grp-1", code: "FYP-26-03", name: "CodeAtlas", sessionId: "ses-2", memberIds: ["stu-1", "stu-2", "stu-3"], advisorId: "adv-1", origin: "proposal", status: "active", createdAt: "2026-02-12T10:30:00" },
  { id: "grp-2", code: "FYP-26-01", name: "Visionary", sessionId: "ses-2", memberIds: ["stu-4", "stu-5"], advisorId: "adv-2", origin: "admin", status: "active", createdAt: "2026-02-09T09:00:00" },
  { id: "grp-3", code: "FYP-26-02", name: "QuantumLeap", sessionId: "ses-2", memberIds: ["stu-6", "stu-7"], advisorId: "adv-1", origin: "admin", status: "active", createdAt: "2026-02-10T09:00:00" },
  { id: "grp-4", code: "FYP-26-04", name: "ByteForge", sessionId: "ses-2", memberIds: ["stu-8", "stu-9"], advisorId: "adv-3", origin: "proposal", status: "active", createdAt: "2026-02-11T14:00:00" },
  { id: "grp-5", code: "FYP-26-05", name: "NeuraLabs", sessionId: "ses-2", memberIds: ["stu-13", "stu-14"], advisorId: "adv-4", origin: "admin", status: "active", createdAt: "2026-02-12T09:30:00" },
];

export const groupProposals: GroupProposal[] = [
  {
    id: "prop-0",
    title: "CampusNav — BLE indoor navigation for campus buildings",
    domain: "Mobile & Ubiquitous Computing",
    summary:
      "An Android application that uses low-energy Bluetooth beacons and trilateration to guide students through campus buildings, with accessible turn-by-turn voice instructions.",
    objectives: [
      "Survey beacon placement and build a signal-strength dataset for the CS and EE blocks.",
      "Implement a trilateration positioning engine with filtering for signal noise.",
      "Deliver an accessible navigation app with voice guidance and offline maps.",
    ],
    sessionId: "ses-2",
    proposedById: "stu-1",
    memberIds: ["stu-1", "stu-2", "stu-3"],
    status: "approved",
    submittedAt: "2026-02-08T13:20:00",
    reviewedAt: "2026-02-12T10:30:00",
    reviewNote: "Clear scope and measurable objectives. Approved and registered as group FYP-26-03.",
  },
  {
    id: "prop-2",
    title: "MessMate — hostel mess feedback aggregator",
    domain: "Web Applications",
    summary: "A feedback collection web app for hostel mess menus.",
    objectives: ["Collect daily meal ratings.", "Show weekly summaries to mess staff."],
    sessionId: "ses-2",
    proposedById: "stu-1",
    memberIds: ["stu-1", "stu-2"],
    status: "rejected",
    submittedAt: "2026-02-05T09:00:00",
    reviewedAt: "2026-02-06T11:00:00",
    reviewNote: "Scope too narrow for a final year project and duplicates existing survey tooling. Please resubmit with a stronger technical contribution.",
  },
  {
    id: "prop-3",
    title: "FleetIQ — route optimisation for campus shuttles",
    domain: "Algorithms & Optimisation",
    summary:
      "A scheduling and routing system for campus shuttle buses using graph algorithms on the campus road network, including live occupancy estimates and arrival predictions.",
    objectives: [
      "Model the campus road network as a weighted graph with stop demand data.",
      "Compute optimised routes and headways under peak and off-peak constraints.",
      "Provide a driver console and a student-facing arrival board.",
    ],
    sessionId: "ses-2",
    proposedById: "stu-10",
    memberIds: ["stu-10", "stu-11", "stu-12"],
    status: "pending",
    submittedAt: "2026-03-10T15:45:00",
  },
];

export const projects: Project[] = [
  {
    id: "proj-1",
    groupId: "grp-1",
    title: "CampusNav — BLE indoor navigation for campus buildings",
    domain: "Mobile & Ubiquitous Computing",
    description:
      "CampusNav guides students through campus buildings using trilateration over BLE beacons. The system targets sub-3m positioning accuracy, offline map support, and accessible voice-guided routing for wheelchair-friendly paths.",
    objectives: [
      "Survey beacon placement and build a signal-strength dataset for the CS and EE blocks.",
      "Implement a trilateration positioning engine with Kalman filtering for signal noise.",
      "Deliver an accessible Android app with voice guidance and offline maps.",
      "Evaluate positioning accuracy across 20 test routes in two buildings.",
    ],
    stage: "mid",
    updatedAt: "2026-03-02T12:00:00",
  },
  {
    id: "proj-2",
    groupId: "grp-2",
    title: "SignSpeak — Urdu sign language recognition",
    domain: "Computer Vision",
    description:
      "A real-time recognition pipeline for Urdu sign language gestures using landmark extraction and a temporal classifier, aimed at a classroom assistance tool.",
    objectives: [
      "Record and annotate a dataset of 40 core signs with 25 signers.",
      "Train a landmark-based temporal classifier with augmentation.",
      "Build a webcam demo with sentence suggestions.",
    ],
    stage: "mid",
    updatedAt: "2026-02-28T12:00:00",
  },
  {
    id: "proj-3",
    groupId: "grp-3",
    title: "EduMetrics — learning analytics dashboard",
    domain: "Data Analytics",
    description:
      "An instructor dashboard that aggregates LMS activity data to surface at-risk students early, with explainable indicators rather than black-box scores.",
    objectives: [
      "Define explainable engagement indicators with faculty.",
      "Build ingestion jobs for LMS activity exports.",
      "Ship a dashboard with cohort and student drill-down views.",
    ],
    stage: "proposal",
    updatedAt: "2026-03-01T12:00:00",
  },
  {
    id: "proj-4",
    groupId: "grp-4",
    title: "AgriSense — crop disease detection from leaf imagery",
    domain: "Computer Vision",
    description:
      "A mobile-first tool that detects common wheat leaf diseases from photographs, with on-device inference for low-connectivity field use.",
    objectives: [
      "Curate a labelled dataset of four wheat diseases with local agronomists.",
      "Train a quantized on-device classifier.",
      "Validate with a field trial across three farms.",
    ],
    stage: "final",
    updatedAt: "2026-03-05T12:00:00",
  },
  {
    id: "proj-5",
    groupId: "grp-5",
    title: "StockPulse — sentiment-driven market alerts",
    domain: "NLP & FinTech",
    description:
      "A stream-processing prototype that scores financial news sentiment and generates watch-list alerts for retail investors.",
    objectives: [
      "Fine-tune a finance-domain sentiment model.",
      "Correlate sentiment shocks with price movements.",
      "Deliver an alerting web app with watch lists.",
    ],
    stage: "proposal",
    updatedAt: "2026-02-26T12:00:00",
  },
];

export const submissions: Submission[] = [
  {
    id: "sub-1", groupId: "grp-1", type: "proposal", version: 1,
    fileName: "CampusNav_Proposal_v1.pdf", fileType: "pdf", fileSizeKB: 1814,
    note: "Initial proposal draft.", submittedById: "stu-1", submittedAt: "2026-02-20T16:10:00",
    status: "revision-requested",
    feedback: [
      { id: "fb-1", advisorId: "adv-1", action: "revision-requested", comment: "Objectives need to be measurable — state the target positioning accuracy and the evaluation routes. Also add a short risk section for beacon battery maintenance.", createdAt: "2026-02-22T10:00:00" },
    ],
  },
  {
    id: "sub-2", groupId: "grp-1", type: "proposal", version: 2,
    fileName: "CampusNav_Proposal_v2.pdf", fileType: "pdf", fileSizeKB: 2036,
    note: "Addressed review comments: measurable objectives + risk section.", submittedById: "stu-1", submittedAt: "2026-02-27T11:30:00",
    status: "approved",
    feedback: [
      { id: "fb-2", advisorId: "adv-1", action: "approved", comment: "Well revised. Objectives are now testable and the risk section is realistic. Proceed to the beacon survey milestone.", createdAt: "2026-02-28T09:30:00" },
    ],
  },
  {
    id: "sub-3", groupId: "grp-1", type: "progress", version: 1,
    fileName: "CampusNav_Progress_v1.pdf", fileType: "pdf", fileSizeKB: 3420,
    note: "Mid-semester progress: survey dataset + positioning engine alpha.", submittedById: "stu-2", submittedAt: "2026-03-12T18:05:00",
    status: "pending-review",
    feedback: [],
  },
  {
    id: "sub-4", groupId: "grp-2", type: "proposal", version: 1,
    fileName: "SignSpeak_Proposal_v1.pdf", fileType: "pdf", fileSizeKB: 2240,
    note: "Proposal with dataset plan.", submittedById: "stu-4", submittedAt: "2026-02-18T14:00:00",
    status: "approved",
    feedback: [
      { id: "fb-3", advisorId: "adv-2", action: "approved", comment: "Strong dataset plan. Keep signer consent forms on file.", createdAt: "2026-02-19T10:00:00" },
    ],
  },
  {
    id: "sub-5", groupId: "grp-2", type: "progress", version: 1,
    fileName: "SignSpeak_Progress_v1.docx", fileType: "docx", fileSizeKB: 4120,
    note: "Progress: dataset at 70%, baseline model trained.", submittedById: "stu-5", submittedAt: "2026-03-09T19:40:00",
    status: "revision-requested",
    feedback: [
      { id: "fb-4", advisorId: "adv-2", action: "revision-requested", comment: "Include per-class accuracy, not just overall. Add a confusion matrix for the ten most-confused signs and a plan for the remaining 30% of recordings.", createdAt: "2026-03-11T11:00:00" },
    ],
  },
  {
    id: "sub-6", groupId: "grp-3", type: "proposal", version: 1,
    fileName: "EduMetrics_Proposal_v1.pdf", fileType: "pdf", fileSizeKB: 1980,
    note: "Proposal for review.", submittedById: "stu-6", submittedAt: "2026-03-13T10:20:00",
    status: "pending-review",
    feedback: [],
  },
  {
    id: "sub-7", groupId: "grp-4", type: "progress", version: 1,
    fileName: "AgriSense_Progress_v1.pdf", fileType: "pdf", fileSizeKB: 5230,
    note: "Progress: 2,300 labelled images, quantized model running on-device.", submittedById: "stu-8", submittedAt: "2026-03-04T20:15:00",
    status: "approved",
    feedback: [
      { id: "fb-5", advisorId: "adv-3", action: "approved", comment: "Excellent field validation progress. Please add battery-consumption numbers in the final report.", createdAt: "2026-03-06T09:00:00" },
    ],
  },
  {
    id: "sub-8", groupId: "grp-4", type: "final", version: 1,
    fileName: "AgriSense_Final_v1.pdf", fileType: "pdf", fileSizeKB: 8410,
    note: "Final report draft including field trial analysis.", submittedById: "stu-9", submittedAt: "2026-03-14T21:00:00",
    status: "approved",
    feedback: [
      { id: "fb-6", advisorId: "adv-3", action: "approved", comment: "Ready for the panel. Tighten the limitations section before viva.", createdAt: "2026-03-15T09:30:00" },
    ],
  },
  {
    id: "sub-9", groupId: "grp-5", type: "proposal", version: 1,
    fileName: "StockPulse_Proposal_v1.pdf", fileType: "pdf", fileSizeKB: 1520,
    note: "Initial proposal.", submittedById: "stu-13", submittedAt: "2026-02-24T13:00:00",
    status: "rejected",
    feedback: [
      { id: "fb-7", advisorId: "adv-4", action: "rejected", comment: "The described system does not demonstrate sufficient technical depth for an FYP. Resubmit with a concrete modelling contribution and evaluation design.", createdAt: "2026-02-25T15:00:00" },
    ],
  },
  {
    id: "sub-10", groupId: "grp-5", type: "proposal", version: 2,
    fileName: "StockPulse_Proposal_v2.pdf", fileType: "pdf", fileSizeKB: 2310,
    note: "Reworked scope with evaluation design.", submittedById: "stu-14", submittedAt: "2026-03-14T16:40:00",
    status: "pending-review",
    feedback: [],
  },
];

export const milestones: Milestone[] = [
  { id: "ms-1", groupId: "grp-1", title: "Beacon survey & signal dataset", description: "Map beacon positions in CS block and collect RSSI samples at 120 reference points.", dueDate: "2026-02-20T17:00:00", createdByRole: "advisor", status: "completed", completedAt: "2026-02-19T15:00:00" },
  { id: "ms-2", groupId: "grp-1", title: "Positioning engine prototype", description: "Trilateration engine with Kalman filter running on sample traces.", dueDate: "2026-03-16T17:00:00", createdByRole: "advisor", status: "completed", completedAt: "2026-03-15T12:00:00" },
  { id: "ms-3", groupId: "grp-1", title: "Android app integration", description: "Integrate positioning engine into the app with map rendering and voice prompts.", dueDate: "2026-04-10T17:00:00", createdByRole: "advisor", status: "upcoming" },
  { id: "ms-4", groupId: "grp-1", title: "Field testing & accuracy report", description: "Run the 20-route evaluation in CS and EE blocks; report median error.", dueDate: "2026-05-08T17:00:00", createdByRole: "advisor", status: "upcoming" },
  { id: "ms-5", groupId: "grp-2", title: "Gesture dataset v2", description: "Complete recordings for all 40 signs with 25 signers.", dueDate: "2026-03-01T17:00:00", createdByRole: "advisor", status: "overdue" },
  { id: "ms-6", groupId: "grp-2", title: "Model retraining with confusion fixes", description: "Retrain with augmentation targeting the ten most-confused sign pairs.", dueDate: "2026-04-05T17:00:00", createdByRole: "advisor", status: "upcoming" },
  { id: "ms-7", groupId: "grp-3", title: "Indicator schema design review", description: "Review the engagement-indicator schema with two faculty volunteers.", dueDate: "2026-04-02T17:00:00", createdByRole: "advisor", status: "upcoming" },
  { id: "ms-8", groupId: "grp-4", title: "Field trial analysis complete", description: "Finish analysis of the three-farm field trial and write the chapter.", dueDate: "2026-03-10T17:00:00", createdByRole: "advisor", status: "completed", completedAt: "2026-03-09T17:30:00" },
];

export const evaluations: Evaluation[] = [
  {
    id: "eval-1",
    groupId: "grp-4",
    advisorId: "adv-3",
    scores: { "crit-1": 8, "crit-2": 12, "crit-3": 25, "crit-4": 12, "crit-5": 24 },
    total: 81,
    maxTotal: 100,
    remarks: "Strong engineering and an unusually thorough field trial. Documentation is clear; limitations could be more candid.",
    status: "submitted",
    submittedAt: "2026-03-16T10:00:00",
  },
  {
    id: "eval-2",
    groupId: "grp-2",
    advisorId: "adv-2",
    scores: { "crit-1": 7, "crit-2": 11, "crit-3": 22, "crit-4": 10, "crit-5": 22 },
    total: 72,
    maxTotal: 100,
    remarks: "Good dataset work; evaluation chapter needs per-class analysis as requested in the progress review.",
    status: "submitted",
    submittedAt: "2026-03-15T14:00:00",
  },
];

/** Assignment history is append-only: reassignment closes a record, never edits it. */
export const assignments: AssignmentRecord[] = [
  { id: "asg-1", groupId: "grp-1", advisorId: "adv-1", assignedBy: "usr-admin", assignedAt: "2026-02-12T11:00:00" },
  { id: "asg-2", groupId: "grp-2", advisorId: "adv-3", assignedBy: "usr-admin", assignedAt: "2026-02-09T09:30:00", endedAt: "2026-03-02T10:00:00", reason: "Workload rebalancing across sections." },
  { id: "asg-3", groupId: "grp-2", advisorId: "adv-2", assignedBy: "usr-admin", assignedAt: "2026-03-02T10:00:00", reason: "Reassigned after workload rebalancing." },
  { id: "asg-4", groupId: "grp-3", advisorId: "adv-1", assignedBy: "usr-admin", assignedAt: "2026-02-10T09:30:00" },
  { id: "asg-5", groupId: "grp-4", advisorId: "adv-3", assignedBy: "usr-admin", assignedAt: "2026-02-11T15:00:00" },
  { id: "asg-6", groupId: "grp-5", advisorId: "adv-4", assignedBy: "usr-admin", assignedAt: "2026-02-12T09:45:00" },
];
