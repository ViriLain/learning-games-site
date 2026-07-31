import {
  OPPOSITE_DIRECTIONS,
  isInBounds,
  sameCoordinate,
  slopeAt,
  terrainAt,
  translate,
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

export const GOLF_MAX_SLOPE_CHAIN_STEPS = 3;

type PlayableTerrain = GolfTerrain | "tee";

interface StrokeResolution {
  readonly requestedLanding: GolfCoordinate;
  readonly resolvedLanding: GolfCoordinate;
  readonly slopeRoll: GolfDirection | null;
  readonly slopeRolls?: readonly GolfDirection[];
  readonly overshoot: boolean;
  readonly completesHole: boolean;
}

export interface GolfSlopeChainResolution {
  readonly resolvedLanding: GolfCoordinate;
  readonly slopeRolls: readonly GolfDirection[];
  readonly completesHole: boolean;
}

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

/**
 * Legal Speed Golf strokes from `from`, in fixed club-then-direction order so
 * shortest-route search stays deterministic. Pass `clubs` to search a subset;
 * callers that only need putts avoid enumerating drivers and irons.
 */
export function enumerateSpeedGolfStrokes(
  layout: GolfHoleLayout,
  from: GolfCoordinate,
  clubs: readonly GolfClub[] = GOLF_CLUB_ORDER,
): readonly GolfStroke[] {
  const startTerrain = playableStartTerrain(layout, from);
  if (startTerrain === null) {
    return [];
  }

  const strokes: GolfStroke[] = [];
  for (const club of clubs) {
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

  return strokes;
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

  return strokes;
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
  const requestedLanding = translate(from, direction, requestedDistance);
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

  if (layout.slopeRegions !== undefined) {
    const chain = traceGolfSlopeChain(layout, requestedLanding);
    if (chain === null) {
      return null;
    }

    return {
      requestedLanding,
      resolvedLanding: chain.resolvedLanding,
      slopeRoll: chain.slopeRolls[0],
      slopeRolls: chain.slopeRolls,
      overshoot: false,
      completesHole: chain.completesHole,
    };
  }

  const forcedLanding = translate(requestedLanding, slope.direction, 1);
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

/**
 * Resolves a g2 slope region from an initial sloped landing point. Generated
 * courses guarantee this succeeds; returning null keeps malformed layouts from
 * turning into cycles, unbounded work, or forced hazard landings at runtime.
 */
export function traceGolfSlopeChain(
  layout: GolfHoleLayout,
  initialLanding: GolfCoordinate,
): GolfSlopeChainResolution | null {
  if (
    layout.slopeRegions === undefined ||
    !isInBounds(layout, initialLanding) ||
    treeAt(layout, initialLanding) ||
    terrainAt(layout, initialLanding) === "water" ||
    terrainAt(layout, initialLanding) === "sand" ||
    slopeAt(layout, initialLanding) === undefined
  ) {
    return null;
  }

  const visited = new Set<string>();
  const slopeRolls: GolfDirection[] = [];
  let current = initialLanding;

  while (slopeRolls.length < GOLF_MAX_SLOPE_CHAIN_STEPS) {
    const currentKey = `${current.column},${current.row}`;
    if (visited.has(currentKey)) {
      return null;
    }
    visited.add(currentKey);

    const slope = slopeAt(layout, current);
    if (slope === undefined) {
      return null;
    }

    const next = translate(current, slope.direction, 1);
    if (next === null) {
      return null;
    }
    slopeRolls.push(slope.direction);

    if (sameCoordinate(next, layout.hole)) {
      return {
        resolvedLanding: layout.hole,
        slopeRolls,
        completesHole: true,
      };
    }

    if (
      !isInBounds(layout, next) ||
      terrainAt(layout, next) === "water" ||
      treeAt(layout, next)
    ) {
      return null;
    }

    if (terrainAt(layout, next) === "sand" || slopeAt(layout, next) === undefined) {
      return {
        resolvedLanding: next,
        slopeRolls,
        completesHole: false,
      };
    }

    current = next;
  }

  // A generated chain must terminate after at most three forced steps.
  return null;
}

function crossesTree(
  layout: GolfHoleLayout,
  from: GolfCoordinate,
  direction: GolfDirection,
  distance: number,
): boolean {
  for (let step = 1; step < distance; step += 1) {
    const coordinate = translate(from, direction, step);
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
    const beforeLanding = translate(landing, oppositeDirection(direction), 1);
    if (beforeLanding !== null && sameCoordinate(beforeLanding, hole)) {
      return { overshoot: true, completesHole: true };
    }
  }

  return null;
}

function oppositeDirection(direction: GolfDirection): GolfDirection {
  return OPPOSITE_DIRECTIONS[direction];
}
