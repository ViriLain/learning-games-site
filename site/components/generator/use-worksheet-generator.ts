"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import type { Result } from "../../lib/puzzles/result";

/**
 * The generator never produced a result: the Worker failed to load, timed out,
 * or died. That is a different thing from `failed`, which means the generator
 * ran and reported that it could not build this puzzle.
 */
export interface GeneratorUnavailable {
  readonly message: string;
}

export type WorksheetGeneratorState<Settings, Output, Failure> =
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
      readonly output: Output;
    }
  | {
      readonly status: "failed";
      readonly settings: Settings;
      readonly error: Failure;
    }
  | {
      readonly status: "unavailable";
      readonly settings: Settings;
      readonly error: GeneratorUnavailable;
    };

interface UseWorksheetGeneratorOptions<Settings, Output, Failure> {
  readonly generate: (
    settings: Settings,
  ) =>
    | Result<Output, Failure>
    | Promise<Result<Output, Failure>>;
}

export function useWorksheetGenerator<Settings, Output, Failure>({
  generate,
}: UseWorksheetGeneratorOptions<Settings, Output, Failure>) {
  const [state, setState] = useState<
    WorksheetGeneratorState<Settings, Output, Failure>
  >({ status: "configuring", settings: null });

  // `generate` is read at invocation time. Depending on its identity would let
  // an unmemoized callback cancel and restart an in-flight generation on every
  // render. Declared before the generation effect so it syncs first.
  const generateRef = useRef(generate);
  useEffect(() => {
    generateRef.current = generate;
  });

  useEffect(() => {
    if (state.status !== "generating") {
      return;
    }

    let cancelled = false;
    const settings = state.settings;
    const task = globalThis.setTimeout(() => {
      void Promise.resolve()
        .then(() => generateRef.current(settings))
        .then((result) => {
          if (cancelled) {
            return;
          }

          setState(
            result.ok
              ? {
                  status: "ready",
                  settings,
                  output: result.value,
                }
              : {
                  status: "failed",
                  settings,
                  error: result.error,
                },
          );
        })
        .catch((error: unknown) => {
          if (cancelled) {
            return;
          }

          // Surfacing this in the screen's own status card keeps the form and
          // its settings on screen; rethrowing would unwind to the route error
          // boundary and replace the whole page.
          setState({
            status: "unavailable",
            settings,
            error: { message: describeUnavailable(error) },
          });
        });
    }, 0);

    return () => {
      cancelled = true;
      globalThis.clearTimeout(task);
    };
  }, [state]);

  const start = useCallback((settings: Settings) => {
    setState({ status: "generating", settings });
  }, []);

  const retry = useCallback(() => {
    setState((current) =>
      current.status === "failed" || current.status === "unavailable"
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

  return { state, start, retry, reset } as const;
}

function describeUnavailable(error: unknown): string {
  return error instanceof Error && error.message !== ""
    ? error.message
    : "The puzzle generator stopped responding.";
}
