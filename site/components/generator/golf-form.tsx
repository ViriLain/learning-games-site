"use client";

import { useEffect, useRef, useState } from "react";

import { createGeneratedGolfSeed } from "../../lib/puzzles/golf/seed";
import type { GolfCourseIdentity } from "../../lib/puzzles/golf/types";
import {
  validateGolfSelection,
  type ValidationError,
} from "../../lib/puzzles/validation";

export interface GolfWorksheetRequest {
  readonly identity: GolfCourseIdentity;
  readonly includeAnswerKey: boolean;
}

export interface GolfFormProps {
  readonly disabled?: boolean;
  readonly onGenerate: (request: GolfWorksheetRequest) => void;
  readonly createSeed?: () => string;
}

type GolfFormField = "par" | "holeCount" | "seed";

const VALIDATION_TARGET_IDS = {
  par: "golf-par-group",
  holeCount: "golf-hole-count-group",
  seed: "golf-seed-input",
} as const satisfies Record<GolfFormField, string>;

const PAR_OPTIONS = [
  { value: "3", description: "Short course with a compact grid." },
  { value: "4", description: "Balanced course and grid layout." },
  { value: "5", description: "Longer course with a larger grid." },
] as const;

function findError(
  errors: readonly ValidationError<GolfFormField>[],
  field: GolfFormField,
) {
  return errors.find((error) => error.field === field);
}

export function GolfForm({
  disabled = false,
  onGenerate,
  createSeed = createGeneratedGolfSeed,
}: GolfFormProps) {
  const [par, setPar] = useState("4");
  const [holeCount, setHoleCount] = useState("1");
  const [seed, setSeed] = useState("");
  const [includeAnswerKey, setIncludeAnswerKey] = useState(true);
  const [errors, setErrors] = useState<readonly ValidationError<GolfFormField>[]>(
    [],
  );
  const validationSummaryRef = useRef<HTMLElement>(null);
  const shouldFocusValidationSummaryRef = useRef(false);
  const parError = findError(errors, "par");
  const holeCountError = findError(errors, "holeCount");
  const seedError = findError(errors, "seed");

  useEffect(() => {
    if (errors.length > 0 && shouldFocusValidationSummaryRef.current) {
      shouldFocusValidationSummaryRef.current = false;
      validationSummaryRef.current?.focus();
    }
  }, [errors]);

  const clearError = (field: GolfFormField) => {
    setErrors((current) => current.filter((error) => error.field !== field));
  };

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (disabled) {
      return;
    }

    const seedForValidation = seed.trim() === "" ? createSeed() : seed;
    const result = validateGolfSelection({ par, holeCount, seed: seedForValidation });
    if (!result.ok) {
      shouldFocusValidationSummaryRef.current = true;
      setErrors(result.error);
      return;
    }

    setErrors([]);
    setPar(String(result.value.par));
    setHoleCount(String(result.value.holeCount));
    onGenerate({ identity: result.value, includeAnswerKey });
  };

  return (
    <form className="generator-form" noValidate onSubmit={submit}>
      {errors.length > 0 ? (
        <section
          aria-live="assertive"
          className="validation-summary"
          ref={validationSummaryRef}
          role="alert"
          tabIndex={-1}
        >
          <h2>Fix these settings</h2>
          <ul>
            {errors.map((error, index) => (
              <li key={`${error.field}-${index}`}>
                <a href={`#${VALIDATION_TARGET_IDS[error.field]}`}>
                  {error.message}
                </a>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <fieldset
        aria-describedby={parError ? "golf-par-error" : undefined}
        aria-invalid={parError ? true : undefined}
        className="choice-fieldset"
        disabled={disabled}
        id={VALIDATION_TARGET_IDS.par}
        tabIndex={-1}
      >
        <legend>Course par</legend>
        <div className="preset-grid">
          {PAR_OPTIONS.map(({ value, description }) => (
            <label className="choice-card" key={value}>
              <input
                aria-describedby={`golf-par-${value}-description`}
                aria-label={`Par ${value}`}
                checked={par === value}
                name="par"
                onChange={() => {
                  setPar(value);
                  clearError("par");
                }}
                type="radio"
                value={value}
              />
              <span>
                <strong>Par {value}</strong>
                <small id={`golf-par-${value}-description`}>{description}</small>
              </span>
            </label>
          ))}
        </div>
        {parError ? <small className="field-error" id="golf-par-error">{parError.message}</small> : null}
      </fieldset>

      <div className="worksheet-options">
        <fieldset
          aria-describedby={holeCountError ? "golf-hole-count-error" : undefined}
          aria-invalid={holeCountError ? true : undefined}
          className="choice-fieldset"
          disabled={disabled}
          id={VALIDATION_TARGET_IDS.holeCount}
          tabIndex={-1}
        >
          <legend>Holes per course</legend>
          <div className="segmented-options">
            {["1", "3", "6", "9"].map((count) => (
              <label key={count}>
                <input
                  checked={holeCount === count}
                  name="holeCount"
                  onChange={() => {
                    setHoleCount(count);
                    clearError("holeCount");
                  }}
                  type="radio"
                  value={count}
                />
                <span>{count}</span>
              </label>
            ))}
          </div>
          {holeCountError ? <small className="field-error" id="golf-hole-count-error">{holeCountError.message}</small> : null}
        </fieldset>

        <label className="check-field">
          <span>
            <strong>Optional seed/course code</strong>
            <small>
              Use a seed for a new g2 course, or paste a complete course code.
              Old g1 course codes still reproduce exactly.
            </small>
          </span>
          <input
            aria-describedby={seedError ? "golf-seed-error" : undefined}
            aria-invalid={seedError ? true : undefined}
            autoComplete="off"
            disabled={disabled}
            id={VALIDATION_TARGET_IDS.seed}
            // maxLength counts UTF-16 units, but the seed limit is 64 code
            // points, so a supplementary-plane seed needs 128 units plus room
            // for the course-code prefix. Sized so the app can always paste
            // back a code it generated, while still bounding pasted input.
            maxLength={176}
            name="seed"
            onChange={(event) => {
              setSeed(event.target.value);
              clearError("seed");
            }}
            spellCheck={false}
            type="text"
            value={seed}
          />
          {seedError ? <small className="field-error" id="golf-seed-error">{seedError.message}</small> : null}
        </label>

        <label className="check-field check-field--answer">
          <input
            aria-describedby="golf-answer-key-description"
            aria-label="Include answer key"
            checked={includeAnswerKey}
            disabled={disabled}
            onChange={(event) => setIncludeAnswerKey(event.target.checked)}
            type="checkbox"
          />
          <span>
            <strong>Include answer key</strong>
            <small id="golf-answer-key-description">Add solutions after the puzzles.</small>
          </span>
        </label>
      </div>

      <button className="generator-button" disabled={disabled} type="submit">
        Generate worksheet
        <span aria-hidden="true"> →</span>
      </button>
    </form>
  );
}
