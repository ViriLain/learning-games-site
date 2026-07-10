"use client";

import { useState } from "react";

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
      <fieldset className="choice-fieldset" disabled={disabled}>
        <legend>Difficulty</legend>
        <div className="preset-grid">
          {SYMBOL_GRID_PRESET_NAMES.map((name) => (
            <label className="choice-card" key={name}>
              <input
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
                <small>{PRESET_DESCRIPTIONS[name]}</small>
              </span>
            </label>
          ))}
          <label className="choice-card choice-card--custom">
            <input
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
              <small>Choose every puzzle setting</small>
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
                aria-label="Use distinct symbol values"
                checked={customValues.distinctValues}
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
              </span>
            </label>
          </div>
        </fieldset>
      ) : null}

      <div className="worksheet-options">
        <fieldset className="choice-fieldset" disabled={disabled}>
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
        </fieldset>

        <label className="check-field check-field--answer">
          <input
            aria-label="Include answer key"
            checked={includeAnswerKey}
            disabled={disabled}
            onChange={(event) => setIncludeAnswerKey(event.target.checked)}
            type="checkbox"
          />
          <span>
            <strong>Include answer key</strong>
            <small>Add solutions after the puzzles.</small>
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
