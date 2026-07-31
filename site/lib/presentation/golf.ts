import {
  formatGolfCoordinate,
  sameCoordinate,
  terrainAt,
  translate,
} from "../puzzles/golf/terrain";
import {
  enumerateSpeedGolfStrokes,
  GOLF_DIRECTIONS,
} from "../puzzles/golf/rules";
import type {
  GolfClub,
  GolfCoordinate,
  GolfDirection,
  GolfHole,
  GolfSlopeRegion,
  GolfStroke,
  GolfTerrainPatch,
} from "../puzzles/golf/types";

export const GOLF_GRID_MARGIN = 24;
export const GOLF_GRID_STEP = 32;
/**
 * Grid points are a uniform lattice, so they render as one tiled pattern rather
 * than one circle per point. Offsetting the tile by half a step puts the
 * tile-centred dot on `GOLF_GRID_MARGIN + n * GOLF_GRID_STEP`, which is exactly
 * where `gridCoordinate` places everything else.
 */
export const GOLF_GRID_PATTERN_OFFSET = GOLF_GRID_MARGIN - GOLF_GRID_STEP / 2;
/** Hard cap for presentation work; generated Golf holes currently stay at or below 425. */
export const GOLF_MAX_GRID_POINTS = 10_000;
/** Generator maxima used to reject hostile or corrupted Worker payloads early. */
export const GOLF_MAX_TERRAIN_PATCHES = 7;
export const GOLF_MAX_TREES = 7;
/** Presentation fixtures exercise all eight directions; generated g1 holes use at most four. */
export const GOLF_MAX_POINT_SLOPES = 8;
export const GOLF_MAX_ROUTE_STROKES = 5;

const GOLF_MIN_SLOPE_REGIONS = 2;
const GOLF_MAX_SLOPE_REGIONS = 3;
const GOLF_MIN_SLOPE_REGION_CELLS = 6;
const GOLF_MAX_SLOPE_REGION_CELLS = 15;

const GOLF_CLUBS = ["driver", "iron", "putter"] as const;

const GOLF_TERRAIN_DRAW_ORDER: Readonly<
  Record<GolfTerrainPatch["terrain"], number>
> = {
  fairway: 0,
  sand: 1,
  water: 2,
};

const SLOPE_ROTATIONS: Readonly<Record<GolfDirection, number>> = {
  N: 0,
  NE: 45,
  E: 90,
  SE: 135,
  S: 180,
  SW: 225,
  W: 270,
  NW: 315,
};

export interface GolfViewBoxPresentation {
  readonly width: number;
  readonly height: number;
  readonly value: string;
}

export interface GolfPointPresentation {
  readonly key: string;
  readonly coordinateLabel: string;
  readonly x: number;
  readonly y: number;
}

export interface GolfTerrainPatchPresentation extends GolfPointPresentation {
  readonly terrain: GolfTerrainPatch["terrain"];
  readonly className: `golf-map__terrain--${GolfTerrainPatch["terrain"]}`;
  readonly radiusX: number;
  readonly radiusY: number;
}

export interface GolfSlopePresentation extends GolfPointPresentation {
  readonly direction: GolfDirection;
  readonly rotation: number;
}

export interface GolfSlopeRegionPresentation {
  readonly key: string;
  readonly direction: GolfDirection;
  readonly rotation: number;
  /** Exact active grid points; no geometry-derived membership is permitted. */
  readonly cells: readonly GolfPointPresentation[];
  readonly maskPath: string;
  /** Exposed tile edges only, so adjacent active cells have no internal border. */
  readonly perimeterPath: string;
  /** Always one of `cells`, selected nearest the region centroid. */
  readonly arrow: GolfPointPresentation;
}

export interface GolfCoordinateLabelPresentation {
  readonly key: string;
  readonly axis: "column" | "row";
  readonly text: string;
  readonly x: number;
  readonly y: number;
}

export interface GolfMarkerSizesPresentation {
  readonly gridDot: number;
  readonly slope: number;
  readonly tree: number;
  readonly tee: number;
  readonly hole: number;
}

export interface GolfRouteSegmentPresentation {
  readonly key: string;
  readonly strokeNumber: number;
  readonly start: GolfPointPresentation;
  readonly requested: GolfPointPresentation;
  readonly end: GolfPointPresentation;
  readonly points: readonly GolfPointPresentation[];
  readonly numberX: number;
  readonly numberY: number;
}

export interface GolfHolePresentation {
  readonly width: number;
  readonly height: number;
  readonly holeNumber: number;
  readonly par: GolfHole["par"];
  readonly title: string;
  readonly intro: string;
  readonly spatialSummary: string;
  readonly description: string;
  readonly viewBox: GolfViewBoxPresentation;
  readonly terrainPatches: readonly GolfTerrainPatchPresentation[];
  readonly tee: GolfPointPresentation;
  readonly hole: GolfPointPresentation;
  readonly trees: readonly GolfPointPresentation[];
  readonly slopes: readonly GolfSlopePresentation[];
  /** Present only for g2 layouts. G1 presentation objects omit this field. */
  readonly slopeRegions?: readonly GolfSlopeRegionPresentation[];
  readonly coordinateOriginLabel: string;
  readonly coordinateLabels: readonly GolfCoordinateLabelPresentation[];
  readonly markerSizes: GolfMarkerSizesPresentation;
  readonly routeSegments: readonly GolfRouteSegmentPresentation[];
}

export interface GolfStrokePresentation {
  readonly key: string;
  readonly strokeNumber: number;
  readonly club: GolfClub;
  readonly direction: GolfDirection;
  readonly requestedDistance: number;
  readonly requestedDistanceLabel: string;
  readonly requestedLanding: GolfCoordinate;
  readonly requestedLandingLabel: string;
  readonly resolvedLanding: GolfCoordinate;
  readonly resolvedLandingLabel: string;
  readonly slopeRoll: GolfDirection | null;
  /** Present only when chained g2 slope flow fired. */
  readonly slopeRolls?: readonly GolfDirection[];
  readonly overshoot: boolean;
  readonly completesHole: boolean;
  readonly description: string;
}

/**
 * Every coordinate in the description and the answer key is meaningless without
 * this, so it is part of the announced description rather than decoration on
 * the label layer.
 */
const GOLF_COORDINATE_ORIGIN_LABEL =
  "Grid coordinates; A1 is bottom left. Column letters increase east (right) " +
  "and row numbers increase north (up).";

const GOLF_MARKER_SIZES: GolfMarkerSizesPresentation = Object.freeze({
  gridDot: 2,
  slope: 6,
  tree: 13,
  tee: 8,
  hole: 7,
});

export function buildGolfHolePresentation(
  hole: GolfHole,
  route: readonly GolfStroke[] = [],
): GolfHolePresentation {
  validateHole(hole);

  const viewBoxWidth = gridExtent(hole.width);
  const viewBoxHeight = gridExtent(hole.height);
  const point = (coordinate: GolfCoordinate) =>
    mapPoint(hole.height, coordinate);

  const terrainPatches = hole.terrainPatches
    .map((patch, index) => ({ patch, index }))
    .sort(
      (first, second) =>
        GOLF_TERRAIN_DRAW_ORDER[first.patch.terrain] -
          GOLF_TERRAIN_DRAW_ORDER[second.patch.terrain] ||
        first.index - second.index,
    )
    .map(({ patch, index }) => {
      const coordinateLabel = formatGolfCoordinate(patch.center);
      return {
        key: `terrain-${index}-${patch.terrain}-${coordinateLabel}`,
        terrain: patch.terrain,
        className: `golf-map__terrain--${patch.terrain}` as const,
        ...point(patch.center),
        radiusX: scaledRadius(patch.radiusColumns),
        radiusY: scaledRadius(patch.radiusRows),
      };
    });

  const tee = keyedPoint("tee", hole.height, hole.tee);
  const target = keyedPoint("hole", hole.height, hole.hole);
  const trees = hole.trees.map((tree, index) =>
    keyedPoint(`tree-${index}`, hole.height, tree),
  );
  const pointSlopes = hole.slopes ?? [];
  const slopes = pointSlopes.map((slope, index) => {
    const mapped = keyedPoint(`slope-${index}`, hole.height, slope.position);
    return {
      ...mapped,
      key: `${mapped.key}-${slope.direction}`,
      direction: slope.direction,
      rotation: SLOPE_ROTATIONS[slope.direction],
    };
  });
  const slopeRegions =
    hole.slopeRegions === undefined
      ? undefined
      : hole.slopeRegions.map((region, index) =>
          buildSlopeRegionPresentation(hole.height, region, index),
        );
  const slopeFeatureCount =
    slopeRegions === undefined
      ? countLabel(pointSlopes.length, "slope")
      : countLabel(slopeRegions.length, "slope region");
  const intro = `Hole ${hole.holeNumber}, Par ${hole.par}. ${hole.width} by ${
    hole.height
  } grid. Tee at ${tee.coordinateLabel}. Hole at ${
    target.coordinateLabel
  }. ${countLabel(hole.trees.length, "tree")}. ${slopeFeatureCount}.`;
  const spatialSummary = buildSpatialSummary(hole);
  const coordinateLabels = buildCoordinateLabels(
    hole.width,
    hole.height,
  );
  const routeSegments = buildRouteSegments(hole, tee, route);

  return {
    width: hole.width,
    height: hole.height,
    holeNumber: hole.holeNumber,
    par: hole.par,
    title: `Hole ${hole.holeNumber}, Par ${hole.par}`,
    intro,
    spatialSummary,
    description: `${intro} ${GOLF_COORDINATE_ORIGIN_LABEL} ${spatialSummary}`,
    viewBox: {
      width: viewBoxWidth,
      height: viewBoxHeight,
      value: `0 0 ${viewBoxWidth} ${viewBoxHeight}`,
    },
    terrainPatches,
    tee,
    hole: target,
    trees,
    slopes,
    ...(slopeRegions === undefined ? {} : { slopeRegions }),
    coordinateOriginLabel: GOLF_COORDINATE_ORIGIN_LABEL,
    coordinateLabels,
    markerSizes: GOLF_MARKER_SIZES,
    routeSegments,
  };
}

export function buildGolfRoutePresentation(
  strokes: readonly GolfStroke[],
): readonly GolfStrokePresentation[] {
  if (!Array.isArray(strokes)) {
    throw new TypeError("Golf route must be an array.");
  }
  if (strokes.length > GOLF_MAX_ROUTE_STROKES) {
    throw new RangeError(
      `Golf routes cannot contain more than ${GOLF_MAX_ROUTE_STROKES} strokes.`,
    );
  }
  requireDenseArray(strokes, "Golf route");

  return strokes.map((stroke, index) => {
    validateStroke(stroke, index);

    const strokeNumber = index + 1;
    const requestedLanding = copyCoordinate(stroke.requestedLanding);
    const resolvedLanding = copyCoordinate(stroke.resolvedLanding);
    const requestedLandingLabel = formatRouteCoordinate(requestedLanding);
    const resolvedLandingLabel = formatRouteCoordinate(resolvedLanding);
    const requestedDistanceLabel = countLabel(
      stroke.requestedDistance,
      "space",
    );
    const slopeEffect =
      stroke.slopeRolls === undefined
        ? stroke.slopeRoll === null
          ? null
          : `slope roll ${stroke.slopeRoll}`
        : `slope flow ${stroke.slopeRolls.join(" → ")}`;
    const effects = [
      slopeEffect,
      stroke.overshoot ? "overshoot" : null,
      `final ${resolvedLandingLabel}`,
    ].filter((part): part is string => part !== null);

    return {
      key: `stroke-${strokeNumber}`,
      strokeNumber,
      club: stroke.club,
      direction: stroke.direction,
      requestedDistance: stroke.requestedDistance,
      requestedDistanceLabel,
      requestedLanding,
      requestedLandingLabel,
      resolvedLanding,
      resolvedLandingLabel,
      slopeRoll: stroke.slopeRoll,
      ...(stroke.slopeRolls === undefined
        ? {}
        : { slopeRolls: [...stroke.slopeRolls] }),
      overshoot: stroke.overshoot,
      completesHole: stroke.completesHole,
      description: `Stroke ${strokeNumber}: ${stroke.club} ${
        stroke.direction
      }, ${requestedDistanceLabel} to ${requestedLandingLabel}; ${effects.join(
        "; ",
      )}.`,
    };
  });
}

function validateHole(hole: GolfHole): void {
  if (hole === null || typeof hole !== "object") {
    throw new TypeError("Golf hole must be an object.");
  }
  requirePositiveSafeInteger(hole.width, "Golf hole width");
  requirePositiveSafeInteger(hole.height, "Golf hole height");
  requireGridPointCount(hole.width, hole.height);
  requirePositiveSafeInteger(hole.holeNumber, "Golf hole number");
  if (hole.par !== 3 && hole.par !== 4 && hole.par !== 5) {
    throw new RangeError("Golf hole par must be 3, 4, or 5.");
  }

  requirePointInBounds(hole, hole.tee, "Golf tee");
  requirePointInBounds(hole, hole.hole, "Golf hole");

  if (!Array.isArray(hole.terrainPatches)) {
    throw new TypeError("Golf terrain patches must be an array.");
  }
  if (hole.terrainPatches.length > GOLF_MAX_TERRAIN_PATCHES) {
    throw new RangeError(
      `Golf holes cannot contain more than ${GOLF_MAX_TERRAIN_PATCHES} terrain patches.`,
    );
  }
  requireDenseArray(hole.terrainPatches, "Golf terrain patches");
  for (const [index, patch] of hole.terrainPatches.entries()) {
    if (patch === null || typeof patch !== "object") {
      throw new TypeError(`Golf terrain patch ${index} must be an object.`);
    }
    if (
      patch.terrain !== "fairway" &&
      patch.terrain !== "sand" &&
      patch.terrain !== "water"
    ) {
      throw new TypeError(`Golf terrain patch ${index} has invalid terrain.`);
    }
    requirePointInBounds(
      hole,
      patch.center,
      `Golf terrain patch ${index} center`,
    );
    requirePositiveSafeInteger(
      patch.radiusColumns,
      `Golf terrain patch ${index} column radius`,
    );
    requirePositiveSafeInteger(
      patch.radiusRows,
      `Golf terrain patch ${index} row radius`,
    );
    if (patch.radiusColumns > hole.width || patch.radiusRows > hole.height) {
      throw new RangeError(
        `Golf terrain patch ${index} radii must fit inside the grid dimensions.`,
      );
    }
  }

  if (!Array.isArray(hole.trees)) {
    throw new TypeError("Golf trees must be an array.");
  }
  if (hole.trees.length > GOLF_MAX_TREES) {
    throw new RangeError(
      `Golf holes cannot contain more than ${GOLF_MAX_TREES} trees.`,
    );
  }
  requireDenseArray(hole.trees, "Golf trees");
  for (const [index, tree] of hole.trees.entries()) {
    requirePointInBounds(hole, tree, `Golf tree ${index}`);
  }

  const hasPointSlopes = Object.prototype.hasOwnProperty.call(hole, "slopes");
  const hasSlopeRegions = Object.prototype.hasOwnProperty.call(
    hole,
    "slopeRegions",
  );
  if (hasPointSlopes === hasSlopeRegions) {
    throw new TypeError(
      "Golf hole must contain exactly one slope layout: slopes or slopeRegions.",
    );
  }

  if (hasPointSlopes) {
    if (!Array.isArray(hole.slopes)) {
      throw new TypeError("Golf slopes must be an array.");
    }
    if (hole.slopes.length > GOLF_MAX_POINT_SLOPES) {
      throw new RangeError(
        `Golf holes cannot contain more than ${GOLF_MAX_POINT_SLOPES} point slopes.`,
      );
    }
    requireDenseArray(hole.slopes, "Golf slopes");
    for (const [index, slope] of hole.slopes.entries()) {
      if (slope === null || typeof slope !== "object") {
        throw new TypeError(`Golf slope ${index} must be an object.`);
      }
      requirePointInBounds(hole, slope.position, `Golf slope ${index}`);
      if (!isGolfDirection(slope.direction)) {
        throw new TypeError(`Golf slope ${index} has an invalid direction.`);
      }
    }
    return;
  }

  if (!Array.isArray(hole.slopeRegions)) {
    throw new TypeError("Golf slope regions must be an array.");
  }
  if (
    hole.slopeRegions.length < GOLF_MIN_SLOPE_REGIONS ||
    hole.slopeRegions.length > GOLF_MAX_SLOPE_REGIONS
  ) {
    throw new RangeError(
      `Golf holes must contain ${GOLF_MIN_SLOPE_REGIONS} to ${GOLF_MAX_SLOPE_REGIONS} slope regions.`,
    );
  }
  requireDenseArray(hole.slopeRegions, "Golf slope regions");
  const occupiedCells = new Set<string>();
  for (const [index, region] of hole.slopeRegions.entries()) {
    validateSlopeRegion(hole, region, index, occupiedCells);
  }
}

function validateStroke(stroke: GolfStroke, index: number): void {
  if (stroke === null || typeof stroke !== "object") {
    throw new TypeError(`Golf stroke ${index} must be an object.`);
  }
  if (!GOLF_CLUBS.includes(stroke.club)) {
    throw new TypeError(`Golf stroke ${index} has an invalid club.`);
  }
  if (!isGolfDirection(stroke.direction)) {
    throw new TypeError(`Golf stroke ${index} has an invalid direction.`);
  }
  requireSafeInteger(
    stroke.requestedDistance,
    `Golf stroke ${index} requested distance`,
  );
  if (stroke.requestedDistance < 0) {
    throw new RangeError(
      `Golf stroke ${index} requested distance cannot be negative.`,
    );
  }
  requireCoordinate(
    stroke.requestedLanding,
    `Golf stroke ${index} requested landing`,
  );
  requireNonNegativeCoordinate(
    stroke.resolvedLanding,
    `Golf stroke ${index} resolved landing`,
  );
  if (stroke.slopeRoll !== null && !isGolfDirection(stroke.slopeRoll)) {
    throw new TypeError(`Golf stroke ${index} has an invalid slope roll.`);
  }
  if (Object.prototype.hasOwnProperty.call(stroke, "slopeRolls")) {
    if (!Array.isArray(stroke.slopeRolls)) {
      throw new TypeError(
        `Golf stroke ${index} slope rolls must be an array when present.`,
      );
    }
    if (stroke.slopeRolls.length < 1 || stroke.slopeRolls.length > 3) {
      throw new RangeError(
        `Golf stroke ${index} slope rolls must contain 1 to 3 directions.`,
      );
    }
    requireDenseArray(stroke.slopeRolls, `Golf stroke ${index} slope rolls`);
    for (const direction of stroke.slopeRolls) {
      if (!isGolfDirection(direction)) {
        throw new TypeError(
          `Golf stroke ${index} slope rolls contain an invalid direction.`,
        );
      }
    }
    if (stroke.slopeRoll !== stroke.slopeRolls[0]) {
      throw new RangeError(
        `Golf stroke ${index} slope roll must match the first chained direction.`,
      );
    }
  }
  if (typeof stroke.overshoot !== "boolean") {
    throw new TypeError(`Golf stroke ${index} overshoot must be boolean.`);
  }
  if (typeof stroke.completesHole !== "boolean") {
    throw new TypeError(`Golf stroke ${index} completion must be boolean.`);
  }
}

function validateSlopeRegion(
  hole: GolfHole,
  region: GolfSlopeRegion,
  index: number,
  occupiedCells: Set<string>,
): void {
  if (region === null || typeof region !== "object") {
    throw new TypeError(`Golf slope region ${index} must be an object.`);
  }
  if (!isGolfDirection(region.direction)) {
    throw new TypeError(
      `Golf slope region ${index} has an invalid direction.`,
    );
  }
  if (!Array.isArray(region.cells)) {
    throw new TypeError(`Golf slope region ${index} cells must be an array.`);
  }
  if (
    region.cells.length < GOLF_MIN_SLOPE_REGION_CELLS ||
    region.cells.length > GOLF_MAX_SLOPE_REGION_CELLS
  ) {
    throw new RangeError(
      `Golf slope region ${index} must contain ${GOLF_MIN_SLOPE_REGION_CELLS} to ${GOLF_MAX_SLOPE_REGION_CELLS} cells.`,
    );
  }
  requireDenseArray(region.cells, `Golf slope region ${index} cells`);

  const regionCells = new Set<string>();
  for (const [cellIndex, cell] of region.cells.entries()) {
    requirePointInBounds(
      hole,
      cell,
      `Golf slope region ${index} cell ${cellIndex}`,
    );
    const key = coordinateKey(cell);
    if (regionCells.has(key)) {
      throw new RangeError(
        `Golf slope region ${index} cannot contain duplicate cells.`,
      );
    }
    if (occupiedCells.has(key)) {
      throw new RangeError("Golf slope regions cannot overlap.");
    }
    regionCells.add(key);
    occupiedCells.add(key);
  }

  const connected = new Set<string>();
  const pending = [region.cells[0]];
  while (pending.length > 0) {
    const cell = pending.pop();
    if (cell === undefined) {
      break;
    }
    const key = coordinateKey(cell);
    if (connected.has(key)) {
      continue;
    }
    connected.add(key);
    for (const neighbor of orthogonalNeighbors(cell)) {
      const neighborKey = coordinateKey(neighbor);
      if (regionCells.has(neighborKey) && !connected.has(neighborKey)) {
        pending.push(neighbor);
      }
    }
  }
  if (connected.size !== region.cells.length) {
    throw new RangeError(
      `Golf slope region ${index} cells must be orthogonally connected.`,
    );
  }
  if (!hasOccupiedTwoByTwoBlock(regionCells)) {
    throw new RangeError(
      `Golf slope region ${index} must contain an occupied 2 by 2 block.`,
    );
  }
}

function hasOccupiedTwoByTwoBlock(cells: ReadonlySet<string>): boolean {
  for (const key of cells) {
    const [columnText, rowText] = key.split(",");
    const column = Number(columnText);
    const row = Number(rowText);
    if (
      cells.has(`${column + 1},${row}`) &&
      cells.has(`${column},${row + 1}`) &&
      cells.has(`${column + 1},${row + 1}`)
    ) {
      return true;
    }
  }
  return false;
}

function buildSlopeRegionPresentation(
  gridHeight: number,
  region: GolfSlopeRegion,
  index: number,
): GolfSlopeRegionPresentation {
  const coordinates = [...region.cells].sort(compareCoordinates);
  const cells = coordinates.map((cell) =>
    keyedPoint(`slope-region-${index}-cell`, gridHeight, cell),
  );
  const arrowCoordinate = nearestRegionCellToCentroid(coordinates);

  return {
    key: `slope-region-${index}-${region.direction}`,
    direction: region.direction,
    rotation: SLOPE_ROTATIONS[region.direction],
    cells,
    maskPath: buildSlopeRegionMaskPath(cells),
    perimeterPath: buildSlopeRegionPerimeterPath(
      gridHeight,
      coordinates,
    ),
    arrow: keyedPoint(
      `slope-region-${index}-arrow`,
      gridHeight,
      arrowCoordinate,
    ),
  };
}

function buildSlopeRegionMaskPath(
  cells: readonly GolfPointPresentation[],
): string {
  const halfStep = GOLF_GRID_STEP / 2;
  return cells
    .map(
      ({ x, y }) =>
        `M ${x - halfStep} ${y - halfStep} H ${x + halfStep} V ${
          y + halfStep
        } H ${x - halfStep} Z`,
    )
    .join(" ");
}

function buildSlopeRegionPerimeterPath(
  gridHeight: number,
  cells: readonly GolfCoordinate[],
): string {
  const halfStep = GOLF_GRID_STEP / 2;
  const cellKeys = new Set(cells.map(coordinateKey));
  const edges: string[] = [];

  for (const cell of cells) {
    const { x, y } = mapPoint(gridHeight, cell);
    if (!cellKeys.has(coordinateKey({ column: cell.column, row: cell.row + 1 }))) {
      edges.push(`M ${x - halfStep} ${y - halfStep} H ${x + halfStep}`);
    }
    if (!cellKeys.has(coordinateKey({ column: cell.column + 1, row: cell.row }))) {
      edges.push(`M ${x + halfStep} ${y - halfStep} V ${y + halfStep}`);
    }
    if (!cellKeys.has(coordinateKey({ column: cell.column, row: cell.row - 1 }))) {
      edges.push(`M ${x + halfStep} ${y + halfStep} H ${x - halfStep}`);
    }
    if (!cellKeys.has(coordinateKey({ column: cell.column - 1, row: cell.row }))) {
      edges.push(`M ${x - halfStep} ${y + halfStep} V ${y - halfStep}`);
    }
  }

  return edges.join(" ");
}

function nearestRegionCellToCentroid(
  cells: readonly GolfCoordinate[],
): GolfCoordinate {
  const centroid = cells.reduce(
    (sum, cell) => ({
      column: sum.column + cell.column / cells.length,
      row: sum.row + cell.row / cells.length,
    }),
    { column: 0, row: 0 },
  );

  return cells.reduce((nearest, cell) => {
    const cellDistance = squaredDistance(cell, centroid);
    const nearestDistance = squaredDistance(nearest, centroid);
    return cellDistance < nearestDistance ? cell : nearest;
  });
}

function squaredDistance(
  first: GolfCoordinate,
  second: GolfCoordinate,
): number {
  return (
    (first.column - second.column) ** 2 + (first.row - second.row) ** 2
  );
}

function compareCoordinates(
  first: GolfCoordinate,
  second: GolfCoordinate,
): number {
  return first.row - second.row || first.column - second.column;
}

function coordinateKey(coordinate: GolfCoordinate): string {
  return `${coordinate.column},${coordinate.row}`;
}

function orthogonalNeighbors(
  coordinate: GolfCoordinate,
): readonly GolfCoordinate[] {
  return [
    { column: coordinate.column, row: coordinate.row + 1 },
    { column: coordinate.column + 1, row: coordinate.row },
    { column: coordinate.column, row: coordinate.row - 1 },
    { column: coordinate.column - 1, row: coordinate.row },
  ];
}

function mapPoint(
  gridHeight: number,
  coordinate: GolfCoordinate,
): Omit<GolfPointPresentation, "key"> {
  return {
    coordinateLabel: formatGolfCoordinate(coordinate),
    x: gridCoordinate(coordinate.column),
    y: gridCoordinate(gridHeight - 1 - coordinate.row),
  };
}

function keyedPoint(
  keyPrefix: string,
  gridHeight: number,
  coordinate: GolfCoordinate,
): GolfPointPresentation {
  const mapped = mapPoint(gridHeight, coordinate);
  return {
    key: `${keyPrefix}-${mapped.coordinateLabel}`,
    ...mapped,
  };
}

function buildCoordinateLabels(
  width: number,
  height: number,
): readonly GolfCoordinateLabelPresentation[] {
  const columnLabels = sparseIndices(width).map((column) => {
    const coordinateLabel = formatGolfCoordinate({ column, row: 0 });
    return {
      key: `column-label-${coordinateLabel.replace(/\d+$/, "")}`,
      axis: "column" as const,
      text: coordinateLabel.replace(/\d+$/, ""),
      x: gridCoordinate(column),
      y: gridExtent(height) - 6,
    };
  });
  const rowLabels = sparseIndices(height).map((row) => ({
    key: `row-label-${row + 1}`,
    axis: "row" as const,
    text: String(row + 1),
    x: Math.max(8, GOLF_GRID_MARGIN - 12),
    y: gridCoordinate(height - 1 - row),
  }));

  return [...columnLabels, ...rowLabels];
}

function sparseIndices(pointCount: number): readonly number[] {
  const maximumLabels = 6;
  if (pointCount <= maximumLabels) {
    return Array.from({ length: pointCount }, (_, index) => index);
  }

  const interval = Math.ceil((pointCount - 1) / (maximumLabels - 1));
  const indices = Array.from(
    { length: Math.ceil(pointCount / interval) },
    (_, index) => index * interval,
  ).filter((index) => index < pointCount);
  if (indices.at(-1) !== pointCount - 1) {
    indices.push(pointCount - 1);
  }
  return indices;
}

function buildRouteSegments(
  hole: GolfHole,
  tee: GolfPointPresentation,
  route: readonly GolfStroke[],
): readonly GolfRouteSegmentPresentation[] {
  if (!Array.isArray(route)) {
    throw new TypeError("Golf route must be an array.");
  }
  if (route.length > hole.par) {
    throw new RangeError(
      `Golf route cannot exceed hole par (${hole.par} strokes).`,
    );
  }

  const strokes = buildGolfRoutePresentation(route);
  let start = tee;
  let startCoordinate = hole.tee;

  return strokes.map((stroke) => {
    requirePointInBounds(
      hole,
      stroke.resolvedLanding,
      `Golf route stroke ${stroke.strokeNumber} resolved landing`,
    );
    const legalStroke = enumerateSpeedGolfStrokes(hole, startCoordinate).find(
      (candidate) =>
        strokesMatch(candidate, route[stroke.strokeNumber - 1]),
    );
    if (legalStroke === undefined) {
      throw new RangeError(
        `Golf route stroke ${stroke.strokeNumber} is not legal from ${formatGolfCoordinate(
          startCoordinate,
        )}.`,
      );
    }

    const requested = keyedRoutePoint(
      `route-requested-${stroke.strokeNumber}`,
      hole.height,
      stroke.requestedLanding,
      stroke.requestedLanding.column < 0 ||
        stroke.requestedLanding.row < 0
        ? `one space beyond ${formatGolfCoordinate(hole.hole)}`
        : undefined,
    );
    const end = keyedRoutePoint(
      `route-end-${stroke.strokeNumber}`,
      hole.height,
      stroke.resolvedLanding,
    );
    const points = buildRoutePoints(hole, start, requested, end, stroke);
    const segment = {
      key: `route-segment-${stroke.strokeNumber}`,
      strokeNumber: stroke.strokeNumber,
      start,
      requested,
      end,
      points,
      ...routeNumberAnchor(points, end, stroke.completesHole),
    };
    start = end;
    startCoordinate = legalStroke.resolvedLanding;
    return segment;
  });
}

function buildRoutePoints(
  hole: GolfHole,
  start: GolfPointPresentation,
  requested: GolfPointPresentation,
  end: GolfPointPresentation,
  stroke: GolfStrokePresentation,
): readonly GolfPointPresentation[] {
  if (stroke.slopeRolls === undefined) {
    return stroke.slopeRoll === null
      ? [start, requested]
      : [start, requested, end];
  }

  const forcedLandings: GolfPointPresentation[] = [];
  let current = stroke.requestedLanding;
  for (const [index, direction] of stroke.slopeRolls.entries()) {
    const landing = translate(current, direction, 1);
    if (landing === null) {
      throw new RangeError(
        `Golf route stroke ${stroke.strokeNumber} slope flow is too large to render.`,
      );
    }
    requirePointInBounds(
      hole,
      landing,
      `Golf route stroke ${stroke.strokeNumber} forced landing ${index + 1}`,
    );
    forcedLandings.push(
      index === stroke.slopeRolls.length - 1
        ? end
        : keyedRoutePoint(
            `route-forced-${stroke.strokeNumber}-${index + 1}`,
            hole.height,
            landing,
          ),
    );
    current = landing;
  }

  if (!sameCoordinate(current, stroke.resolvedLanding)) {
    throw new RangeError(
      `Golf route stroke ${stroke.strokeNumber} slope flow must end at its resolved landing.`,
    );
  }
  return [start, requested, ...forcedLandings];
}

/**
 * A completing stroke resolves onto the hole, so its number would print on top
 * of the filled cup marker. Nudge that one number half a grid step
 * perpendicular to the leg that arrives at it; every other number stays on its
 * landing point.
 */
function routeNumberAnchor(
  points: readonly GolfPointPresentation[],
  end: GolfPointPresentation,
  completesHole: boolean,
): { readonly numberX: number; readonly numberY: number } {
  const onLanding = { numberX: end.x, numberY: end.y };
  if (!completesHole) {
    return onLanding;
  }

  const from = points.at(-2);
  const to = points.at(-1);
  if (from === undefined || to === undefined) {
    return onLanding;
  }

  const deltaX = to.x - from.x;
  const deltaY = to.y - from.y;
  const length = Math.hypot(deltaX, deltaY);
  if (length === 0) {
    return onLanding;
  }

  const offset = GOLF_GRID_STEP / 2;
  return {
    numberX: Math.round(end.x - (deltaY / length) * offset),
    numberY: Math.round(end.y + (deltaX / length) * offset),
  };
}

function strokesMatch(first: GolfStroke, second: GolfStroke): boolean {
  return (
    first.club === second.club &&
    first.direction === second.direction &&
    first.requestedDistance === second.requestedDistance &&
    sameCoordinate(first.requestedLanding, second.requestedLanding) &&
    sameCoordinate(first.resolvedLanding, second.resolvedLanding) &&
    first.slopeRoll === second.slopeRoll &&
    optionalDirectionsMatch(first.slopeRolls, second.slopeRolls) &&
    first.overshoot === second.overshoot &&
    first.completesHole === second.completesHole
  );
}

function optionalDirectionsMatch(
  first: readonly GolfDirection[] | undefined,
  second: readonly GolfDirection[] | undefined,
): boolean {
  if (first === undefined || second === undefined) {
    return first === second;
  }
  return (
    first.length === second.length &&
    first.every((direction, index) => direction === second[index])
  );
}

function keyedRoutePoint(
  keyPrefix: string,
  gridHeight: number,
  coordinate: GolfCoordinate,
  coordinateLabel = formatRouteCoordinate(coordinate),
): GolfPointPresentation {
  return {
    key: `${keyPrefix}-${coordinateLabel}`,
    coordinateLabel,
    x: gridCoordinate(coordinate.column),
    y: gridCoordinate(gridHeight - 1 - coordinate.row),
  };
}

function formatRouteCoordinate(coordinate: GolfCoordinate): string {
  if (
    coordinate.column < 0 ||
    coordinate.row < 0 ||
    coordinate.column === Number.MAX_SAFE_INTEGER ||
    coordinate.row === Number.MAX_SAFE_INTEGER
  ) {
    return `off-grid (${coordinate.column}, ${coordinate.row})`;
  }
  return formatGolfCoordinate(coordinate);
}

function copyCoordinate(coordinate: GolfCoordinate): GolfCoordinate {
  return { column: coordinate.column, row: coordinate.row };
}

function buildSpatialSummary(hole: GolfHole): string {
  const terrainCoordinates = {
    fairway: [] as string[],
    sand: [] as string[],
    water: [] as string[],
  };

  // Accessible terrain follows gameplay precedence, independently of draw order.
  for (let row = 0; row < hole.height; row += 1) {
    for (let column = 0; column < hole.width; column += 1) {
      const coordinate = { column, row };
      const terrain = terrainAt(hole, coordinate);
      if (
        terrain === "fairway" ||
        terrain === "sand" ||
        terrain === "water"
      ) {
        terrainCoordinates[terrain].push(formatGolfCoordinate(coordinate));
      }
    }
  }

  const trees = formatCoordinateList(
    hole.trees.map((tree) => formatGolfCoordinate(tree)),
  );
  const slopeSummary =
    hole.slopeRegions === undefined
      ? `Slopes: ${formatCoordinateList(
          hole.slopes.map(
            (slope) =>
              `${formatGolfCoordinate(slope.position)} ${slope.direction}`,
          ),
        )}.`
      : `Slope regions: ${formatSlopeRegionSummary(hole.slopeRegions)}.`;

  return `Terrain: fairway ${formatCoordinateList(
    terrainCoordinates.fairway,
  )}; sand ${formatCoordinateList(
    terrainCoordinates.sand,
  )}; water ${formatCoordinateList(
    terrainCoordinates.water,
  )}. Rough is every remaining unlisted grid point. Trees: ${trees}. ${slopeSummary}`;
}

function formatSlopeRegionSummary(
  regions: readonly GolfSlopeRegion[],
): string {
  if (regions.length === 0) {
    return "none";
  }

  return regions
    .map(
      (region, index) =>
        `region ${index + 1} ${region.direction}: ${formatCoordinateRuns(
          region.cells,
        )}`,
    )
    .join("; ");
}

function formatCoordinateRuns(cells: readonly GolfCoordinate[]): string {
  const rows = new Map<number, number[]>();
  for (const cell of cells) {
    const columns = rows.get(cell.row);
    if (columns === undefined) {
      rows.set(cell.row, [cell.column]);
    } else {
      columns.push(cell.column);
    }
  }

  const runs: string[] = [];
  for (const [row, unsortedColumns] of [...rows.entries()].sort(
    ([firstRow], [secondRow]) => firstRow - secondRow,
  )) {
    const columns = [...unsortedColumns].sort((first, second) => first - second);
    let runStart = columns[0]!;
    let runEnd = columns[0]!;
    for (let index = 1; index < columns.length; index += 1) {
      const column = columns[index]!;
      if (column === runEnd + 1) {
        runEnd = column;
        continue;
      }
      const startLabel = formatGolfCoordinate({ column: runStart, row });
      const endLabel = formatGolfCoordinate({ column: runEnd, row });
      runs.push(runStart === runEnd ? startLabel : `${startLabel}–${endLabel}`);
      runStart = column;
      runEnd = column;
    }
    const startLabel = formatGolfCoordinate({ column: runStart, row });
    const endLabel = formatGolfCoordinate({ column: runEnd, row });
    runs.push(runStart === runEnd ? startLabel : `${startLabel}–${endLabel}`);
  }
  return runs.join(", ");
}

function formatCoordinateList(coordinates: readonly string[]): string {
  return coordinates.length === 0 ? "none" : coordinates.join(", ");
}

function countLabel(count: number, singular: string): string {
  return `${count} ${singular}${count === 1 ? "" : "s"}`;
}

function isGolfDirection(value: unknown): value is GolfDirection {
  return (
    typeof value === "string" &&
    (GOLF_DIRECTIONS as readonly string[]).includes(value)
  );
}

function requirePointInBounds(
  dimensions: Pick<GolfHole, "width" | "height">,
  coordinate: GolfCoordinate,
  name: string,
): void {
  requireNonNegativeCoordinate(coordinate, name);
  if (
    coordinate.column >= dimensions.width ||
    coordinate.row >= dimensions.height
  ) {
    throw new RangeError(`${name} must be inside the grid.`);
  }
}

function requireNonNegativeCoordinate(
  coordinate: GolfCoordinate,
  name: string,
): void {
  requireCoordinate(coordinate, name);
  if (coordinate.column < 0 || coordinate.row < 0) {
    throw new RangeError(`${name} must be non-negative.`);
  }
}

function requireCoordinate(
  coordinate: GolfCoordinate,
  name: string,
): void {
  if (coordinate === null || typeof coordinate !== "object") {
    throw new TypeError(`${name} must be a coordinate.`);
  }
  requireSafeInteger(coordinate.column, `${name} column`);
  requireSafeInteger(coordinate.row, `${name} row`);
}

function requireDenseArray(value: readonly unknown[], name: string): void {
  for (let index = 0; index < value.length; index += 1) {
    if (!(index in value)) {
      throw new TypeError(`${name} must be a dense array.`);
    }
  }
}

function requirePositiveSafeInteger(value: unknown, name: string): void {
  requireSafeInteger(value, name);
  if (value <= 0) {
    throw new RangeError(`${name} must be positive.`);
  }
}

function requireSafeInteger(
  value: unknown,
  name: string,
): asserts value is number {
  if (typeof value !== "number" || !Number.isSafeInteger(value)) {
    throw new TypeError(`${name} must be a safe integer.`);
  }
}

function requireGridPointCount(width: number, height: number): number {
  const pointCount = width * height;
  if (!Number.isSafeInteger(pointCount)) {
    throw new RangeError("Golf grid point count must be a safe integer.");
  }
  if (pointCount > GOLF_MAX_GRID_POINTS) {
    throw new RangeError(
      `Golf grid cannot exceed ${GOLF_MAX_GRID_POINTS} points.`,
    );
  }
  return pointCount;
}

function gridExtent(pointCount: number): number {
  const extent = GOLF_GRID_MARGIN * 2 + (pointCount - 1) * GOLF_GRID_STEP;
  if (!Number.isSafeInteger(extent)) {
    throw new RangeError("Golf grid dimensions are too large to render.");
  }
  return extent;
}

function gridCoordinate(offset: number): number {
  const coordinate = GOLF_GRID_MARGIN + offset * GOLF_GRID_STEP;
  if (!Number.isSafeInteger(coordinate)) {
    throw new RangeError("Golf grid coordinate is too large to render.");
  }
  return coordinate;
}

function scaledRadius(radius: number): number {
  const scaled = radius * GOLF_GRID_STEP;
  if (!Number.isSafeInteger(scaled)) {
    throw new RangeError("Golf terrain radius is too large to render.");
  }
  return scaled;
}
