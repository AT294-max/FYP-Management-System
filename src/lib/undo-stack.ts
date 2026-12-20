export class UndoStack<T> {
  private readonly items: T[] = [];

  constructor(private readonly capacity = 50) {
    if (!Number.isInteger(capacity) || capacity < 1) {
      throw new Error("Undo stack capacity must be a positive integer.");
    }
  }

  get size(): number {
    return this.items.length;
  }

  get canUndo(): boolean {
    return this.items.length > 0;
  }

  push(snapshot: T): void {
    this.items.push(snapshot);
    if (this.items.length > this.capacity) this.items.shift();
  }

  pop(): T | undefined {
    return this.items.pop();
  }

  clear(): void {
    this.items.length = 0;
  }
}
