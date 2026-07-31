import type { RandomSource } from "../random";

function validateSize(size: number) {
  if (!Number.isSafeInteger(size) || size < 2 || size > 9) {
    throw new RangeError("KenKen size must be a safe integer between 2 and 9.");
  }
}

/**
 * Builds a randomized cyclic (isotopic) Latin square by independently
 * permuting canonical rows, columns, and symbols. Broader Latin-square
 * isotopy classes are intentionally outside the generator contract.
 */
export function generateLatinSquare(
  size: number,
  random: RandomSource,
): readonly (readonly number[])[] {
  validateSize(size);

  const indexes = Array.from({ length: size }, (_, index) => index);
  const rows = random.shuffle(indexes);
  const columns = random.shuffle(indexes);
  const symbols = random.shuffle(indexes.map((index) => index + 1));

  return rows.map((row) =>
    columns.map((column) => symbols[(row + column) % size]),
  );
}
