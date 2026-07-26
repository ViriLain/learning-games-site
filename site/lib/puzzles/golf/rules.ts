import {
  isInBounds,
  sameCoordinate,
  slopeAt,
  terrainAt,
  treeAt,
} from "./terrain";
import type {
  GolfClub,
  GolfCoordinate,
  GolfDiceStroke,
  GolfDiceTurnChoice,
  GolfDirection,
  GolfHoleLayout,
  GolfStroke,
  GolfTerrain,
} from "./types";

export const GOLF_DIRECTIONS = [
  "N",
  "NE",
  "E",
  "SE",
  "S",
  "SW",
  "W",
  "NW",
] as const;

export const GOLF_CLUB_ORDER = ["driver", "iron", "putter"] as const;

type PlayableTerrain = GolfTerrain | "tee";

interface StrokeResolution {
  readonly requestedLanding: GolfCoordinate;
  readonly resolvedLanding: GolfCoordinate;
  readonly slopeRoll: GolfDirection | null;
  readonly overshoot: boolean;
  readonly completesHole: boolean;
}

const DIRECTION_DELTAS: Readonly<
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

const OPPOSITE_DIRECTIONS: Readonly<Record<GolfDirection, GolfDirection>> = {
  N: "S",
  NE: "SW",
  E: "W",
  SE: "NW",
  S: "N",
  SW: "NE",
  W: "E",
  NW: "SE",
};

const SPEED_DISTANCES: Readonly<
  Record<PlayableTerrain, Readonly<Partial<Record<GolfClub, number>>>>
> = {
  tee: { iron: 3, putter: 1 },
  rough: { iron: 3, putter: 1 },
  fairway: { driver: 6, iron: 3, putter: 1 },
  sand: { iron: 2, putter: 1 },
  water: {},
};

const DICE_TERRAIN_MODIFIERS: Readonly<
  Record<PlayableTerrain, -1 | 0 | 1>
> = {
  tee: 0,
  rough: 0,
  fairway: 1,
  sand: -1,
  water: 0,
};

export function enumerateSpeedGolfStrokes(
  layout: GolfHoleLayout,
  from: GolfCoordinate,
): readonly GolfStroke[] {
  const startTerrain = playableStartTerrain(layout, from);
  if (startTerrain === null) {
    return [];
  }

  const strokes: GolfStroke[] = [];
  for (const club of GOLF_CLUB_ORDER) {
    const requestedDistance = SPEED_DISTANCES[startTerrain][club];
    if (requestedDistance === undefined) {
      continue;
    }

    for (const direction of GOLF_DIRECTIONS) {
      const resolution = resolveStroke(
        layout,
        from,
        startTerrain,
        direction,
        requestedDistance,
      );
      if (resolution !== null) {
        strokes.push({
          club,
          direction,
          requestedDistance,
          ...resolution,
        });
      }
    }
  }

  return deduplicateStrokes(strokes);
}

export function enumerateDiceGolfStrokes(
  layout: GolfHoleLayout,
  from: GolfCoordinate,
  choice: GolfDiceTurnChoice,
): readonly GolfDiceStroke[] {
  const startTerrain = playableStartTerrain(layout, from);
  if (startTerrain === null) {
    return [];
  }

  const terrainModifier =
    choice.kind === "roll" ? DICE_TERRAIN_MODIFIERS[startTerrain] : 0;
  const requestedDistance =
    choice.kind === "roll"
      ? Math.max(0, choice.dieRoll + terrainModifier)
      : 1;
  const strokes: GolfDiceStroke[] = [];

  for (const direction of GOLF_DIRECTIONS) {
    const resolution = resolveStroke(
      layout,
      from,
      startTerrain,
      direction,
      requestedDistance,
    );
    if (resolution !== null) {
      if (choice.kind === "roll") {
        strokes.push({
          club: "die",
          direction,
          requestedDistance,
          dieRoll: choice.dieRoll,
          terrainModifier,
          ...resolution,
        });
      } else {
        strokes.push({
          club: "putter",
          direction,
          requestedDistance,
          dieRoll: null,
          terrainModifier: 0,
          ...resolution,
        });
      }
    }
  }

  return deduplicateStrokes(strokes);
}

function playableStartTerrain(
  layout: GolfHoleLayout,
  from: GolfCoordinate,
): PlayableTerrain | null {
  if (
    !isInBounds(layout, from) ||
    sameCoordinate(from, layout.hole) ||
    treeAt(layout, from) ||
    slopeAt(layout, from) !== undefined
  ) {
    return null;
  }

  const terrain = terrainAt(layout, from);
  return terrain === "water" ? null : terrain;
}

function resolveStroke(
  layout: GolfHoleLayout,
  from: GolfCoordinate,
  startTerrain: PlayableTerrain,
  direction: GolfDirection,
  requestedDistance: number,
): StrokeResolution | null {
  const requestedLanding = move(from, direction, requestedDistance);
  if (requestedLanding === null) {
    return null;
  }

  if (
    startTerrain !== "fairway" &&
    crossesTree(layout, from, direction, requestedDistance)
  ) {
    return null;
  }

  const directCompletion = completionAt(
    layout.hole,
    requestedLanding,
    direction,
    requestedDistance,
  );
  if (directCompletion !== null) {
    return {
      requestedLanding,
      resolvedLanding: layout.hole,
      slopeRoll: null,
      ...directCompletion,
    };
  }

  if (
    !isInBounds(layout, requestedLanding) ||
    terrainAt(layout, requestedLanding) === "water" ||
    treeAt(layout, requestedLanding)
  ) {
    return null;
  }

  const slope = slopeAt(layout, requestedLanding);
  if (slope === undefined) {
    return {
      requestedLanding,
      resolvedLanding: requestedLanding,
      slopeRoll: null,
      overshoot: false,
      completesHole: false,
    };
  }

  const forcedLanding = move(requestedLanding, slope.direction, 1);
  if (forcedLanding === null) {
    return null;
  }

  const forcedCompletion = completionAt(
    layout.hole,
    forcedLanding,
    slope.direction,
    1,
  );
  if (forcedCompletion !== null) {
    return {
      requestedLanding,
      resolvedLanding: layout.hole,
      slopeRoll: slope.direction,
      ...forcedCompletion,
    };
  }

  if (
    !isInBounds(layout, forcedLanding) ||
    terrainAt(layout, forcedLanding) === "water" ||
    treeAt(layout, forcedLanding) ||
    slopeAt(layout, forcedLanding) !== undefined
  ) {
    return null;
  }

  return {
    requestedLanding,
    resolvedLanding: forcedLanding,
    slopeRoll: slope.direction,
    overshoot: false,
    completesHole: false,
  };
}

function crossesTree(
  layout: GolfHoleLayout,
  from: GolfCoordinate,
  direction: GolfDirection,
  distance: number,
): boolean {
  for (let step = 1; step < distance; step += 1) {
    const coordinate = move(from, direction, step);
    if (coordinate === null) {
      return false;
    }
    if (treeAt(layout, coordinate)) {
      return true;
    }
  }

  return false;
}

function completionAt(
  hole: GolfCoordinate,
  landing: GolfCoordinate,
  direction: GolfDirection,
  distance: number,
): Pick<StrokeResolution, "overshoot" | "completesHole"> | null {
  if (sameCoordinate(landing, hole)) {
    return { overshoot: false, completesHole: true };
  }

  if (distance > 0) {
    const beforeLanding = move(landing, oppositeDirection(direction), 1);
    if (beforeLanding !== null && sameCoordinate(beforeLanding, hole)) {
      return { overshoot: true, completesHole: true };
    }
  }

  return null;
}

function move(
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

function oppositeDirection(direction: GolfDirection): GolfDirection {
  return OPPOSITE_DIRECTIONS[direction];
}

function deduplicateStrokes<T extends GolfStroke | GolfDiceStroke>(
  strokes: readonly T[],
): readonly T[] {
  const seen = new Set<string>();
  return strokes.filter((stroke) => {
    const key = JSON.stringify(stroke);
    if (seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });
}
