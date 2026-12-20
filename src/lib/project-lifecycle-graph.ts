import type { EvaluationRecord, MilestoneRecord, ProjectRecord, SubmissionRecord } from "@/services/lifecycle-api";
import { LinkedQueue } from "@/lib/linked-queue";

export type LifecycleNodeKind = "group" | "project" | "milestone" | "submission" | "review" | "evaluation" | "score";

export interface LifecycleNode {
  id: string;
  kind: LifecycleNodeKind;
  label: string;
}

export class LifecycleGraph {
  private readonly nodes = new Map<string, LifecycleNode>();
  private readonly edges = new Map<string, Set<string>>();

  addNode(node: LifecycleNode): void {
    this.nodes.set(node.id, node);
    if (!this.edges.has(node.id)) this.edges.set(node.id, new Set());
  }

  addEdge(fromId: string, toId: string): void {
    if (!this.nodes.has(fromId) || !this.nodes.has(toId)) return;
    this.edges.get(fromId)!.add(toId);
  }

  get nodeCount(): number {
    return this.nodes.size;
  }

  depthFirst(startId: string, maximumDepth = 64): LifecycleNode[] {
    const visited = new Set<string>();
    const ordered: LifecycleNode[] = [];

    const visit = (nodeId: string, depth: number): void => {
      if (depth > maximumDepth || visited.has(nodeId)) return;
      visited.add(nodeId);
      const node = this.nodes.get(nodeId);
      if (!node) return;
      ordered.push(node);
      for (const neighborId of this.edges.get(nodeId) ?? []) visit(neighborId, depth + 1);
    };

    visit(startId, 0);
    return ordered;
  }

  breadthFirst(startId: string): LifecycleNode[] {
    if (!this.nodes.has(startId)) return [];
    const visited = new Set<string>([startId]);
    const queue = new LinkedQueue<string>();
    queue.enqueue(startId);
    const ordered: LifecycleNode[] = [];

    while (!queue.isEmpty) {
      const nodeId = queue.dequeue()!;
      const node = this.nodes.get(nodeId);
      if (node) ordered.push(node);
      for (const neighborId of this.edges.get(nodeId) ?? []) {
        if (!visited.has(neighborId)) {
          visited.add(neighborId);
          queue.enqueue(neighborId);
        }
      }
    }

    return ordered;
  }
}

export function buildProjectLifecycleGraph(
  project: ProjectRecord,
  milestones: MilestoneRecord[],
  submissions: SubmissionRecord[],
  evaluations: EvaluationRecord[],
): LifecycleGraph {
  const graph = new LifecycleGraph();
  const groupNodeId = `group:${project.groupId}`;
  const projectNodeId = `project:${project.id}`;
  graph.addNode({ id: groupNodeId, kind: "group", label: `Group ${project.groupId.slice(0, 8)}` });
  graph.addNode({ id: projectNodeId, kind: "project", label: project.title });
  graph.addEdge(groupNodeId, projectNodeId);

  for (const milestone of milestones) {
    const id = `milestone:${milestone.id}`;
    graph.addNode({ id, kind: "milestone", label: `${milestone.title} (${milestone.status})` });
    graph.addEdge(projectNodeId, id);
  }

  for (const submission of submissions) {
    const id = `submission:${submission.id}`;
    graph.addNode({ id, kind: "submission", label: `${submission.type} v${submission.version} (${submission.status})` });
    const milestoneNodeId = submission.milestoneId ? `milestone:${submission.milestoneId}` : null;
    graph.addEdge(milestoneNodeId && milestones.some(milestone => milestone.id === submission.milestoneId) ? milestoneNodeId : projectNodeId, id);

    for (const review of submission.reviews) {
      const reviewNodeId = `review:${review.id}`;
      graph.addNode({ id: reviewNodeId, kind: "review", label: `Review: ${review.decision}` });
      graph.addEdge(id, reviewNodeId);
    }
  }

  for (const evaluation of evaluations) {
    const evaluationNodeId = `evaluation:${evaluation.id}`;
    graph.addNode({ id: evaluationNodeId, kind: "evaluation", label: `Evaluation (${evaluation.status})` });
    graph.addEdge(`submission:${evaluation.submissionId}`, evaluationNodeId);
    for (const score of evaluation.scores) {
      const scoreNodeId = `score:${score.id}`;
      graph.addNode({ id: scoreNodeId, kind: "score", label: `${score.criterionName}: ${score.awardedMarks}/${score.maximumMarks}` });
      graph.addEdge(evaluationNodeId, scoreNodeId);
    }
  }

  return graph;
}
