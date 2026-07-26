import type { Result } from "./result";
import { parseGolfCourseInput } from "./golf/seed";
import type {
  GolfCourseIdentity,
  GolfHoleCount,
  GolfPar,
} from "./golf/types";

export interface ValidationError<Field extends string = string> {
  readonly field: Field;
  readonly message: string;
}

export type WorksheetCount = 1 | 2 | 4;

export interface SymbolGridSettingsInput {
  readonly gridSize?: unknown;
  readonly symbolCount?: unknown;
  readonly valueMin?: unknown;
  readonly valueMax?: unknown;
  readonly distinctValues?: unknown;
  readonly hintFraction?: unknown;
  readonly worksheetCount?: unknown;
}

export interface ValidatedSymbolGridSettings {
  readonly gridSize: number;
  readonly symbolCount: number;
  readonly valueMin: number;
  readonly valueMax: number;
  readonly distinctValues: boolean;
  readonly hintFraction: number;
  readonly worksheetCount: WorksheetCount;
}

export const KENKEN_PRESET_NAMES = [
  "Easy",
  "Medium",
  "Hard",
  "Expert",
] as const;

export type KenKenPresetName = (typeof KENKEN_PRESET_NAMES)[number];

export interface KenKenSelectionInput {
  readonly presetName?: unknown;
  readonly worksheetCount?: unknown;
}

export interface ValidatedKenKenSelection {
  readonly presetName: KenKenPresetName;
  readonly worksheetCount: WorksheetCount;
}

export interface GolfSelectionInput {
  readonly par?: unknown;
  readonly holeCount?: unknown;
  readonly seed?: unknown;
}

type SymbolGridField = keyof SymbolGridSettingsInput;
type KenKenSelectionField = keyof KenKenSelectionInput;
type GolfSelectionField = keyof GolfSelectionInput;

const DECIMAL_NUMBER = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/;

function toFiniteNumber(value: unknown): number | undefined {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : undefined;
  }

  if (typeof value !== "string") {
    return undefined;
  }

  const trimmed = value.trim();
  if (trimmed.length === 0 || !DECIMAL_NUMBER.test(trimmed)) {
    return undefined;
  }

  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function integerInRange(
  value: unknown,
  minInclusive: number,
  maxInclusive: number,
): number | undefined {
  const parsed = toFiniteNumber(value);
  return parsed !== undefined &&
    Number.isInteger(parsed) &&
    parsed >= minInclusive &&
    parsed <= maxInclusive
    ? parsed
    : undefined;
}

function parseWorksheetCount(value: unknown): WorksheetCount | undefined {
  const parsed = toFiniteNumber(value);
  return parsed === 1 || parsed === 2 || parsed === 4 ? parsed : undefined;
}

function parseGolfPar(value: unknown): GolfPar | undefined {
  const parsed = toFiniteNumber(value);
  return parsed === 3 || parsed === 4 || parsed === 5 ? parsed : undefined;
}

function parseGolfHoleCount(value: unknown): GolfHoleCount | undefined {
  const parsed = toFiniteNumber(value);
  return parsed === 1 || parsed === 3 || parsed === 6 || parsed === 9
    ? parsed
    : undefined;
}

function normalizeInput(input: unknown): Record<string, unknown> {
  return typeof input === "object" && input !== null && !Array.isArray(input)
    ? (input as Record<string, unknown>)
    : {};
}

export function validateSymbolGridSettings(
  input: unknown = {},
): Result<
  ValidatedSymbolGridSettings,
  readonly ValidationError<SymbolGridField>[]
> {
  const settings = normalizeInput(input);
  const errors: ValidationError<SymbolGridField>[] = [];

  const gridSize = integerInRange(settings.gridSize, 2, 8);
  if (gridSize === undefined) {
    errors.push({
      field: "gridSize",
      message: "Grid size must be an integer from 2 to 8.",
    });
  }

  const maximumSymbolCount =
    gridSize === undefined
      ? 12
      : Math.min(12, 2 * gridSize, gridSize * gridSize);
  const symbolCount = integerInRange(
    settings.symbolCount,
    2,
    maximumSymbolCount,
  );
  if (symbolCount === undefined) {
    errors.push({
      field: "symbolCount",
      message: `Symbol count must be an integer from 2 to ${maximumSymbolCount}.`,
    });
  }

  const valueMin = integerInRange(settings.valueMin, 1, 50);
  if (valueMin === undefined) {
    errors.push({
      field: "valueMin",
      message: "Minimum value must be an integer from 1 to 50.",
    });
  }

  const valueMax = integerInRange(settings.valueMax, 2, 100);
  if (valueMax === undefined) {
    errors.push({
      field: "valueMax",
      message: "Maximum value must be an integer from 2 to 100.",
    });
  }

  const distinctValues =
    typeof settings.distinctValues === "boolean"
      ? settings.distinctValues
      : undefined;

  if (valueMin !== undefined && valueMax !== undefined) {
    const availableValueCount = valueMax - valueMin + 1;

    if (availableValueCount < 2) {
      errors.push({
        field: "valueMax",
        message: "Value range must contain at least 2 values.",
      });
    } else if (
      distinctValues === true &&
      symbolCount !== undefined &&
      availableValueCount < symbolCount
    ) {
      errors.push({
        field: "valueMax",
        message: `Value range must contain at least ${symbolCount} distinct values.`,
      });
    }
  }

  if (distinctValues === undefined) {
    errors.push({
      field: "distinctValues",
      message: "Distinct values must be true or false.",
    });
  }

  const hintFraction = toFiniteNumber(settings.hintFraction);
  const validHintFraction =
    hintFraction !== undefined && hintFraction >= 0 && hintFraction <= 1
      ? hintFraction
      : undefined;
  if (validHintFraction === undefined) {
    errors.push({
      field: "hintFraction",
      message: "Hint fraction must be a number from 0 to 1.",
    });
  }

  const worksheetCount = parseWorksheetCount(settings.worksheetCount);
  if (worksheetCount === undefined) {
    errors.push({
      field: "worksheetCount",
      message: "Worksheet count must be 1, 2, or 4.",
    });
  }

  if (
    errors.length > 0 ||
    gridSize === undefined ||
    symbolCount === undefined ||
    valueMin === undefined ||
    valueMax === undefined ||
    distinctValues === undefined ||
    validHintFraction === undefined ||
    worksheetCount === undefined
  ) {
    return { ok: false, error: errors };
  }

  return {
    ok: true,
    value: {
      gridSize,
      symbolCount,
      valueMin,
      valueMax,
      distinctValues,
      hintFraction: validHintFraction,
      worksheetCount,
    },
  };
}

export function validateKenKenSelection(
  input: unknown = {},
): Result<
  ValidatedKenKenSelection,
  readonly ValidationError<KenKenSelectionField>[]
> {
  const selection = normalizeInput(input);
  const errors: ValidationError<KenKenSelectionField>[] = [];

  const presetName = KENKEN_PRESET_NAMES.find(
    (candidate) => candidate === selection.presetName,
  );
  if (presetName === undefined) {
    errors.push({
      field: "presetName",
      message: "Preset must be Easy, Medium, Hard, or Expert.",
    });
  }

  const worksheetCount = parseWorksheetCount(selection.worksheetCount);
  if (worksheetCount === undefined) {
    errors.push({
      field: "worksheetCount",
      message: "Worksheet count must be 1, 2, or 4.",
    });
  }

  if (
    errors.length > 0 ||
    presetName === undefined ||
    worksheetCount === undefined
  ) {
    return { ok: false, error: errors };
  }

  return {
    ok: true,
    value: { presetName, worksheetCount },
  };
}

export function validateGolfSelection(
  input?: unknown,
): Result<
  GolfCourseIdentity,
  readonly ValidationError<GolfSelectionField>[]
> {
  const selection = normalizeInput(input);
  const errors: ValidationError<GolfSelectionField>[] = [];
  const seed =
    typeof selection.seed === "string" ? selection.seed : undefined;

  const parsedSeed =
    seed === undefined ? undefined : parseGolfCourseInput(seed, 3, 1);
  const parsedSeedWithSecondFallback =
    seed === undefined ? undefined : parseGolfCourseInput(seed, 5, 9);

  if (
    parsedSeed?.ok &&
    parsedSeedWithSecondFallback?.ok &&
    parsedSeed.value.courseCode === parsedSeedWithSecondFallback.value.courseCode
  ) {
    return { ok: true, value: parsedSeed.value };
  }

  const par = parseGolfPar(selection.par);
  if (par === undefined) {
    errors.push({ field: "par", message: "Par must be 3, 4, or 5." });
  }

  const holeCount = parseGolfHoleCount(selection.holeCount);
  if (holeCount === undefined) {
    errors.push({
      field: "holeCount",
      message: "Hole count must be 1, 3, 6, or 9.",
    });
  }

  if (parsedSeed === undefined || !parsedSeed.ok) {
    errors.push({
      field: "seed",
      message: "Seed must be a valid course code or seed text.",
    });
  }

  if (
    errors.length > 0 ||
    par === undefined ||
    holeCount === undefined ||
    seed === undefined
  ) {
    return { ok: false, error: errors };
  }

  const courseIdentity = parseGolfCourseInput(seed, par, holeCount);
  return courseIdentity.ok
    ? { ok: true, value: courseIdentity.value }
    : {
        ok: false,
        error: [
          {
            field: "seed",
            message: "Seed must be a valid course code or seed text.",
          },
        ],
      };
}
