import type {
  AcademicSession,
  Advisor,
  AssignmentRecord,
  AuditLog,
  Evaluation,
  Group,
  GroupProposal,
  Guideline,
  Milestone,
  NotificationItem,
  OfficialDeadline,
  Project,
  Student,
  Submission,
} from "@/types";
import { advisors, students } from "@/data/people";
import { officialDeadlines, guidelines, sessions } from "@/data/academics";
import { assignments, evaluations, groupProposals, groups, milestones, projects, submissions } from "@/data/groups";
import { auditLogs, notifications } from "@/data/notifications";
import { LinkedQueue } from "@/lib/linked-queue";

/**
 * In-memory mock database — the single source of truth for the frontend
 * prototype. Everything in this module will be replaced by calls to the
 * ASP.NET Core Web API (see docs/API.md); the surrounding components keep
 * their current shape.
 *
 * DSA notes (docs/DSA_IMPLEMENTATION.md):
 *  - Entities live in `Map`s keyed by id → O(1) dictionary lookups.
 *  - `studentsByReg` is a secondary hash index by registration number.
 *  - Outgoing notifications are staged in a FIFO queue and drained on commit,
 *    mirroring the queue-based notification worker planned for the backend.
 */

function indexById<T extends { id: string }>(rows: T[]): Map<string, T> {
  return new Map(rows.map((row) => [row.id, { ...row } as T]));
}

class MockStore {
  private listeners = new Set<() => void>();
  private outbox = new LinkedQueue<NotificationItem>();
  private counters = new Map<string, number>();
  version = 0;

  readonly students = indexById(students);
  readonly studentsByReg = new Map(students.map((s) => [s.regNo.toUpperCase(), s.id]));
  readonly advisors = indexById(advisors);
  readonly groups = indexById(groups);
  readonly proposals = indexById(groupProposals);
  readonly projects = indexById(projects);
  readonly submissions = indexById(submissions);
  readonly milestones = indexById(milestones);
  readonly evaluations = indexById(evaluations);
  readonly assignments = indexById(assignments);
  readonly sessions = indexById(sessions);
  readonly deadlines = indexById(officialDeadlines);
  readonly guidelines = indexById(guidelines);
  readonly notifications = indexById(notifications);
  readonly audit = indexById(auditLogs);
  readonly invites = new Map<string, { id: string; fromStudentId: string; toStudentId: string; groupId: string | null; context: string; createdAt: string }>();

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getVersion = (): number => this.version;

  nextId(prefix: string): string {
    const n = (this.counters.get(prefix) ?? 0) + 1;
    this.counters.set(prefix, n);
    return `${prefix}-n${n}`;
  }

  /** Stage a notification; delivered (in FIFO order) on the next commit(). */
  enqueueNotification(item: Omit<NotificationItem, "id" | "read" | "createdAt">): void {
    this.outbox.enqueue({ ...item, id: this.nextId("ntf"), read: false, createdAt: new Date().toISOString() });
  }

  /** Append-only audit trail for consequential actions. */
  log(entry: Omit<AuditLog, "id" | "at">): void {
    const record: AuditLog = { ...entry, id: this.nextId("log"), at: new Date().toISOString() };
    this.audit.set(record.id, record);
  }

  /** Drain the notification queue (FIFO) and publish a new store version. */
  commit(): void {
    let next = this.outbox.dequeue();
    while (next !== undefined) {
      this.notifications.set(next.id, next);
      next = this.outbox.dequeue();
    }
    this.version += 1;
    this.listeners.forEach((listener) => listener());
  }

  // ---- shared read helpers (least-privilege selectors) ----

  listAsArray<T>(map: Map<string, T>): T[] {
    return Array.from(map.values());
  }

  displayName(id: string): string {
    return (
      this.students.get(id)?.name ??
      this.advisors.get(id)?.name ??
      (id === "usr-admin" ? "Prof. Nadia Rahman" : "Unknown user")
    );
  }

  notificationsFor(userId: string): NotificationItem[] {
    return this.listAsArray(this.notifications)
      .filter((n) => n.userId === userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  unreadCount(userId: string): number {
    let count = 0;
    for (const n of this.notifications.values()) if (n.userId === userId && !n.read) count += 1;
    return count;
  }

  markNotificationRead(id: string): void {
    const n = this.notifications.get(id);
    if (n && !n.read) {
      n.read = true;
      this.commit();
    }
  }

  markAllNotificationsRead(userId: string): void {
    let changed = false;
    for (const n of this.notifications.values()) {
      if (n.userId === userId && !n.read) {
        n.read = true;
        changed = true;
      }
    }
    if (changed) this.commit();
  }

  activeSession(): AcademicSession | undefined {
    return this.listAsArray(this.sessions).find((s) => s.status === "active");
  }

  activeGroupOf(studentId: string): Group | undefined {
    const student = this.students.get(studentId);
    if (!student?.groupId) return undefined;
    const group = this.groups.get(student.groupId);
    return group?.status === "active" ? group : undefined;
  }

  projectForGroup(groupId: string): Project | undefined {
    return this.listAsArray(this.projects).find((p) => p.groupId === groupId);
  }

  advisorLoad(advisorId: string): number {
    let load = 0;
    for (const g of this.groups.values()) if (g.advisorId === advisorId && g.status === "active") load += 1;
    return load;
  }
}

export const mockStore = new MockStore();

/** Simulated network latency so loading/saving states are visible. */
export function mockLatency(ms = 280): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
