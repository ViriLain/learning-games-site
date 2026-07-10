export type KenKenCell = readonly [row: number, column: number];

export type KenKenArithmeticOperation = "+" | "-" | "×" | "÷";

export type KenKenCageOperation = KenKenArithmeticOperation | "";

export interface KenKenCage {
  readonly cells: readonly KenKenCell[];
  readonly target: number;
  readonly operation: KenKenCageOperation;
}

export interface KenKenPuzzle {
  readonly size: number;
  readonly solution: readonly (readonly number[])[];
  readonly cages: readonly KenKenCage[];
}

export interface KenKenGenerationSettings {
  readonly size: number;
  readonly maxCageSize: number;
  readonly allowedOperations: readonly KenKenArithmeticOperation[];
}
