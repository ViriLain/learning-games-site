"use client";

import { useEffect, useRef, useState } from "react";

import {
  SYMBOL_GRID_PRESET_NAMES,
  SYMBOL_GRID_PRESETS,
  type SymbolGridPresetName,
} from "../../lib/puzzles/symbol-grid/config";
import type { SymbolGridGenerationSettings } from "../../lib/puzzles/symbol-grid/types";
import {
  validateSymbolGridSettings,
  type ValidationError,
  type WorksheetCount,
} from "../../lib/puzzles/validation";

export type SymbolGridDifficulty = SymbolGridPresetName | "Custom";

export interface SymbolGridWorksheetRequest {
  readonly difficulty: SymbolGridDifficulty;
  readonly generationSettings: SymbolGridGenerationSettings;
  readonly worksheetCount: WorksheetCount;
  readonly includeAnswerKey: boolean;
}

type SymbolGridFormField =
  | "gridSize"
  | "symbolCount"
  | "valueMin"
  | "valueMax"
  | "distinctValues"
  | "hintFraction"
  | "worksheetCount";

const VALIDATION_TARGET_IDS = {
  gridSize: "gridSize-input",
  symbolCount: "symbolCount-input",
  valueMin: "valueMin-input",
  valueMax: "valueMax-input",
  distinctValues: "distinctValues-input",
  hintFraction: "hintFraction-input",
  worksheetCount: "worksheetCount-group",
} as const satisfies Record<SymbolGridFormField, string>;

interface CustomValues {
  readonly gridSize: string;
  readonly symbolCount: string;
  readonly valueMin: string;
  readonly valueMax: string;
  readonly hintFraction: string;
  readonly distinctValues: boolean;
}

export interface SymbolGridFormProps {
  readonly disabled?: boolean;
  readonly onGenerate: (request: SymbolGridWorksheetRequest) => void;
}

const PRESET_DESCRIPTIONS = {
  Easy: "3×3 grid · 3 symbols · all hints",
  Medium: "4×4 grid · 4 symbols · most hints",
  Hard: "5×5 grid · 6 symbols · fewer hints",
  Expert: "5×5 grid · 7 symbols · minimum clues",
} as const satisfies Record<SymbolGridPresetName, string>;

const INITIAL_CUSTOM_VALUES: CustomValues = {
  gridSize: "4",
  symbolCount: "4",
  valueMin: "1",
  valueMax: "10",
  hintFraction: "0.75",
  distinctValues: true,
};

function findError(
  errors: readonly ValidationError<SymbolGridFormField>[],
  field: SymbolGridFormField,
) {
  return errors.find((error) => error.field === field);
}

export function SymbolGridForm({
  disabled = false,
  onGenerate,
}: SymbolGridFormProps) {
  const [difficulty, setDifficulty] =
    useState<SymbolGridDifficulty>("Easy");
  const [customValues, setCustomValues] = useState(INITIAL_CUSTOM_VALUES);
  const [worksheetCount, setWorksheetCount] = useState("1");
  const [includeAnswerKey, setIncludeAnswerKey] = useState(true);
  const [errors, setErrors] = useState<
    readonly ValidationError<SymbolGridFormField>[]
  >([]);
  const validationSummaryRef = useRef<HTMLElement>(null);
  const shouldFocusValidationSummaryRef = useRef(false);
  const distinctValuesError = findError(errors, "distinctValues");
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

  const clearError = (field: SymbolGridFormField) => {
    setErrors((current) => current.filter((error) => error.field !== field));
  };

  const updateCustomValue = (
    field: Exclude<keyof CustomValues, "distinctValues">,
    value: string,
  ) => {
    setCustomValues((current) => ({ ...current, [field]: value }));
    clearError(field);
  };

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const preset = difficulty === "Custom" ? null : SYMBOL_GRID_PRESETS[difficulty];
    const result = validateSymbolGridSettings({
      gridSize: preset?.gridSize ?? customValues.gridSize,
      symbolCount: preset?.numSymbols ?? customValues.symbolCount,
      valueMin: preset?.valueMin ?? customValues.valueMin,
      valueMax: preset?.valueMax ?? customValues.valueMax,
      distinctValues: preset?.distinctValues ?? customValues.distinctValues,
      hintFraction: preset?.hintFraction ?? customValues.hintFraction,
      worksheetCount,
    });

    if (!result.ok) {
      shouldFocusValidationSummaryRef.current = true;
      setErrors(result.error);
      return;
    }

    setErrors([]);
    const settings = result.value;
    onGenerate({
      difficulty,
      generationSettings: {
        gridSize: settings.gridSize,
        numSymbols: settings.symbolCount,
        valueMin: settings.valueMin,
        valueMax: settings.valueMax,
        distinctValues: settings.distinctValues,
        hintFraction: settings.hintFraction,
      },
      worksheetCount: settings.worksheetCount,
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

      <fieldset className="choice-fieldset" disabled={disabled}>
        <legend>Difficulty</legend>
        <div className="preset-grid">
          {SYMBOL_GRID_PRESET_NAMES.map((name) => (
            <label className="choice-card" key={name}>
              <input
                aria-describedby={`symbol-grid-preset-${name.toLowerCase()}-description`}
                aria-label={name}
                checked={difficulty === name}
                name="difficulty"
                onChange={() => {
                  setDifficulty(name);
                  setErrors([]);
                }}
                type="radio"
                value={name}
              />
              <span>
                <strong>{name}</strong>
                <small
                  id={`symbol-grid-preset-${name.toLowerCase()}-description`}
                >
                  {PRESET_DESCRIPTIONS[name]}
                </small>
              </span>
            </label>
          ))}
          <label className="choice-card choice-card--custom">
            <input
              aria-describedby="symbol-grid-preset-custom-description"
              aria-label="Custom"
              checked={difficulty === "Custom"}
              name="difficulty"
              onChange={() => {
                setDifficulty("Custom");
                setErrors([]);
              }}
              type="radio"
              value="Custom"
            />
            <span>
              <strong>Custom</strong>
              <small id="symbol-grid-preset-custom-description">
                Choose every puzzle setting
              </small>
            </span>
          </label>
        </div>
      </fieldset>

      {difficulty === "Custom" ? (
        <fieldset className="custom-settings" disabled={disabled}>
          <legend>Custom puzzle settings</legend>
          <div className="field-grid">
            <NumberField
              error={findError(errors, "gridSize")}
              label="Grid size"
              name="gridSize"
              onChange={(value) => updateCustomValue("gridSize", value)}
              value={customValues.gridSize}
            />
            <NumberField
              error={findError(errors, "symbolCount")}
              label="Symbols"
              name="symbolCount"
              onChange={(value) => updateCustomValue("symbolCount", value)}
              value={customValues.symbolCount}
            />
            <NumberField
              error={findError(errors, "valueMin")}
              label="Minimum value"
              name="valueMin"
              onChange={(value) => updateCustomValue("valueMin", value)}
              value={customValues.valueMin}
            />
            <NumberField
              error={findError(errors, "valueMax")}
              label="Maximum value"
              name="valueMax"
              onChange={(value) => updateCustomValue("valueMax", value)}
              value={customValues.valueMax}
            />
            <NumberField
              error={findError(errors, "hintFraction")}
              label="Hint fraction"
              name="hintFraction"
              onChange={(value) => updateCustomValue("hintFraction", value)}
              step="0.05"
              value={customValues.hintFraction}
            />
            <label className="check-field">
              <input
                aria-describedby={
                  distinctValuesError ? "distinctValues-error" : undefined
                }
                aria-invalid={distinctValuesError ? true : undefined}
                aria-label="Use distinct symbol values"
                checked={customValues.distinctValues}
                id={VALIDATION_TARGET_IDS.distinctValues}
                onChange={(event) => {
                  setCustomValues((current) => ({
                    ...current,
                    distinctValues: event.target.checked,
                  }));
                  clearError("distinctValues");
                }}
                type="checkbox"
              />
              <span>
                <strong>Use distinct symbol values</strong>
                <small>Each symbol gets a different answer.</small>
                {distinctValuesError ? (
                  <small className="field-error" id="distinctValues-error">
                    {distinctValuesError.message}
                  </small>
                ) : null}
              </span>
            </label>
          </div>
        </fieldset>
      ) : null}

      <div className="worksheet-options">
        <fieldset
          aria-describedby={
            worksheetCountError ? "worksheetCount-error" : undefined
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
            <small className="field-error" id="worksheetCount-error">
              {worksheetCountError.message}
            </small>
          ) : null}
        </fieldset>

        <label className="check-field check-field--answer">
          <input
            aria-describedby="symbol-grid-answer-key-description"
            aria-label="Include answer key"
            checked={includeAnswerKey}
            disabled={disabled}
            onChange={(event) => setIncludeAnswerKey(event.target.checked)}
            type="checkbox"
          />
          <span>
            <strong>Include answer key</strong>
            <small id="symbol-grid-answer-key-description">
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

interface NumberFieldProps {
  readonly error?: ValidationError<SymbolGridFormField>;
  readonly label: string;
  readonly name: Exclude<keyof CustomValues, "distinctValues">;
  readonly onChange: (value: string) => void;
  readonly step?: string;
  readonly value: string;
}

function NumberField({
  error,
  label,
  name,
  onChange,
  step = "1",
  value,
}: NumberFieldProps) {
  const errorId = `${name}-error`;

  return (
    <label className="number-field">
      <span>{label}</span>
      <input
        aria-describedby={error ? errorId : undefined}
        aria-invalid={error ? true : undefined}
        id={VALIDATION_TARGET_IDS[name]}
        name={name}
        onChange={(event) => onChange(event.target.value)}
        step={step}
        type="number"
        value={value}
      />
      {error ? (
        <small className="field-error" id={errorId}>
          {error.message}
        </small>
      ) : null}
    </label>
  );
}
