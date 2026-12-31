"use client";

import { useEffect, useState, type DependencyList } from "react";

interface RequestState {
  dependencies: DependencyList | null;
  loading: boolean;
  error: string | null;
}

function sameDependencies(left: DependencyList, right: DependencyList): boolean {
  return left.length === right.length && left.every((value, index) => Object.is(value, right[index]));
}

function errorMessage(reason: unknown): string {
  return reason instanceof Error ? reason.message : "The request could not be completed.";
}

/**
 * Runs a request when its dependencies change and exposes keyed loading/error state.
 *
 * The loader receives an activity check so late responses cannot update a page after
 * its dependencies change or the component unmounts. Data setters should be called
 * from the loader's asynchronous callbacks, guarded by that check.
 */
export function useRemoteRequest(
  loader: (isActive: () => boolean) => Promise<unknown>,
  dependencies: DependencyList,
): { loading: boolean; error: string | null } {
  const [state, setState] = useState<RequestState>({
    dependencies: null,
    loading: true,
    error: null,
  });

  const current = state.dependencies && sameDependencies(state.dependencies, dependencies)
    ? state
    : { dependencies: null, loading: true, error: null };

  useEffect(() => {
    let active = true;
    const requestDependencies = [...dependencies];

    const run = async () => {
      try {
        await loader(() => active);
        if (active) {
          setState({ dependencies: requestDependencies, loading: false, error: null });
        }
      } catch (reason) {
        if (active) {
          setState({ dependencies: requestDependencies, loading: false, error: errorMessage(reason) });
        }
      }
    };

    void run();
    return () => {
      active = false;
    };
    // The caller explicitly supplies the request's reactive dependencies.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, dependencies);

  return { loading: current.loading, error: current.error };
}
