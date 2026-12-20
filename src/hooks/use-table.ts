"use client";

import { useMemo, useState } from "react";

/**
 * Shared search + sort state for data tables.
 *
 * DSA notes: filtering is a linear scan O(n); sorting uses comparator-based
 * ordering O(n log n) via the built-in TimSort-equivalent. The C# port of
 * these list behaviours is documented in docs/DSA_IMPLEMENTATION.md.
 */

export type SortDirection = "asc" | "desc";

export interface TableState<TSortKey extends string> {
  query: string;
  setQuery: (q: string) => void;
  sortKey: TSortKey;
  direction: SortDirection;
  toggleSort: (key: TSortKey) => void;
}

export function useTable<TSortKey extends string>(initialSortKey: TSortKey, initialDirection: SortDirection = "asc"): TableState<TSortKey> {
  const [query, setQuery] = useState("");
  const [sortKey, setSortKey] = useState<TSortKey>(initialSortKey);
  const [direction, setDirection] = useState<SortDirection>(initialDirection);

  const toggleSort = (key: TSortKey) => {
    if (key === sortKey) {
      setDirection((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setDirection("asc");
    }
  };

  return { query, setQuery, sortKey, direction, toggleSort };
}

/** Case-insensitive substring match across chosen fields. O(n · f). */
export function filterRows<T>(rows: T[], query: string, fields: (row: T) => string[]): T[] {
  const q = query.trim().toLowerCase();
  if (!q) return rows;
  return rows.filter((row) => fields(row).some((value) => value.toLowerCase().includes(q)));
}

export type Comparator<T> = (a: T, b: T) => number;

/** Applies the active key/direction without mutating the source array. */
export function sortRows<T>(rows: T[], comparator: Comparator<T>, direction: SortDirection): T[] {
  const sorted = [...rows].sort(comparator);
  return direction === "desc" ? sorted.reverse() : sorted;
}

export function useFilteredSorted<T>(rows: T[], query: string, fields: (row: T) => string[], comparator: Comparator<T>, direction: SortDirection): T[] {
  return useMemo(() => sortRows(filterRows(rows, query, fields), comparator, direction), [rows, query, fields, comparator, direction]);
}
