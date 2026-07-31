import type {
  KenKenGenerationSettings,
} from "./types";

export const KENKEN_PRESET_NAMES = [
  "Easy",
  "Medium",
  "Hard",
  "Expert",
] as const;

export type KenKenPresetName = (typeof KENKEN_PRESET_NAMES)[number];

export interface KenKenPreset extends KenKenGenerationSettings {
  readonly name: KenKenPresetName;
}

export const KENKEN_PRESETS = {
  Easy: {
    name: "Easy",
    size: 3,
    maxCageSize: 2,
    allowedOperations: ["+"],
  },
  Medium: {
    name: "Medium",
    size: 4,
    maxCageSize: 3,
    allowedOperations: ["+", "-"],
  },
  Hard: {
    name: "Hard",
    size: 5,
    maxCageSize: 4,
    allowedOperations: ["+", "-", "×"],
  },
  Expert: {
    name: "Expert",
    size: 6,
    maxCageSize: 4,
    allowedOperations: ["+", "-", "×", "÷"],
  },
} as const satisfies Record<KenKenPresetName, KenKenPreset>;

export const KENKEN_PRESET_DESCRIPTIONS = {
  Easy: "3×3 grid, addition only, small cages",
  Medium: "4×4 grid, addition & subtraction",
  Hard: "5×5 grid, add/subtract/multiply, larger cages",
  Expert: "6×6 grid, all four operations",
} as const satisfies Record<KenKenPresetName, string>;
