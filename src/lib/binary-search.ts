/**
 * Binary search helpers for sorted arrays — O(log n) lookup.
 */

export function binarySearchByKey<T>(
  sortedItems: readonly T[],
  targetKey: string,
  keyOf: (item: T) => string,
): T | undefined {
  const normalizedTarget = targetKey.trim().toLowerCase();
  let low = 0;
  let high = sortedItems.length - 1;

  while (low <= high) {
    const mid = (low + high) >>> 1;
    const midKey = keyOf(sortedItems[mid]).trim().toLowerCase();
    if (midKey === normalizedTarget) return sortedItems[mid];
    if (midKey < normalizedTarget) low = mid + 1;
    else high = mid - 1;
  }

  return undefined;
}

export function lowerBoundByKey<T>(
  sortedItems: readonly T[],
  targetKey: string,
  keyOf: (item: T) => string,
): number {
  const normalizedTarget = targetKey.trim().toLowerCase();
  let low = 0;
  let high = sortedItems.length;

  while (low < high) {
    const mid = (low + high) >>> 1;
    const midKey = keyOf(sortedItems[mid]).trim().toLowerCase();
    if (midKey < normalizedTarget) low = mid + 1;
    else high = mid;
  }

  return low;
}
