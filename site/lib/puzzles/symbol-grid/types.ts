import type { Result } from "../result";

export type SymbolGridHintAxis = "row" | "col";

export interface SymbolGridHint {
  readonly axis: SymbolGridHintAxis;
  readonly index: number;
  readonly total: number;
}

export interface SymbolGridPuzzle {
  readonly grid: readonly (readonly number[])[];
  readonly symbolValues: readonly number[];
  readonly hints: readonly SymbolGridHint[];
  readonly numSymbols: number;
  readonly valueMin: number;
  readonly valueMax: number;
}

export interface SymbolGridGenerationSettings {
  readonly gridSize: number;
  readonly numSymbols: number;
  readonly valueMin: number;
  readonly valueMax: number;
  readonly hintFraction: number;
  readonly distinctValues: boolean;
}

export interface SymbolGridGenerationFailure {
  readonly code: "retry_exhausted";
  readonly attempts: number;
  readonly message: string;
}

export type SymbolGridGenerationResult = Result<
  SymbolGridPuzzle,
  SymbolGridGenerationFailure
>;
