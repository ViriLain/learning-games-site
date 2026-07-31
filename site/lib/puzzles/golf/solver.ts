import { enumerateSpeedGolfStrokes } from "./rules";
import { coordinateKey, isInBounds, sameCoordinate } from "./terrain";
import type {
  GolfCoordinate,
  GolfHoleLayout,
  GolfStroke,
} from "./types";

// A 17x25 board has 425 coordinate states. This leaves deterministic headroom
// while keeping malformed or unexpectedly large searches finite.
const DEFAULT_NODE_BUDGET = 1_000;

interface QueueEntry {
  readonly coordinate: GolfCoordinate;
  readonly key: string;
}

interface Predecessor {
  readonly previousKey: string;
  readonly stroke: GolfStroke;
}

export class GolfSearchBudgetExhausted extends Error {
  readonly maxNodes: number;
  readonly expandedNodes: number;

  constructor(maxNodes: number, expandedNodes: number) {
    super(
      `Golf search exhausted its ${maxNodes}-node budget after expanding ${expandedNodes} nodes.`,
    );
    this.name = "GolfSearchBudgetExhausted";
    this.maxNodes = maxNodes;
    this.expandedNodes = expandedNodes;
  }
}

export function solveGolfHole(
  layout: GolfHoleLayout,
  nodeBudget: number = DEFAULT_NODE_BUDGET,
): readonly GolfStroke[] | null {
  assertNodeBudget(nodeBudget);
  validateLayout(layout);

  const teeKey = coordinateKey(layout.tee);
  const visited = new Set([teeKey]);
  const predecessors = new Map<string, Predecessor>();
  const queue: QueueEntry[] = [{ coordinate: layout.tee, key: teeKey }];
  let cursor = 0;
  let expandedNodes = 0;

  while (cursor < queue.length) {
    if (expandedNodes >= nodeBudget) {
      throw new GolfSearchBudgetExhausted(nodeBudget, expandedNodes);
    }

    const current = queue[cursor];
    cursor += 1;
    expandedNodes += 1;

    for (const stroke of enumerateSpeedGolfStrokes(
      layout,
      current.coordinate,
    )) {
      if (stroke.completesHole) {
        return reconstructRoute(
          teeKey,
          current.key,
          stroke,
          predecessors,
        );
      }

      const landingKey = coordinateKey(stroke.resolvedLanding);
      if (visited.has(landingKey)) {
        continue;
      }

      visited.add(landingKey);
      predecessors.set(landingKey, {
        previousKey: current.key,
        stroke,
      });
      queue.push({
        coordinate: stroke.resolvedLanding,
        key: landingKey,
      });
    }
  }

  return null;
}

function reconstructRoute(
  teeKey: string,
  finalStateKey: string,
  terminalStroke: GolfStroke,
  predecessors: ReadonlyMap<string, Predecessor>,
): readonly GolfStroke[] {
  const reversedRoute = [terminalStroke];
  let stateKey = finalStateKey;

  while (stateKey !== teeKey) {
    const predecessor = predecessors.get(stateKey);
    if (predecessor === undefined) {
      throw new Error(`Golf route predecessor missing for ${stateKey}.`);
    }

    reversedRoute.push(predecessor.stroke);
    stateKey = predecessor.previousKey;
  }

  reversedRoute.reverse();
  return reversedRoute;
}

function assertNodeBudget(nodeBudget: number): void {
  if (!Number.isSafeInteger(nodeBudget) || nodeBudget <= 0) {
    throw new RangeError("Golf search node budget must be a positive safe integer.");
  }
}

function validateLayout(layout: GolfHoleLayout): void {
  if (!isInBounds(layout, layout.tee)) {
    throw new RangeError("Golf layout tee must be inside the board.");
  }
  if (!isInBounds(layout, layout.hole)) {
    throw new RangeError("Golf layout hole must be inside the board.");
  }
  if (sameCoordinate(layout.tee, layout.hole)) {
    throw new RangeError("Golf layout tee and hole must be distinct.");
  }
}
