import { afterEach, describe, expect, it, vi } from "vitest";

import {
  createProductionRandom,
  createSeededRandom,
} from "../../lib/puzzles/random";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("createSeededRandom", () => {
  it("reproduces the same sequence for a fixed seed, including zero", () => {
    for (const seed of [0, 0x1234_5678]) {
      const first = createSeededRandom(seed);
      const second = createSeededRandom(seed);

      expect(Array.from({ length: 20 }, () => first.next())).toEqual(
        Array.from({ length: 20 }, () => second.next()),
      );
    }
  });

  it.each([
    [
      0,
      [1144304738, 1416247, 958946056, 627933444, 2007157716, 2340967985],
    ],
    [
      1,
      [
        2693262067, 11749833, 2265367787, 4213581821, 4159151403,
        1207330352,
      ],
    ],
  ] as const)("matches the known Mulberry32 vector for seed %s", (seed, vector) => {
    const random = createSeededRandom(seed);

    expect(Array.from({ length: vector.length }, () => random.next() * 2 ** 32)).toEqual(
      vector,
    );
  });

  it("returns values in the half-open interval from zero through one", () => {
    const random = createSeededRandom(42);

    for (let index = 0; index < 10_000; index += 1) {
      const value = random.next();
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });

  it("returns integers within inclusive bounds", () => {
    const random = createSeededRandom(98_765);
    const values = Array.from({ length: 1_000 }, () => random.int(-2, 2));

    expect(new Set(values)).toEqual(new Set([-2, -1, 0, 1, 2]));
    expect(random.int(7, 7)).toBe(7);
    expect(values.every(Number.isInteger)).toBe(true);
  });

  it("allows an inclusive range spanning exactly all uint32 outcomes", () => {
    const random = createSeededRandom(123);

    expect(random.int(0, 2 ** 32 - 1)).toBeGreaterThanOrEqual(0);
  });

  it("rejects an inclusive range larger than all uint32 outcomes", () => {
    const random = createSeededRandom(123);

    expect(() => random.int(0, 2 ** 32)).toThrow(
      new RangeError(
        "Random integer range cannot exceed the 32-bit output space.",
      ),
    );
  });

  it("rejects uint32 samples in the biased tail before mapping", () => {
    const random = createSeededRandom(1);

    expect(random.int(0, 2 ** 31)).toBe(11_749_833);
  });

  it("shuffles a copy without mutating the input", () => {
    const random = createSeededRandom(123);
    const input = Object.freeze([1, 2, 3, 4, 5]);

    const shuffled = random.shuffle(input);

    expect(shuffled).not.toBe(input);
    expect(shuffled).not.toEqual(input);
    expect([...shuffled].sort()).toEqual([...input]);
    expect(input).toEqual([1, 2, 3, 4, 5]);
  });

  it.each([Number.NaN, Number.POSITIVE_INFINITY, 1.5])(
    "rejects invalid seed %s as programmer misuse",
    (seed) => {
      expect(() => createSeededRandom(seed)).toThrow(RangeError);
    },
  );

  it.each([Number.MAX_SAFE_INTEGER + 1, Number.MIN_SAFE_INTEGER - 1])(
    "rejects unsafe integer seed %s as programmer misuse",
    (seed) => {
      expect(() => createSeededRandom(seed)).toThrow(RangeError);
    },
  );

  it.each([
    [-1, 0xffff_ffff],
    [2 ** 32, 0],
    [Number.MAX_SAFE_INTEGER, 0xffff_ffff],
  ])("normalizes seed %s to the uint32 seed %s", (seed, normalizedSeed) => {
    const actual = createSeededRandom(seed);
    const expected = createSeededRandom(normalizedSeed);

    expect(Array.from({ length: 20 }, () => actual.next())).toEqual(
      Array.from({ length: 20 }, () => expected.next()),
    );
  });

  it.each([
    [2, 1],
    [0.5, 2],
    [0, 2.5],
    [Number.NEGATIVE_INFINITY, 2],
    [0, Number.POSITIVE_INFINITY],
  ])("rejects invalid integer bounds %s..%s", (min, max) => {
    const random = createSeededRandom(1);

    expect(() => random.int(min, max)).toThrow(RangeError);
  });
});

describe("createProductionRandom", () => {
  it("seeds from one crypto-provided uint32 value", () => {
    const injectedSeed = 0x89ab_cdef;
    const getRandomValues = vi.fn((values: Uint32Array) => {
      values[0] = injectedSeed;
      return values;
    });
    const mathRandom = vi.spyOn(Math, "random");
    vi.stubGlobal("crypto", { getRandomValues });

    const actual = createProductionRandom();
    const expected = createSeededRandom(injectedSeed);

    expect(getRandomValues).toHaveBeenCalledOnce();
    const seedBuffer = getRandomValues.mock.calls[0][0];
    expect(seedBuffer).toBeInstanceOf(Uint32Array);
    expect(seedBuffer).toHaveLength(1);
    expect(mathRandom).not.toHaveBeenCalled();
    expect(Array.from({ length: 20 }, () => actual.next())).toEqual(
      Array.from({ length: 20 }, () => expected.next()),
    );
  });

  it.each([undefined, {}])(
    "throws when secure crypto is unavailable (%s)",
    (crypto) => {
      vi.stubGlobal("crypto", crypto);

      expect(() => createProductionRandom()).toThrow(
        new Error("Secure random seed generation is unavailable."),
      );
    },
  );
});
