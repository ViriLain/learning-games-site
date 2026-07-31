import {
  formatGolfCoordinate,
  sameCoordinate,
  terrainAt,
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
  const slopes = hole.slopes.map((slope, index) => {
    const mapped = keyedPoint(`slope-${index}`, hole.height, slope.position);
    return {
      ...mapped,
      key: `${mapped.key}-${slope.direction}`,
      direction: slope.direction,
      rotation: SLOPE_ROTATIONS[slope.direction],
    };
  });
  const intro = `Hole ${hole.holeNumber}, Par ${hole.par}. ${hole.width} by ${
    hole.height
  } grid. Tee at ${tee.coordinateLabel}. Hole at ${
    target.coordinateLabel
  }. ${countLabel(hole.trees.length, "tree")}. ${countLabel(
    hole.slopes.length,
    "slope",
  )}.`;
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
    const effects = [
      stroke.slopeRoll === null ? null : `slope roll ${stroke.slopeRoll}`,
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
  }

  if (!Array.isArray(hole.trees)) {
    throw new TypeError("Golf trees must be an array.");
  }
  requireDenseArray(hole.trees, "Golf trees");
  for (const [index, tree] of hole.trees.entries()) {
    requirePointInBounds(hole, tree, `Golf tree ${index}`);
  }

  if (!Array.isArray(hole.slopes)) {
    throw new TypeError("Golf slopes must be an array.");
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
  if (typeof stroke.overshoot !== "boolean") {
    throw new TypeError(`Golf stroke ${index} overshoot must be boolean.`);
  }
  if (typeof stroke.completesHole !== "boolean") {
    throw new TypeError(`Golf stroke ${index} completion must be boolean.`);
  }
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
    const points = [start, requested];
    if (stroke.slopeRoll !== null) {
      points.push(end);
    }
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
    first.overshoot === second.overshoot &&
    first.completesHole === second.completesHole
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
  const slopes = formatCoordinateList(
    hole.slopes.map(
      (slope) =>
        `${formatGolfCoordinate(slope.position)} ${slope.direction}`,
    ),
  );

  return `Terrain: fairway ${formatCoordinateList(
    terrainCoordinates.fairway,
  )}; sand ${formatCoordinateList(
    terrainCoordinates.sand,
  )}; water ${formatCoordinateList(
    terrainCoordinates.water,
  )}. Rough is every remaining unlisted grid point. Trees: ${trees}. Slopes: ${slopes}.`;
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
