/**
 * Binary min-heap priority queue — DSA lab demonstration.
 *
 * Used to order official deadlines and milestones by urgency (earliest due
 * date first). The equivalent C# implementation for the ASP.NET Core backend
 * is documented in docs/DSA_IMPLEMENTATION.md (§ priority queues).
 *
 * Complexity:
 *   push      O(log n)
 *   pop/peek  O(log n) / O(1)
 *   build     O(n) heapify
 */
export class MinHeap<T> {
  private items: T[] = [];
  private readonly priority: (item: T) => number;

  constructor(priority: (item: T) => number, seed: T[] = []) {
    this.priority = priority;
    if (seed.length) {
      this.items = [...seed];
      // Bottom-up heapify — O(n)
      for (let i = Math.floor(this.items.length / 2) - 1; i >= 0; i--) this.siftDown(i);
    }
  }

  get size(): number {
    return this.items.length;
  }

  peek(): T | undefined {
    return this.items[0];
  }

  push(item: T): void {
    this.items.push(item);
    this.siftUp(this.items.length - 1);
  }

  pop(): T | undefined {
    if (this.items.length === 0) return undefined;
    const top = this.items[0];
    const last = this.items.pop()!;
    if (this.items.length > 0) {
      this.items[0] = last;
      this.siftDown(0);
    }
    return top;
  }

  /** Drain the heap into a fully priority-ordered array. O(n log n). */
  drain(): T[] {
    const out: T[] = [];
    while (this.items.length > 0) out.push(this.pop() as T);
    return out;
  }

  private siftUp(index: number): void {
    let i = index;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this.priority(this.items[i]) < this.priority(this.items[parent])) {
        [this.items[i], this.items[parent]] = [this.items[parent], this.items[i]];
        i = parent;
      } else break;
    }
  }

  private siftDown(index: number): void {
    let i = index;
    const n = this.items.length;
    for (;;) {
      const left = i * 2 + 1;
      const right = left + 1;
      let smallest = i;
      if (left < n && this.priority(this.items[left]) < this.priority(this.items[smallest])) smallest = left;
      if (right < n && this.priority(this.items[right]) < this.priority(this.items[smallest])) smallest = right;
      if (smallest === i) break;
      [this.items[i], this.items[smallest]] = [this.items[smallest], this.items[i]];
      i = smallest;
    }
  }
}

/** Convenience: order items by an ISO date ascending (earliest first). */
export function orderByDateAsc<T>(items: T[], dateOf: (item: T) => string): T[] {
  const heap = new MinHeap<T>((item) => {
    const timestamp = new Date(dateOf(item)).getTime();
    // Invalid dates sort after valid dates instead of destabilizing comparisons.
    return Number.isNaN(timestamp) ? Number.POSITIVE_INFINITY : timestamp;
  }, items);
  return heap.drain();
}
