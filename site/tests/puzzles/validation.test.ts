import { describe, expect, it } from "vitest";

import {
  KENKEN_PRESET_NAMES,
  validateGolfSelection,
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

  it.each([0, 3, 5, 6, 9, 2.5, "", false])(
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

describe("validateGolfSelection", () => {
  const validGolfSelection = {
    par: "4",
    holeCount: "6",
    seed: "family-night",
  } as const;

  it("returns a canonical Golf course identity for valid form values", () => {
    expect(validateGolfSelection(validGolfSelection)).toEqual({
      ok: true,
      value: {
        generatorVersion: 2,
        par: 4,
        holeCount: 6,
        seed: "family-night",
        courseCode: "g2-p4-h6:family-night",
      },
    });
  });

  it.each([2, 6, 3.5, "", true, Number.POSITIVE_INFINITY])(
    "rejects unsupported Golf par %s",
    (par) => {
      expect(validateGolfSelection({ ...validGolfSelection, par })).toEqual({
        ok: false,
        error: [
          { field: "par", message: "Par must be 3, 4, or 5." },
        ],
      });
    },
  );

  it.each([0, 2, 4, 5, 2.5, "", false, Number.NaN])(
    "rejects unsupported Golf hole count %s",
    (holeCount) => {
      expect(
        validateGolfSelection({ ...validGolfSelection, holeCount }),
      ).toEqual({
        ok: false,
        error: [
          {
            field: "holeCount",
            message: "Hole count must be 1, 3, 6, or 9.",
          },
        ],
      });
    },
  );

  it("uses a complete course code over invalid submitted settings", () => {
    expect(
      validateGolfSelection({
        par: 2,
        holeCount: 2,
        seed: "g1-p5-h9:club:night",
      }),
    ).toEqual({
      ok: true,
      value: {
        generatorVersion: 1,
        par: 5,
        holeCount: 9,
        seed: "club:night",
        courseCode: "g1-p5-h9:club:night",
      },
    });
  });

  it("reports an obvious malformed course code without blaming selected settings", () => {
    expect(
      validateGolfSelection({
        par: 2,
        holeCount: 2,
        seed: "G1-Pfour-H6:family-night",
      }),
    ).toEqual({
      ok: false,
      error: [
        {
          field: "seed",
          message:
            "That looks like a course code but is not one. Use the form g2-p4-h6:your-seed, or enter plain seed text.",
        },
      ],
    });
  });

  it("recognizes complete course codes whose embedded seed normalizes", () => {
    expect(
      validateGolfSelection({
        par: 2,
        holeCount: 2,
        seed: "g1-p4-h6: club ",
      }),
    ).toEqual({
      ok: true,
      value: {
        generatorVersion: 1,
        par: 4,
        holeCount: 6,
        seed: "club",
        courseCode: "g1-p4-h6:club",
      },
    });
  });

  it.each([
    "g3-p4-h6:family-night",
    "g1-p4-h6:",
    "g999999999999999999999999999999-p4-h6:family-night",
  ])("reports %s as an unusable course code", (seed) => {
    const result = validateGolfSelection({ ...validGolfSelection, seed });

    expect(result.ok).toBe(false);
    if (result.ok) {
      return;
    }
    expect(result.error).toHaveLength(1);
    expect(result.error[0].field).toBe("seed");
    expect(result.error[0].message).not.toBe(
      "Seed must be 1 to 64 characters with no line breaks or control characters.",
    );
  });

  it("names the unsupported generator version instead of blaming the seed", () => {
    expect(
      validateGolfSelection({
        ...validGolfSelection,
        seed: "g3-p4-h6:family-night",
      }),
    ).toEqual({
      ok: false,
      error: [
        {
          field: "seed",
          message:
            "This course code was made by Golf generator version 3, which this app cannot build. Use a version 1 or 2 code, or a plain seed.",
        },
      ],
    });
  });

  it("distinguishes a malformed course code from ordinary seed text", () => {
    expect(
      validateGolfSelection({ ...validGolfSelection, seed: "g1-p4-h6:" }),
    ).toEqual({
      ok: false,
      error: [
        {
          field: "seed",
          message:
            "That looks like a course code but is not one. Use the form g2-p4-h6:your-seed, or enter plain seed text.",
        },
      ],
    });
  });

  it.each(["", " \t ", 2, "bad\u0000seed", "a".repeat(65)])(
    "maps invalid raw seed %s to seed",
    (seed) => {
      expect(validateGolfSelection({ ...validGolfSelection, seed })).toEqual({
        ok: false,
        error: [
          {
            field: "seed",
            message:
              typeof seed === "string"
                ? "Seed must be 1 to 64 characters with no line breaks or control characters."
                : "Seed must be text.",
          },
        ],
      });
    },
  );

  it.each([{}, [], null, 1, undefined])(
    "returns all required errors for invalid top-level input %s",
    (input) => {
      expect(validateGolfSelection(input)).toEqual({
        ok: false,
        error: [
          { field: "par", message: "Par must be 3, 4, or 5." },
          {
            field: "holeCount",
            message: "Hole count must be 1, 3, 6, or 9.",
          },
          {
            field: "seed",
            message: "Seed must be text.",
          },
        ],
      });
    },
  );

  it("keeps multiple Golf validation errors in field order", () => {
    expect(
      validateGolfSelection({ par: 2, holeCount: 2, seed: "" }),
    ).toEqual({
      ok: false,
      error: [
        { field: "par", message: "Par must be 3, 4, or 5." },
        {
          field: "holeCount",
          message: "Hole count must be 1, 3, 6, or 9.",
        },
        {
          field: "seed",
          message:
            "Seed must be 1 to 64 characters with no line breaks or control characters.",
        },
      ],
    });
  });

  it("normalizes raw seeds while preserving colon-containing raw seeds", () => {
    expect(
      validateGolfSelection({ ...validGolfSelection, seed: "  club:night  " }),
    ).toEqual({
      ok: true,
      value: {
        generatorVersion: 2,
        par: 4,
        holeCount: 6,
        seed: "club:night",
        courseCode: "g2-p4-h6:club:night",
      },
    });
  });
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
