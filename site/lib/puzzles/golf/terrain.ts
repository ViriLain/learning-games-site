import type {
  GolfCoordinate,
  GolfDirection,
  GolfHoleLayout,
  GolfSlope,
  GolfTerrain,
  GolfTerrainPatch,
} from "./types";

const TERRAIN_PRECEDENCE: Readonly<Record<GolfTerrain, number>> = {
  rough: 0,
  fairway: 1,
  sand: 2,
  water: 3,
};

export const DIRECTION_DELTAS: Readonly<
  Record<GolfDirection, Readonly<GolfCoordinate>>
> = {
  N: { column: 0, row: 1 },
  NE: { column: 1, row: 1 },
  E: { column: 1, row: 0 },
  SE: { column: 1, row: -1 },
  S: { column: 0, row: -1 },
  SW: { column: -1, row: -1 },
  W: { column: -1, row: 0 },
  NW: { column: -1, row: 1 },
};

export const OPPOSITE_DIRECTIONS: Readonly<
  Record<GolfDirection, GolfDirection>
> = {
  N: "S",
  NE: "SW",
  E: "W",
  SE: "NW",
  S: "N",
  SW: "NE",
  W: "E",
  NW: "SE",
};

/** Steps `distance` grid points along `direction`; null when the result overflows. */
export function translate(
  from: GolfCoordinate,
  direction: GolfDirection,
  distance: number,
): GolfCoordinate | null {
  const delta = DIRECTION_DELTAS[direction];
  const column = from.column + delta.column * distance;
  const row = from.row + delta.row * distance;

  if (!Number.isSafeInteger(column) || !Number.isSafeInteger(row)) {
    return null;
  }

  return { column, row };
}

export function chebyshevDistance(
  first: GolfCoordinate,
  second: GolfCoordinate,
): number {
  return Math.max(
    Math.abs(first.column - second.column),
    Math.abs(first.row - second.row),
  );
}

export function coordinateKey(coordinate: GolfCoordinate): string {
  assertCoordinate(coordinate);
  return `${coordinate.column},${coordinate.row}`;
}

export function sameCoordinate(
  first: GolfCoordinate,
  second: GolfCoordinate,
): boolean {
  assertCoordinate(first);
  assertCoordinate(second);
  return coordinatesMatch(first, second);
}

export function isInBounds(
  layout: Pick<GolfHoleLayout, "width" | "height">,
  coordinate: GolfCoordinate,
): boolean {
  assertPositiveSafeInteger(layout.width, "Golf layout width");
  assertPositiveSafeInteger(layout.height, "Golf layout height");
  assertCoordinate(coordinate);

  return (
    coordinate.column >= 0 &&
    coordinate.column < layout.width &&
    coordinate.row >= 0 &&
    coordinate.row < layout.height
  );
}

export function pointInPatch(
  coordinate: GolfCoordinate,
  patch: GolfTerrainPatch,
): boolean {
  assertCoordinate(coordinate);
  assertCoordinate(patch.center);
  assertPositiveSafeInteger(patch.radiusColumns, "Golf patch column radius");
  assertPositiveSafeInteger(patch.radiusRows, "Golf patch row radius");

  const deltaColumn = safeSubtract(coordinate.column, patch.center.column);
  const deltaRow = safeSubtract(coordinate.row, patch.center.row);
  const columnRadiusSquared = safeMultiply(
    patch.radiusColumns,
    patch.radiusColumns,
  );
  const rowRadiusSquared = safeMultiply(patch.radiusRows, patch.radiusRows);
  const left = safeAdd(
    safeMultiply(safeMultiply(deltaColumn, deltaColumn), rowRadiusSquared),
    safeMultiply(safeMultiply(deltaRow, deltaRow), columnRadiusSquared),
  );
  const right = safeMultiply(columnRadiusSquared, rowRadiusSquared);

  return left <= right;
}

export function terrainAt(
  layout: GolfHoleLayout,
  coordinate: GolfCoordinate,
): GolfTerrain | "tee" {
  if (sameCoordinate(coordinate, layout.tee)) {
    return "tee";
  }

  return ordinaryTerrainAt(layout, coordinate);
}

/**
 * Terrain ignoring the tee's special starting state. Generation and validation
 * need the underlying surface; gameplay needs `terrainAt`.
 */
export function ordinaryTerrainAt(
  layout: Pick<GolfHoleLayout, "terrainPatches">,
  coordinate: GolfCoordinate,
): GolfTerrain {
  let terrain: GolfTerrain = "rough";
  for (const patch of layout.terrainPatches) {
    if (
      pointInPatch(coordinate, patch) &&
      TERRAIN_PRECEDENCE[patch.terrain] > TERRAIN_PRECEDENCE[terrain]
    ) {
      terrain = patch.terrain;
    }
  }

  return terrain;
}

export function treeAt(layout: GolfHoleLayout, coordinate: GolfCoordinate): boolean {
  assertCoordinate(coordinate);
  return layout.trees.some((tree) => {
    assertCoordinate(tree);
    return coordinatesMatch(tree, coordinate);
  });
}

export function slopeAt(
  layout: GolfHoleLayout,
  coordinate: GolfCoordinate,
): GolfSlope | undefined {
  assertCoordinate(coordinate);

  if (layout.slopeRegions !== undefined) {
    for (const region of layout.slopeRegions) {
      const cell = region.cells.find((candidate) => {
        assertCoordinate(candidate);
        return coordinatesMatch(candidate, coordinate);
      });
      if (cell !== undefined) {
        return { position: cell, direction: region.direction };
      }
    }
    return undefined;
  }

  return layout.slopes.find((slope) => {
    assertCoordinate(slope.position);
    return coordinatesMatch(slope.position, coordinate);
  });
}

export function formatGolfCoordinate(coordinate: GolfCoordinate): string {
  assertCoordinate(coordinate);
  if (coordinate.column < 0 || coordinate.row < 0) {
    throw new RangeError("Golf spreadsheet coordinates must be non-negative.");
  }

  const oneBasedColumn = safeAdd(coordinate.column, 1);
  return `${spreadsheetColumnName(oneBasedColumn)}${safeAdd(coordinate.row, 1)}`;
}

function spreadsheetColumnName(oneBasedColumn: number): string {
  let remaining = oneBasedColumn;
  let name = "";

  while (remaining > 0) {
    const remainder = (remaining - 1) % 26;
    name = String.fromCharCode(65 + remainder) + name;
    remaining = Math.floor((remaining - 1) / 26);
  }

  return name;
}

function assertCoordinate(coordinate: GolfCoordinate): void {
  assertSafeInteger(coordinate.column, "Golf coordinate column");
  assertSafeInteger(coordinate.row, "Golf coordinate row");
}

function coordinatesMatch(first: GolfCoordinate, second: GolfCoordinate): boolean {
  return first.column === second.column && first.row === second.row;
}

function assertPositiveSafeInteger(value: number, label: string): void {
  assertSafeInteger(value, label);
  if (value <= 0) {
    throw new RangeError(`${label} must be positive.`);
  }
}

function assertSafeInteger(value: number, label: string): void {
  if (!Number.isSafeInteger(value)) {
    throw new RangeError(`${label} must be a safe integer.`);
  }
}

function safeAdd(first: number, second: number): number {
  const result = first + second;
  assertSafeInteger(result, "Golf integer geometry result");
  return result;
}

function safeSubtract(first: number, second: number): number {
  const result = first - second;
  assertSafeInteger(result, "Golf integer geometry result");
  return result;
}

function safeMultiply(first: number, second: number): number {
  const result = first * second;
  assertSafeInteger(result, "Golf integer geometry result");
  return result;
}
