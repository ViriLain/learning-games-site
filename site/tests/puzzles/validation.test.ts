import { describe, expect, it } from "vitest";

import {
  KENKEN_PRESET_NAMES,
  validateKenKenSelection,
  validateSymbolGridSettings,
} from "../../lib/puzzles/validation";

const validSymbolGridInput = {
  gridSize: " 4 ",
  symbolCount: "6",
  valueMin: "1",
  valueMax: "10",
  distinctValues: true,
  hintFraction: "0.5",
  worksheetCount: "2",
} as const;

const invalidContainers = [
  { label: "null", input: null },
  { label: "string", input: "invalid" },
  { label: "array", input: [] },
] as const;

describe("validateSymbolGridSettings", () => {
  it("returns fully typed settings for valid form values", () => {
    expect(validateSymbolGridSettings(validSymbolGridInput)).toEqual({
      ok: true,
      value: {
        gridSize: 4,
        symbolCount: 6,
        valueMin: 1,
        valueMax: 10,
        distinctValues: true,
        hintFraction: 0.5,
        worksheetCount: 2,
      },
    });
  });

  it.each([
    ["gridSize", 1, "Grid size must be an integer from 2 to 8."],
    ["gridSize", 8.5, "Grid size must be an integer from 2 to 8."],
    ["gridSize", "", "Grid size must be an integer from 2 to 8."],
    ["gridSize", true, "Grid size must be an integer from 2 to 8."],
    [
      "symbolCount",
      9,
      "Symbol count must be an integer from 2 to 8.",
    ],
    ["valueMin", 0, "Minimum value must be an integer from 1 to 50."],
    ["valueMax", 101, "Maximum value must be an integer from 2 to 100."],
    ["hintFraction", -0.01, "Hint fraction must be a number from 0 to 1."],
    [
      "hintFraction",
      Number.POSITIVE_INFINITY,
      "Hint fraction must be a number from 0 to 1.",
    ],
    [
      "distinctValues",
      "true",
      "Distinct values must be true or false.",
    ],
  ] as const)("rejects invalid %s input without throwing", (field, value, message) => {
    const result = validateSymbolGridSettings({
      ...validSymbolGridInput,
      [field]: value,
    });

    expect(result).toEqual({
      ok: false,
      error: [{ field, message }],
    });
  });

  it("requires an inclusive value range containing at least two values", () => {
    const result = validateSymbolGridSettings({
      ...validSymbolGridInput,
      valueMin: 10,
      valueMax: 10,
      distinctValues: false,
    });

    expect(result).toEqual({
      ok: false,
      error: [
        {
          field: "valueMax",
          message: "Value range must contain at least 2 values.",
        },
      ],
    });
  });

  it("requires enough values when distinct mode is enabled", () => {
    const result = validateSymbolGridSettings({
      ...validSymbolGridInput,
      symbolCount: 6,
      valueMin: 1,
      valueMax: 5,
    });

    expect(result).toEqual({
      ok: false,
      error: [
        {
          field: "valueMax",
          message: "Value range must contain at least 6 distinct values.",
        },
      ],
    });
  });

  it("collects errors in deterministic field order", () => {
    const result = validateSymbolGridSettings({
      gridSize: "nine",
      symbolCount: 1,
      valueMin: 51,
      valueMax: 1,
      distinctValues: "yes",
      hintFraction: Number.NaN,
      worksheetCount: 3,
    });

    expect(result).toEqual({
      ok: false,
      error: [
        {
          field: "gridSize",
          message: "Grid size must be an integer from 2 to 8.",
        },
        {
          field: "symbolCount",
          message: "Symbol count must be an integer from 2 to 12.",
        },
        {
          field: "valueMin",
          message: "Minimum value must be an integer from 1 to 50.",
        },
        {
          field: "valueMax",
          message: "Maximum value must be an integer from 2 to 100.",
        },
        {
          field: "distinctValues",
          message: "Distinct values must be true or false.",
        },
        {
          field: "hintFraction",
          message: "Hint fraction must be a number from 0 to 1.",
        },
        {
          field: "worksheetCount",
          message: "Worksheet count must be 1, 2, or 4.",
        },
      ],
    });
  });

  it("keeps cross-field errors in field order", () => {
    const result = validateSymbolGridSettings({
      ...validSymbolGridInput,
      valueMin: 10,
      valueMax: 10,
      distinctValues: false,
      worksheetCount: 3,
    });

    expect(result).toEqual({
      ok: false,
      error: [
        {
          field: "valueMax",
          message: "Value range must contain at least 2 values.",
        },
        {
          field: "worksheetCount",
          message: "Worksheet count must be 1, 2, or 4.",
        },
      ],
    });
  });

  it.each(invalidContainers)(
    "returns structured errors for a $label top-level input",
    ({ input }) => {
      expect(validateSymbolGridSettings(input)).toEqual({
        ok: false,
        error: [
          {
            field: "gridSize",
            message: "Grid size must be an integer from 2 to 8.",
          },
          {
            field: "symbolCount",
            message: "Symbol count must be an integer from 2 to 12.",
          },
          {
            field: "valueMin",
            message: "Minimum value must be an integer from 1 to 50.",
          },
          {
            field: "valueMax",
            message: "Maximum value must be an integer from 2 to 100.",
          },
          {
            field: "distinctValues",
            message: "Distinct values must be true or false.",
          },
          {
            field: "hintFraction",
            message: "Hint fraction must be a number from 0 to 1.",
          },
          {
            field: "worksheetCount",
            message: "Worksheet count must be 1, 2, or 4.",
          },
        ],
      });
    },
  );
});

describe("worksheet count validation", () => {
  it.each([1, "2", 4] as const)("accepts exact worksheet count %s", (count) => {
    const result = validateSymbolGridSettings({
      ...validSymbolGridInput,
      worksheetCount: count,
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.worksheetCount).toBe(Number(count));
    }
  });

  it.each([0, 3, 5, 2.5, "", false])(
    "rejects unsupported worksheet count %s",
    (worksheetCount) => {
      const result = validateSymbolGridSettings({
        ...validSymbolGridInput,
        worksheetCount,
      });

      expect(result).toEqual({
        ok: false,
        error: [
          {
            field: "worksheetCount",
            message: "Worksheet count must be 1, 2, or 4.",
          },
        ],
      });
    },
  );
});

describe("validateKenKenSelection", () => {
  it.each(KENKEN_PRESET_NAMES)("accepts the %s preset", (presetName) => {
    expect(
      validateKenKenSelection({ presetName, worksheetCount: "4" }),
    ).toEqual({
      ok: true,
      value: { presetName, worksheetCount: 4 },
    });
  });

  it.each([undefined, "", "easy", "Impossible", 1])(
    "returns a structured error for unknown preset %s",
    (presetName) => {
      expect(validateKenKenSelection({ presetName, worksheetCount: 1 })).toEqual(
        {
          ok: false,
          error: [
            {
              field: "presetName",
              message: "Preset must be Easy, Medium, Hard, or Expert.",
            },
          ],
        },
      );
    },
  );

  it("collects preset and worksheet errors without throwing", () => {
    expect(validateKenKenSelection({})).toEqual({
      ok: false,
      error: [
        {
          field: "presetName",
          message: "Preset must be Easy, Medium, Hard, or Expert.",
        },
        {
          field: "worksheetCount",
          message: "Worksheet count must be 1, 2, or 4.",
        },
      ],
    });
  });

  it.each(invalidContainers)(
    "returns structured errors for a $label top-level input",
    ({ input }) => {
      expect(validateKenKenSelection(input)).toEqual({
        ok: false,
        error: [
          {
            field: "presetName",
            message: "Preset must be Easy, Medium, Hard, or Expert.",
          },
          {
            field: "worksheetCount",
            message: "Worksheet count must be 1, 2, or 4.",
          },
        ],
      });
    },
  );
});
