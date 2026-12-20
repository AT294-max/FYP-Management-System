"use client";

import { useSyncExternalStore } from "react";
import { mockStore } from "@/services/store";

/**
 * Subscribes a component to the mock store. Any committed mutation bumps the
 * store version and re-renders subscribers, so screens stay in sync after
 * service calls — the prototype stand-in for refetching API data.
 */
export function useStoreVersion(): number {
  return useSyncExternalStore(mockStore.subscribe, mockStore.getVersion, () => 0);
}
