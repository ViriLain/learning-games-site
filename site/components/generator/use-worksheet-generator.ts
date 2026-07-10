"use client";

import { useCallback, useEffect, useState } from "react";

import type { Result } from "../../lib/puzzles/result";

export type WorksheetGeneratorState<Settings, Worksheet, Failure> =
  | {
      readonly status: "configuring";
      readonly settings: Settings | null;
    }
  | {
      readonly status: "generating";
      readonly settings: Settings;
    }
  | {
      readonly status: "ready";
      readonly settings: Settings;
      readonly worksheets: readonly Worksheet[];
    }
  | {
      readonly status: "failed";
      readonly settings: Settings;
      readonly error: Failure;
    };

interface UseWorksheetGeneratorOptions<Settings, Worksheet, Failure> {
  readonly generate: (
    settings: Settings,
  ) =>
    | Result<readonly Worksheet[], Failure>
    | Promise<Result<readonly Worksheet[], Failure>>;
}

export function useWorksheetGenerator<Settings, Worksheet, Failure>({
  generate,
}: UseWorksheetGeneratorOptions<Settings, Worksheet, Failure>) {
  const [state, setState] = useState<
    WorksheetGeneratorState<Settings, Worksheet, Failure>
  >({ status: "configuring", settings: null });
  const [unexpectedFailure, setUnexpectedFailure] = useState<{
    readonly value: unknown;
  } | null>(null);

  useEffect(() => {
    if (state.status !== "generating") {
      return;
    }

    let cancelled = false;
    const settings = state.settings;
    const task = globalThis.setTimeout(() => {
      void Promise.resolve()
        .then(() => generate(settings))
        .then((result) => {
          if (cancelled) {
            return;
          }

          setState(
            result.ok
              ? {
                  status: "ready",
                  settings,
                  worksheets: result.value,
                }
              : {
                  status: "failed",
                  settings,
                  error: result.error,
                },
          );
        })
        .catch((error: unknown) => {
          if (!cancelled) {
            setUnexpectedFailure({ value: error });
          }
        });
    }, 0);

    return () => {
      cancelled = true;
      globalThis.clearTimeout(task);
    };
  }, [generate, state]);

  const start = useCallback((settings: Settings) => {
    setState({ status: "generating", settings });
  }, []);

  const retry = useCallback(() => {
    setState((current) =>
      current.status === "failed"
        ? { status: "generating", settings: current.settings }
        : current,
    );
  }, []);

  const reset = useCallback(() => {
    setState((current) => ({
      status: "configuring",
      settings: current.settings,
    }));
  }, []);

  if (unexpectedFailure !== null) {
    throw unexpectedFailure.value;
  }

  return { state, start, retry, reset } as const;
}
