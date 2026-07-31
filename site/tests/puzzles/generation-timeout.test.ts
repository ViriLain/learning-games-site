import { describe, expect, it } from "vitest";

import {
  KENKEN_PRESET_NAMES,
  KENKEN_PRESETS,
} from "../../lib/puzzles/kenken/config";
import { generateKenKen } from "../../lib/puzzles/kenken/generate";
import { generateGolfCourse } from "../../lib/puzzles/golf/generate";
import type {
  GolfCourseIdentity,
  GolfPar,
} from "../../lib/puzzles/golf/types";
import { createSeededRandom } from "../../lib/puzzles/random";
import {
  SYMBOL_GRID_PRESET_NAMES,
  SYMBOL_GRID_PRESETS,
} from "../../lib/puzzles/symbol-grid/config";
import { generateSymbolGrid } from "../../lib/puzzles/symbol-grid/generate";

const PUZZLE_COUNTS = [1, 4] as const;
const CATASTROPHIC_TIMEOUT_MS = 2_000;
// Local nine-hole runs complete well below 100 ms. This is deliberately
// catastrophic headroom for slower CI without weakening existing puzzle limits.
const GOLF_CATASTROPHIC_TIMEOUT_MS = 1_500;

describe("catastrophic puzzle generation timeouts", () => {
  for (const [presetIndex, presetName] of SYMBOL_GRID_PRESET_NAMES.entries()) {
    for (const count of PUZZLE_COUNTS) {
      it(
        `generates ${count} Symbol Grid ${presetName} puzzle${count === 1 ? "" : "s"}`,
        () => {
          const random = createSeededRandom(
            100_000 + presetIndex * 100 + count,
          );

          for (let puzzleIndex = 0; puzzleIndex < count; puzzleIndex += 1) {
            const result = generateSymbolGrid(
              SYMBOL_GRID_PRESETS[presetName],
              random,
            );
            expect(result.ok, `puzzle ${puzzleIndex + 1}`).toBe(true);
          }
        },
        CATASTROPHIC_TIMEOUT_MS,
      );
    }
  }

  for (const [presetIndex, presetName] of KENKEN_PRESET_NAMES.entries()) {
    for (const count of PUZZLE_COUNTS) {
      it(
        `generates ${count} KenKen ${presetName} puzzle${count === 1 ? "" : "s"}`,
        () => {
          const random = createSeededRandom(
            200_000 + presetIndex * 100 + count,
          );

          for (let puzzleIndex = 0; puzzleIndex < count; puzzleIndex += 1) {
            const result = generateKenKen(KENKEN_PRESETS[presetName], random);
            expect(result.ok, `puzzle ${puzzleIndex + 1}`).toBe(true);
          }
        },
        CATASTROPHIC_TIMEOUT_MS,
      );
    }
  }

  for (const par of [3, 4, 5] as const) {
    for (const holeCount of [1, 9] as const) {
      it(
        `generates a ${holeCount}-hole Par ${par} current Golf course`,
        () => {
          const seed = golfTimeoutSeed(2, par, holeCount);
          const identity: GolfCourseIdentity = {
            generatorVersion: 2,
            par,
            holeCount,
            seed,
            courseCode: `g2-p${par}-h${holeCount}:${seed}`,
          };
          const result = generateGolfCourse(identity);

          expect(result.ok).toBe(true);
          if (result.ok) {
            expect(result.value.holes).toHaveLength(holeCount);
          }
        },
        GOLF_CATASTROPHIC_TIMEOUT_MS,
      );
    }
  }

  it(
    "keeps the frozen g1 Golf generator inside the catastrophic timeout",
    () => {
      const seed = golfTimeoutSeed(1, 3, 1);
      const result = generateGolfCourse({
        generatorVersion: 1,
        par: 3,
        holeCount: 1,
        seed,
        courseCode: `g1-p3-h1:${seed}`,
      });

      expect(result.ok).toBe(true);
    },
    GOLF_CATASTROPHIC_TIMEOUT_MS,
  );
});

function golfTimeoutSeed(
  generatorVersion: 1 | 2,
  par: GolfPar,
  holeCount: 1 | 9,
): string {
  return `timeout-g${generatorVersion}-par-${par}-holes-${holeCount}`;
}
