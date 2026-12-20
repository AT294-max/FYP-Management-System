# Data Structures & Algorithms (DSA) Implementation

Every DSA component is integrated into real application workflows and documented with time/space complexity.

## Backend C# Services (`Services/Dsa/FypDsaServices.cs` & `Services/NotificationService.cs`)

| Component | Data Structure / Algorithm | Complexity | Production Use Case |
| :--- | :--- | :--- | :--- |
| `StatusTransitionValidator` | `Dictionary<string, HashSet<string>>` state machine | O(1) lookup | Validates Group, Submission, Evaluation, Invitation, and Deadline/Correction request transitions |
| `StudentLookupIndex` | `Dictionary<string, StudentSummary>` (case-insensitive) | Build O(n), Lookup O(1) avg | Fast lookup of students by normalized registration number during group formation and invitations |
| `DeadlinePriorityService` | `PriorityQueue<DeadlineWorkItem, (DateOnly, Guid)>` min-heap | Enqueue/Dequeue O(log n), Drain O(n log n) | Ranks incomplete overdue milestones for Admin (`/api/admin/overdue`) and Advisor (`/api/advisor/overdue`) monitoring |
| `ProjectSortService` | `List<T>.Sort` comparator | O(n log n) time | Sorts authorized project summaries by `title`, `status`, or `createdAt` |
| `NotificationService` | `Queue<Notification>` (FIFO) + `HashSet<Guid>` dedup | O(u) where u = recipients | Stages and persists unique unread notifications within a 5-minute deduplication window |

## Frontend TypeScript DSA (`src/lib/*`)

- **`src/lib/trie.ts`:** Prefix Trie for instant client-side autocomplete/filtering.
- **`src/lib/milestone-avl-index.ts`:** Self-balancing AVL tree for O(log n + k) due-date range queries on Advisor Milestones (`/advisor/milestones`).
- **`src/lib/priority-queue.ts`:** Binary Min-Heap (`orderByDateAsc`) for ordering earliest upcoming deadlines on Admin and Advisor dashboards.
- **`src/lib/submission-dag.ts`:** Directed Acyclic Graph for deliverable dependency validation.
- **`src/lib/mergesort.ts`, `quickselect.ts`, `bloom-filter.ts`, `consistent-hash.ts`:** Supporting sorting, selection, and membership utilities.
