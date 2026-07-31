import type { SymbolGridGenerationSettings } from "./types";

export const SYMBOLS = [
  "★",
  "♦",
  "♠",
  "♣",
  "♥",
  "▲",
  "●",
  "■",
  "◆",
  "✦",
  "⊕",
  "⊗",
] as const;

export const SYMBOL_CSS_COLORS = [
  "#ffd700",
  "#dc3232",
  "#1e64c8",
  "#32b432",
  "#dc50b4",
  "#ff8c00",
  "#783cc8",
  "#00b4b4",
  "#b4783c",
  "#64c8ff",
  "#c8c832",
  "#a0a0a0",
] as const;

export const SYMBOL_GRID_PRESET_NAMES = [
  "Easy",
  "Medium",
  "Hard",
  "Expert",
] as const;

export type SymbolGridPresetName = (typeof SYMBOL_GRID_PRESET_NAMES)[number];

export interface SymbolGridPreset extends SymbolGridGenerationSettings {
  readonly name: SymbolGridPresetName;
}

export const SYMBOL_GRID_PRESETS = {
  Easy: {
    name: "Easy",
    gridSize: 3,
    numSymbols: 3,
    valueMin: 1,
    valueMax: 5,
    hintFraction: 1,
    distinctValues: true,
  },
  Medium: {
    name: "Medium",
    gridSize: 4,
    numSymbols: 4,
    valueMin: 1,
    valueMax: 10,
    hintFraction: 0.75,
    distinctValues: true,
  },
  Hard: {
    name: "Hard",
    gridSize: 5,
    numSymbols: 6,
    valueMin: 1,
    valueMax: 15,
    hintFraction: 0.6,
    distinctValues: false,
  },
  Expert: {
    name: "Expert",
    gridSize: 5,
    numSymbols: 7,
    valueMin: 1,
    valueMax: 20,
    hintFraction: 0,
    distinctValues: false,
  },
} as const satisfies Record<SymbolGridPresetName, SymbolGridPreset>;
