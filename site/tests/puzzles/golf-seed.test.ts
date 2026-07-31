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
        generatorVersion: 2,
        par: 4,
        holeCount: 6,
        seed: "family-night",
        courseCode: "g2-p4-h6:family-night",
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

  it("accepts the current generator course-code version", () => {
    expect(parseGolfCourseInput("g2-p4-h6:family-night", 3, 1)).toEqual({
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

  it("reports unsupported course-code versions as data", () => {
    expect(parseGolfCourseInput("g3-p4-h6:family-night", 4, 6)).toEqual({
      ok: false,
      error: { code: "unsupported_version", generatorVersion: 3 },
    });
  });

  it("rejects a complete course code with an empty seed", () => {
    expect(parseGolfCourseInput("g1-p4-h6:", 4, 6)).toEqual({
      ok: false,
      error: { code: "invalid_seed" },
    });
  });

  it("treats a partial course-code prefix as an ordinary seed", () => {
    expect(parseGolfCourseInput("g1-p4-family-night", 4, 6)).toMatchObject({
      ok: true,
      value: {
        seed: "g1-p4-family-night",
        courseCode: "g2-p4-h6:g1-p4-family-night",
      },
    });
  });

  it.each([
    "g1-p2-h6:x",
    "g1-p4-h2:x",
    "g0-p4-h6:x",
    "G1-P4-H6:x",
    "g1-pfour-h6:x",
    "g1-p4-hsix:x",
  ])(
    "reports invalid course-code metadata in %s instead of reusing it as seed text",
    (input) => {
      // Reusing it as seed text built an unrelated course under the currently
      // selected settings and printed a nested code, so a transcription slip
      // produced a wrong course with no error.
      expect(parseGolfCourseInput(input, 4, 6)).toEqual({
        ok: false,
        error: { code: "malformed_course_code" },
      });
    },
  );

  it("rejects an unsafe complete course-code version as malformed", () => {
    expect(parseGolfCourseInput("g9007199254740992-p4-h6:x", 4, 6)).toEqual({
      ok: false,
      error: { code: "malformed_course_code" },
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

  it.each([
    ["raw seed with a line separator", "family\u2028night"],
    ["raw seed with a paragraph separator", "family\u2029night"],
  ])("rejects a %s", (_case, input) => {
    expect(parseGolfCourseInput(input, 4, 6)).toEqual({
      ok: false,
      error: { code: "invalid_seed" },
    });
  });

  it.each([
    ["course code with a line separator", "g1-p4-h6:family\u2028night"],
    ["course code with a paragraph separator", "g1-p4-h6:family\u2029night"],
  ])(
    "reports a %s against the code, not the seed text",
    (_case, input) => {
      // The separator breaks the anchored match, but the input is plainly a
      // course code, so the reader needs to hear about the code.
      expect(parseGolfCourseInput(input, 4, 6)).toEqual({
        ok: false,
        error: { code: "malformed_course_code" },
      });
    },
  );

  it.each([
    ["zero-width space", "​"],
    ["zero-width non-joiner", "‌"],
    ["left-to-right mark", "‎"],
    ["right-to-left override", "‮"],
    ["first strong isolate", "⁨"],
    ["byte order mark", "﻿"],
    ["soft hyphen", "­"],
    ["Arabic letter mark", "؜"],
  ])(
    "rejects a seed carrying an invisible %s so a printed code stays reproducible",
    (_case, character) => {
      const failure = { ok: false, error: { code: "invalid_seed" } };

      expect(parseGolfCourseInput(`sun${character}set`, 4, 6)).toEqual(failure);
      expect(
        parseGolfCourseInput(`g1-p4-h6:sun${character}set`, 4, 6),
      ).toEqual(failure);
    },
  );

  it.each([
    ["a repeated space", "Family  Night"],
    ["a non-breaking space", "Family Night"],
    ["a tripled space", "Family   Night"],
  ])(
    "canonicalizes %s so the visible code is the authoritative one",
    (_case, input) => {
      // HTML collapses whitespace runs, so these all print as "Family Night".
      // If they hashed differently, typing what is on the page would build a
      // different course.
      const canonical = parseGolfCourseInput("Family Night", 4, 6);
      const variant = parseGolfCourseInput(input, 4, 6);

      expect(canonical.ok && variant.ok).toBe(true);
      if (!canonical.ok || !variant.ok) return;
      expect(variant.value.seed).toBe(canonical.value.seed);
      expect(variant.value.courseCode).toBe(canonical.value.courseCode);
    },
  );

  it.each([
    ["an unsupported hole count", "g1-p4-h2:class"],
    ["an unsupported par", "g1-p7-h6:class"],
    ["a zero version", "g0-p4-h6:class"],
    ["a multi-digit hole count", "g1-p4-h12:class"],
  ])("reports %s as a malformed course code, not as seed text", (_case, input) => {
    // Falling through to the raw-seed path would silently build an unrelated
    // course and print a nested code like "g1-p4-h1:g1-p4-h2:class".
    expect(parseGolfCourseInput(input, 4, 1)).toEqual({
      ok: false,
      error: { code: "malformed_course_code" },
    });
  });

  it("still treats ordinary seed text containing a colon as a seed", () => {
    const parsed = parseGolfCourseInput("golf-p4-h6:family", 4, 6);

    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.value.seed).toBe("golf-p4-h6:family");
    expect(parsed.value.par).toBe(4);
  });

  it("keeps a course code readable off paper: same printed text, same course", () => {
    // A pasted seed can carry an invisible character that survives NFC and
    // changes the hash. Two codes that print identically must not build
    // different courses, so the one with the hidden character is rejected.
    const visible = parseGolfCourseInput("g1-p4-h6:sunset", 4, 6);
    const hidden = parseGolfCourseInput("g1-p4-h6:sun​set", 4, 6);

    expect(visible.ok).toBe(true);
    expect(hidden.ok).toBe(false);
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

  it.each([0, -1, 1.5, Number.NaN, Number.MAX_SAFE_INTEGER + 1])(
    "rejects invalid hole number %s",
    (holeNumber) => {
      expect(() => deriveGolfHoleSeed("family-night", holeNumber)).toThrow(
        RangeError,
      );
    },
  );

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
