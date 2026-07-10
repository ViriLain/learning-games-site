import { describe, expect, it } from "vitest";

import {
  KENKEN_PRESET_NAMES,
  KENKEN_PRESETS,
} from "../../lib/puzzles/kenken/config";
import { generateKenKen } from "../../lib/puzzles/kenken/generate";
import { createSeededRandom } from "../../lib/puzzles/random";
import {
  SYMBOL_GRID_PRESET_NAMES,
  SYMBOL_GRID_PRESETS,
} from "../../lib/puzzles/symbol-grid/config";
import { generateSymbolGrid } from "../../lib/puzzles/symbol-grid/generate";

const PUZZLE_COUNTS = [1, 4] as const;
const CATASTROPHIC_TIMEOUT_MS = 2_000;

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
});
