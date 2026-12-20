interface AvlNode<T> {
  key: string;
  value: T;
  height: number;
  left: AvlNode<T> | null;
  right: AvlNode<T> | null;
}

function height<T>(node: AvlNode<T> | null): number {
  return node?.height ?? 0;
}

function updateHeight<T>(node: AvlNode<T>): void {
  node.height = 1 + Math.max(height(node.left), height(node.right));
}

function rotateRight<T>(root: AvlNode<T>): AvlNode<T> {
  const pivot = root.left!;
  root.left = pivot.right;
  pivot.right = root;
  updateHeight(root);
  updateHeight(pivot);
  return pivot;
}

function rotateLeft<T>(root: AvlNode<T>): AvlNode<T> {
  const pivot = root.right!;
  root.right = pivot.left;
  pivot.left = root;
  updateHeight(root);
  updateHeight(pivot);
  return pivot;
}

export class MilestoneAvlIndex<T> {
  private root: AvlNode<T> | null = null;

  constructor(items: readonly T[], keyOf: (item: T) => string) {
    for (const item of items) this.root = this.insertNode(this.root, keyOf(item), item);
  }

  get size(): number {
    return this.countNodes(this.root);
  }

  range(fromInclusive = "", toInclusive = "\uffff"): T[] {
    const result: T[] = [];
    this.collectRange(this.root, fromInclusive, toInclusive, result);
    return result;
  }

  private insertNode(node: AvlNode<T> | null, key: string, value: T): AvlNode<T> {
    if (!node) return { key, value, height: 1, left: null, right: null };
    if (key === node.key) {
      node.value = value;
      return node;
    }
    if (key < node.key) node.left = this.insertNode(node.left, key, value);
    else node.right = this.insertNode(node.right, key, value);

    updateHeight(node);
    const balance = height(node.left) - height(node.right);
    if (balance > 1 && key < node.left!.key) return rotateRight(node);
    if (balance < -1 && key > node.right!.key) return rotateLeft(node);
    if (balance > 1 && key > node.left!.key) {
      node.left = rotateLeft(node.left!);
      return rotateRight(node);
    }
    if (balance < -1 && key < node.right!.key) {
      node.right = rotateRight(node.right!);
      return rotateLeft(node);
    }
    return node;
  }

  private collectRange(node: AvlNode<T> | null, from: string, to: string, result: T[]): void {
    if (!node) return;
    if (node.key > from) this.collectRange(node.left, from, to, result);
    if (node.key >= from && node.key <= to) result.push(node.value);
    if (node.key < to) this.collectRange(node.right, from, to, result);
  }

  private countNodes(node: AvlNode<T> | null): number {
    return node ? 1 + this.countNodes(node.left) + this.countNodes(node.right) : 0;
  }
}

export function milestoneKey(dueDate: string, id: string): string {
  return `${dueDate}|${id}`;
}
