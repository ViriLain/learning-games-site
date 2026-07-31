"use client";

import { useEffect, useRef, useState } from "react";

import {
  KENKEN_PRESET_DESCRIPTIONS,
  KENKEN_PRESET_NAMES,
  KENKEN_PRESETS,
  type KenKenPresetName,
} from "../../lib/puzzles/kenken/config";
import type { KenKenGenerationSettings } from "../../lib/puzzles/kenken/types";
import {
  validateKenKenSelection,
  type ValidationError,
  type WorksheetCount,
} from "../../lib/puzzles/validation";

export interface KenKenWorksheetRequest {
  readonly presetName: KenKenPresetName;
  readonly generationSettings: KenKenGenerationSettings;
  readonly worksheetCount: WorksheetCount;
  readonly includeAnswerKey: boolean;
}

type KenKenFormField = "presetName" | "worksheetCount";

const VALIDATION_TARGET_IDS = {
  presetName: "kenken-preset-group",
  worksheetCount: "kenken-worksheet-count-group",
} as const satisfies Record<KenKenFormField, string>;

export interface KenKenFormProps {
  readonly disabled?: boolean;
  readonly onGenerate: (request: KenKenWorksheetRequest) => void;
}

function findError(
  errors: readonly ValidationError<KenKenFormField>[],
  field: KenKenFormField,
) {
  return errors.find((error) => error.field === field);
}

export function KenKenForm({ disabled = false, onGenerate }: KenKenFormProps) {
  const [presetName, setPresetName] = useState<KenKenPresetName>("Easy");
  const [worksheetCount, setWorksheetCount] = useState("1");
  const [includeAnswerKey, setIncludeAnswerKey] = useState(true);
  const [errors, setErrors] = useState<
    readonly ValidationError<KenKenFormField>[]
  >([]);
  const validationSummaryRef = useRef<HTMLElement>(null);
  const shouldFocusValidationSummaryRef = useRef(false);
  const presetError = findError(errors, "presetName");
  const worksheetCountError = findError(errors, "worksheetCount");

  useEffect(() => {
    if (
      errors.length > 0 &&
      shouldFocusValidationSummaryRef.current
    ) {
      shouldFocusValidationSummaryRef.current = false;
      validationSummaryRef.current?.focus();
    }
  }, [errors]);

  const clearError = (field: KenKenFormField) => {
    setErrors((current) => current.filter((error) => error.field !== field));
  };

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const result = validateKenKenSelection({ presetName, worksheetCount });
    if (!result.ok) {
      shouldFocusValidationSummaryRef.current = true;
      setErrors(result.error);
      return;
    }

    setErrors([]);
    const selectedPreset = KENKEN_PRESETS[result.value.presetName];
    onGenerate({
      presetName: result.value.presetName,
      generationSettings: {
        size: selectedPreset.size,
        maxCageSize: selectedPreset.maxCageSize,
        allowedOperations: selectedPreset.allowedOperations,
      },
      worksheetCount: result.value.worksheetCount,
      includeAnswerKey,
    });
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
        aria-describedby={presetError ? "kenken-preset-error" : undefined}
        aria-invalid={presetError ? true : undefined}
        className="choice-fieldset"
        disabled={disabled}
        id={VALIDATION_TARGET_IDS.presetName}
        tabIndex={-1}
      >
        <legend>Difficulty</legend>
        <div className="preset-grid">
          {KENKEN_PRESET_NAMES.map((name) => (
            <label className="choice-card" key={name}>
              <input
                aria-describedby={`kenken-preset-${name.toLowerCase()}-description`}
                aria-label={name}
                checked={presetName === name}
                name="presetName"
                onChange={() => {
                  setPresetName(name);
                  clearError("presetName");
                }}
                type="radio"
                value={name}
              />
              <span>
                <strong>{name}</strong>
                <small id={`kenken-preset-${name.toLowerCase()}-description`}>
                  {KENKEN_PRESET_DESCRIPTIONS[name]}
                </small>
              </span>
            </label>
          ))}
        </div>
        {presetError ? (
          <small className="field-error" id="kenken-preset-error">
            {presetError.message}
          </small>
        ) : null}
      </fieldset>

      <div className="worksheet-options">
        <fieldset
          aria-describedby={
            worksheetCountError ? "kenken-worksheet-count-error" : undefined
          }
          aria-invalid={worksheetCountError ? true : undefined}
          className="choice-fieldset"
          disabled={disabled}
          id={VALIDATION_TARGET_IDS.worksheetCount}
          tabIndex={-1}
        >
          <legend>Puzzles per worksheet</legend>
          <div className="segmented-options">
            {["1", "2", "4"].map((count) => (
              <label key={count}>
                <input
                  checked={worksheetCount === count}
                  name="worksheetCount"
                  onChange={() => {
                    setWorksheetCount(count);
                    clearError("worksheetCount");
                  }}
                  type="radio"
                  value={count}
                />
                <span>{count}</span>
              </label>
            ))}
          </div>
          {worksheetCountError ? (
            <small className="field-error" id="kenken-worksheet-count-error">
              {worksheetCountError.message}
            </small>
          ) : null}
        </fieldset>

        <label className="check-field check-field--answer">
          <input
            aria-describedby="kenken-answer-key-description"
            aria-label="Include answer key"
            checked={includeAnswerKey}
            disabled={disabled}
            onChange={(event) => setIncludeAnswerKey(event.target.checked)}
            type="checkbox"
          />
          <span>
            <strong>Include answer key</strong>
            <small id="kenken-answer-key-description">
              Add solutions after the puzzles.
            </small>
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
