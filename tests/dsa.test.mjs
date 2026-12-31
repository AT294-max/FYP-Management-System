import test from "node:test";
import assert from "node:assert/strict";

import { LinkedQueue } from "../src/lib/linked-queue.ts";
import { MinHeap, orderByDateAsc } from "../src/lib/priority-queue.ts";
import { PrefixTrie } from "../src/lib/prefix-trie.ts";
import { binarySearchByKey, lowerBoundByKey } from "../src/lib/binary-search.ts";
import { MilestoneAvlIndex, milestoneKey } from "../src/lib/milestone-avl-index.ts";
import { UndoStack } from "../src/lib/undo-stack.ts";
import { formatEntityType, formatFormationMethod, formatRole, formatStatusLabel } from "../src/lib/workflow-labels.ts";

// Each scenario is deliberately repeated so ordering and boundary regressions
// are exercised across many different input shapes, not just one fixture.
const ROUNDS = 60;

test("LinkedQueue preserves FIFO behavior and empty-state invariants", () => {
  for (let round = 0; round < ROUNDS; round += 1) {
    const queue = new LinkedQueue();
    assert.equal(queue.isEmpty, true);
    assert.equal(queue.size, 0);
    assert.equal(queue.peek(), undefined);
    assert.equal(queue.dequeue(), undefined);

    const count = (round % 9) + 1;
    for (let index = 0; index < count; index += 1) queue.enqueue(index);
    assert.equal(queue.size, count);
    assert.equal(queue.isEmpty, false);
    assert.equal(queue.peek(), 0);

    for (let index = 0; index < count; index += 1) {
      assert.equal(queue.dequeue(), index);
      assert.equal(queue.size, count - index - 1);
    }
    assert.equal(queue.dequeue(), undefined);
    assert.equal(queue.isEmpty, true);

    queue.enqueue("after-empty");
    assert.equal(queue.dequeue(), "after-empty");
    assert.equal(queue.isEmpty, true);
  }
});

test("UndoStack enforces capacity, LIFO order, and clear", () => {
  for (const capacity of [0, -1, 1.5, Number.NaN]) {
    assert.throws(() => new UndoStack(capacity));
  }

  for (let round = 0; round < ROUNDS; round += 1) {
    const capacity = (round % 5) + 1;
    const stack = new UndoStack(capacity);
    assert.equal(stack.canUndo, false);
    assert.equal(stack.pop(), undefined);
    for (let index = 0; index < capacity + 4; index += 1) stack.push(index);
    assert.equal(stack.size, capacity);
    assert.equal(stack.canUndo, true);
    for (let index = 0; index < capacity; index += 1) {
      assert.equal(stack.pop(), capacity + 3 - index);
    }
    assert.equal(stack.pop(), undefined);
    stack.push("discarded");
    stack.clear();
    assert.equal(stack.size, 0);
    assert.equal(stack.canUndo, false);
  }
});

test("MinHeap orders duplicate priorities and drains safely", () => {
  for (let round = 0; round < ROUNDS; round += 1) {
    const values = Array.from({ length: (round % 15) + 1 }, (_, index) => ({
      id: index,
      priority: (index * 7 + round) % 4,
    }));
    const heap = new MinHeap((item) => item.priority, values);
    assert.equal(heap.size, values.length);
    const drained = heap.drain();
    assert.equal(drained.length, values.length);
    for (let index = 1; index < drained.length; index += 1) {
      assert.ok(drained[index - 1].priority <= drained[index].priority);
    }
    assert.equal(heap.size, 0);
    assert.equal(heap.peek(), undefined);
    assert.equal(heap.pop(), undefined);

    const pushHeap = new MinHeap((item) => item);
    const pushed = Array.from({ length: 12 }, (_, index) => (index * 5 + round) % 11);
    for (const value of pushed) pushHeap.push(value);
    assert.equal(pushHeap.peek(), Math.min(...pushed));
    assert.deepEqual(pushHeap.drain(), [...pushed].sort((a, b) => a - b));
  }

  const withUndefined = new MinHeap((item) => item ?? -1, [undefined, 2, 1]);
  assert.deepEqual(withUndefined.drain(), [undefined, 1, 2]);

  for (let round = 0; round < ROUNDS; round += 1) {
    const items = Array.from({ length: 5 }, (_, index) => ({
      date: `2026-01-${String((index * 3 + round) % 28 + 1).padStart(2, "0")}`,
      index,
    }));
    const ordered = orderByDateAsc(items, (item) => item.date);
    assert.equal(ordered.length, items.length);
    for (let index = 1; index < ordered.length; index += 1) {
      assert.ok(ordered[index - 1].date <= ordered[index].date);
    }
    const withInvalidDate = orderByDateAsc([{ date: "not-a-date" }, { date: "2026-01-01" }], (item) => item.date);
    assert.deepEqual(withInvalidDate.map((item) => item.date), ["2026-01-01", "not-a-date"]);
  }
});

test("PrefixTrie normalizes keys and honors prefix limits", () => {
  for (let round = 0; round < ROUNDS; round += 1) {
    const trie = new PrefixTrie();
    assert.deepEqual(trie.searchPrefix(""), []);
    assert.deepEqual(trie.searchPrefix("missing"), []);
    for (let index = 0; index < 8; index += 1) {
      trie.insert(`  Student-${round}-${index}  `, `${round}:${index}`);
    }
    const matches = trie.searchPrefix(` student-${round}- `, 3);
    assert.equal(matches.length, 3);
    assert.ok(matches.every((value) => value.startsWith(`${round}:`)));
    assert.deepEqual(trie.searchPrefix(`student-${round}-`, 0), []);
    assert.equal(trie.searchPrefix(`STUDENT-${round}-0`, 20).length, 1);
  }
});

test("binary search helpers handle case, whitespace, duplicates, and bounds", () => {
  for (let round = 0; round < ROUNDS; round += 1) {
    const rows = Array.from({ length: 12 }, (_, index) => ({
      key: `key-${String(index).padStart(2, "0")}`,
      value: index,
    }));
    const keyOf = (row) => row.key;
    for (let index = 0; index < rows.length; index += 1) {
      const target = `  ${rows[index].key.toUpperCase()}  `;
      assert.equal(binarySearchByKey(rows, target, keyOf)?.value, index);
      assert.equal(lowerBoundByKey(rows, target, keyOf), index);
    }
    assert.equal(binarySearchByKey(rows, "key-99", keyOf), undefined);
    assert.equal(lowerBoundByKey(rows, "key-99", keyOf), rows.length);
    assert.equal(lowerBoundByKey(rows, "key-00", keyOf), 0);

    const duplicates = [rows[2], rows[2], rows[3]];
    assert.equal(lowerBoundByKey(duplicates, "key-02", keyOf), 0);
    assert.equal(binarySearchByKey(duplicates, "key-02", keyOf).value, 2);
  }
});

test("MilestoneAvlIndex maintains balanced size and inclusive ranges", () => {
  for (let round = 0; round < ROUNDS; round += 1) {
    const keys = Array.from({ length: 40 }, (_, index) => `key-${String(index).padStart(2, "0")}`);
    const input = round % 2 === 0 ? keys : [...keys].reverse();
    const index = new MilestoneAvlIndex(input.map((key) => ({ key, value: key })), (item) => item.key);
    assert.equal(index.size, keys.length);
    assert.deepEqual(index.range("key-05", "key-09").map((item) => item.key), keys.slice(5, 10));
    assert.deepEqual(index.range("key-00", "key-00").map((item) => item.key), ["key-00"]);
    assert.deepEqual(index.range("key-39", "key-39").map((item) => item.key), ["key-39"]);
    assert.deepEqual(index.range("key-40", "key-50"), []);
  }

  assert.equal(milestoneKey("2026-01-01", "abc"), "2026-01-01|abc");
});

test("MilestoneAvlIndex replaces duplicate keys without increasing size", () => {
  for (let round = 0; round < ROUNDS; round += 1) {
    const index = new MilestoneAvlIndex([
      { key: "a", value: "old" },
      { key: "b", value: "keep" },
      { key: "a", value: `new-${round}` },
    ], (item) => item.key);
    assert.equal(index.size, 2);
    assert.deepEqual(index.range().map((item) => item.value), [`new-${round}`, "keep"]);
  }
});

test("workflow labels normalize stored identifiers without changing unknown values", () => {
  assert.equal(formatFormationMethod("AdminCreated"), "Administrator-created");
  assert.equal(formatFormationMethod(" student_proposal "), "Student proposal");
  assert.equal(formatFormationMethod("   "), "Not specified");
  assert.equal(formatEntityType("FypGroup"), "Group");
  assert.equal(formatEntityType("DeadlineChangeRequest"), "Deadline request");
  assert.equal(formatEntityType("CustomEntity"), "Custom Entity");
  assert.equal(formatRole(" admin "), "Administrator");
  assert.equal(formatRole("coordinator"), "coordinator");
  assert.equal(formatStatusLabel("RevisionRequested"), "Revision requested");
  assert.equal(formatStatusLabel("revision_requested"), "Revision requested");
  assert.equal(formatStatusLabel("Pending Review"), "Awaiting review");
  assert.equal(formatStatusLabel("in progress"), "In progress");
  assert.equal(formatStatusLabel(" Needs-Review "), " Needs-Review ");
});
