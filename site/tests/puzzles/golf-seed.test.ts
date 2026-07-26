import { afterEach, describe, expect, it, vi } from "vitest";

import {
  createGeneratedGolfSeed,
  deriveGolfHoleSeed,
  hashGolfSeed,
  normalizeGolfSeed,
  parseGolfCourseInput,
} from "../../lib/puzzles/golf/seed";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("normalizeGolfSeed", () => {
  it("trims whitespace while preserving NFC text", () => {
    expect(normalizeGolfSeed("  Café  ")).toBe("Café");
    expect(normalizeGolfSeed("Cafe\u0301")).toBe("Café");
  });
});

describe("parseGolfCourseInput", () => {
  it("resolves a normalized seed against selected settings", () => {
    expect(parseGolfCourseInput("family-night", 4, 6)).toEqual({
      ok: true,
      value: {
        generatorVersion: 1,
        par: 4,
        holeCount: 6,
        seed: "family-night",
        courseCode: "g1-p4-h6:family-night",
      },
    });
  });

  it("uses the settings embedded in a complete course code", () => {
    expect(parseGolfCourseInput("g1-p5-h9:club:night", 3, 1)).toEqual({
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

  it("reports unsupported course-code versions as data", () => {
    expect(parseGolfCourseInput("g2-p4-h6:family-night", 4, 6)).toEqual({
      ok: false,
      error: { code: "unsupported_version", generatorVersion: 2 },
    });
  });

  it("rejects a complete course code with an empty seed", () => {
    expect(parseGolfCourseInput("g1-p4-h6:", 4, 6)).toMatchObject({
      ok: false,
    });
  });

  it("treats a partial course-code prefix as an ordinary seed", () => {
    expect(parseGolfCourseInput("g1-p4-family-night", 4, 6)).toMatchObject({
      ok: true,
      value: {
        seed: "g1-p4-family-night",
        courseCode: "g1-p4-h6:g1-p4-family-night",
      },
    });
  });

  it("rejects control characters and seeds over 64 Unicode code points", () => {
    expect(parseGolfCourseInput("family\nnight", 4, 6)).toEqual({
      ok: false,
      error: { code: "invalid_seed" },
    });
    expect(parseGolfCourseInput("🍀".repeat(65), 4, 6)).toEqual({
      ok: false,
      error: { code: "invalid_seed" },
    });
  });

  it("preserves case and internal spaces", () => {
    expect(parseGolfCourseInput("Family Night", 4, 6)).toMatchObject({
      ok: true,
      value: { seed: "Family Night" },
    });
  });
});

describe("createGeneratedGolfSeed", () => {
  it("formats an injected 32-bit word as an eight-digit hexadecimal seed", () => {
    expect(createGeneratedGolfSeed(() => 0xa4c9_1e2b)).toBe("golf-a4c91e2b");
  });

  it("uses crypto entropy rather than Math.random by default", () => {
    const getRandomValues = vi.fn((values: Uint32Array) => {
      values[0] = 0x0123_4567;
      return values;
    });
    const mathRandom = vi.spyOn(Math, "random");
    vi.stubGlobal("crypto", { getRandomValues });

    expect(createGeneratedGolfSeed()).toBe("golf-01234567");
    expect(getRandomValues).toHaveBeenCalledOnce();
    expect(mathRandom).not.toHaveBeenCalled();
  });
});

describe("golf seed hashing", () => {
  it.each([
    ["", 0x811c_9dc5],
    ["family-night", 0x317e_c4b2],
    ["Café", 0xcfc2_90a9],
  ])("hashes %j with UTF-8 FNV-1a", (seed, expected) => {
    expect(hashGolfSeed(seed)).toBe(expected);
  });

  it("derives stable seeds that vary by one-based hole number", () => {
    expect(deriveGolfHoleSeed("family-night", 1)).toBe(0xf4ce_0376);
    expect(deriveGolfHoleSeed("family-night", 1)).toBe(
      deriveGolfHoleSeed("family-night", 1),
    );
    expect(deriveGolfHoleSeed("family-night", 2)).toBe(0xf3ce_01e3);
  });

  it("keeps the first three hole seeds identical across course lengths", () => {
    const threeHoles = parseGolfCourseInput("family-night", 4, 3);
    const nineHoles = parseGolfCourseInput("family-night", 4, 9);

    expect(threeHoles).toMatchObject({ ok: true });
    expect(nineHoles).toMatchObject({ ok: true });
    if (!threeHoles.ok || !nineHoles.ok) {
      throw new Error("Expected valid course identities.");
    }

    expect([1, 2, 3].map((hole) => deriveGolfHoleSeed(threeHoles.value.seed, hole))).toEqual(
      [1, 2, 3].map((hole) => deriveGolfHoleSeed(nineHoles.value.seed, hole)),
    );
  });
});
