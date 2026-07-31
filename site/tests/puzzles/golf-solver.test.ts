import { describe, expect, it } from "vitest";

import {
  GolfSearchBudgetExhausted,
  solveGolfHole,
} from "../../lib/puzzles/golf/solver";
import type {
  GolfCoordinate,
  GolfTerrainPatch,
  GolfVersionOneHoleLayout,
  GolfVersionTwoHoleLayout,
} from "../../lib/puzzles/golf/types";

function layout(
  overrides: Partial<GolfVersionOneHoleLayout> = {},
): GolfVersionOneHoleLayout {
  return {
    width: 8,
    height: 1,
    tee: { column: 0, row: 0 },
    hole: { column: 7, row: 0 },
    terrainPatches: [],
    trees: [],
    slopes: [],
    par: 3,
    ...overrides,
  };
}

function chainedLayout(
  overrides: Partial<GolfVersionTwoHoleLayout> = {},
): GolfVersionTwoHoleLayout {
  return {
    width: 8,
    height: 3,
    tee: { column: 0, row: 1 },
    hole: { column: 7, row: 1 },
    terrainPatches: [],
    trees: [],
    slopeRegions: [],
    par: 3,
    ...overrides,
  };
}

function patch(
  terrain: GolfTerrainPatch["terrain"],
  center: GolfCoordinate,
): GolfTerrainPatch {
  return {
    terrain,
    center,
    radiusColumns: 1,
    radiusRows: 1,
  };
}

function treesOutside(
  width: number,
  height: number,
  playable: readonly GolfCoordinate[],
): readonly GolfCoordinate[] {
  const playableKeys = new Set(
    playable.map(({ column, row }) => `${column},${row}`),
  );
  const trees: GolfCoordinate[] = [];

  for (let row = 0; row < height; row += 1) {
    for (let column = 0; column < width; column += 1) {
      if (!playableKeys.has(`${column},${row}`)) {
        trees.push({ column, row });
      }
    }
  }

  return trees;
}

describe("solveGolfHole", () => {
  it("resolves a three-cell g2 slope chain as one coordinate-state edge", () => {
    const golfLayout = chainedLayout({
      slopeRegions: [
        {
          direction: "E",
          cells: [3, 4, 5].flatMap((column) =>
            [0, 1, 2].map((row) => ({ column, row })),
          ),
        },
      ],
    });

    const solution = solveGolfHole(golfLayout, 2);

    expect(solution).toHaveLength(2);
    expect(solution?.[0]).toMatchObject({
      club: "iron",
      direction: "E",
      requestedLanding: { column: 3, row: 1 },
      resolvedLanding: { column: 6, row: 1 },
      slopeRoll: "E",
      slopeRolls: ["E", "E", "E"],
      completesHole: false,
    });
    expect(solution?.[1]).toMatchObject({
      club: "putter",
      direction: "E",
      resolvedLanding: golfLayout.hole,
      completesHole: true,
    });
  });

  it("reconstructs a straight shortest Speed route at exactly Par 3", () => {
    const route = solveGolfHole(layout());

    expect(route).toHaveLength(3);
    expect(route).toEqual([
      expect.objectContaining({
        club: "iron",
        direction: "E",
        requestedLanding: { column: 3, row: 0 },
        resolvedLanding: { column: 3, row: 0 },
        completesHole: false,
      }),
      expect.objectContaining({
        club: "iron",
        direction: "E",
        requestedLanding: { column: 6, row: 0 },
        resolvedLanding: { column: 6, row: 0 },
        completesHole: false,
      }),
      expect.objectContaining({
        club: "putter",
        direction: "E",
        requestedLanding: { column: 7, row: 0 },
        resolvedLanding: { column: 7, row: 0 },
        completesHole: true,
      }),
    ]);
  });

  it("reconstructs an exact Par 4 dogleg in start-to-finish order", () => {
    const playable = [
      { column: 0, row: 0 },
      { column: 1, row: 0 },
      { column: 2, row: 0 },
      { column: 3, row: 0 },
      { column: 3, row: 1 },
      { column: 3, row: 2 },
      { column: 3, row: 3 },
      { column: 4, row: 3 },
      { column: 5, row: 3 },
      { column: 6, row: 3 },
      { column: 6, row: 4 },
    ] as const;
    const dogleg = layout({
      width: 7,
      height: 5,
      hole: { column: 6, row: 4 },
      trees: treesOutside(7, 5, playable),
      par: 4,
    });

    const route = solveGolfHole(dogleg);

    expect(route).toHaveLength(4);
    expect(
      route?.map(({ club, direction, resolvedLanding }) => ({
        club,
        direction,
        resolvedLanding,
      })),
    ).toEqual([
      {
        club: "iron",
        direction: "E",
        resolvedLanding: { column: 3, row: 0 },
      },
      {
        club: "iron",
        direction: "N",
        resolvedLanding: { column: 3, row: 3 },
      },
      {
        club: "iron",
        direction: "E",
        resolvedLanding: { column: 6, row: 3 },
      },
      {
        club: "putter",
        direction: "N",
        resolvedLanding: { column: 6, row: 4 },
      },
    ]);
  });

  it("finds a longer route when water and a tree block both two-stroke lines", () => {
    const unobstructed = layout({
      width: 7,
      height: 4,
      hole: { column: 6, row: 0 },
    });
    const obstructed = layout({
      width: 7,
      height: 4,
      hole: { column: 6, row: 0 },
      terrainPatches: [patch("water", { column: 3, row: 3 })],
      trees: [{ column: 3, row: 0 }],
    });

    const directRoute = solveGolfHole(unobstructed);
    const detour = solveGolfHole(obstructed);

    expect(directRoute).toHaveLength(2);
    expect(detour).not.toBeNull();
    expect(detour!.length).toBeGreaterThan(directRoute!.length);
  });

  it("returns null when the hole is unreachable", () => {
    const unreachable = layout({
      width: 1,
      height: 5,
      hole: { column: 0, row: 4 },
      terrainPatches: [patch("water", { column: 0, row: 1 })],
      trees: [{ column: 0, row: 3 }],
    });

    expect(solveGolfHole(unreachable)).toBeNull();
  });

  it("chooses the stable club-major and direction-major shortest route", () => {
    const tiedRoutes = layout({
      width: 9,
      height: 8,
      tee: { column: 2, row: 1 },
      hole: { column: 6, row: 7 },
      par: 3,
    });

    const route = solveGolfHole(tiedRoutes);

    expect(
      route?.map(({ club, direction }) => ({ club, direction })),
    ).toEqual([
      { club: "iron", direction: "N" },
      { club: "iron", direction: "NE" },
      { club: "putter", direction: "E" },
    ]);
  });

  it("does not revisit coordinates indefinitely when reachable strokes cycle", () => {
    const wall = Array.from({ length: 7 }, (_, row) => ({
      column: 3,
      row,
    }));
    const cyclicUnreachable = layout({
      width: 7,
      height: 7,
      hole: { column: 6, row: 6 },
      trees: wall,
      par: 5,
    });

    expect(() => solveGolfHole(cyclicUnreachable, 21)).not.toThrow();
    expect(solveGolfHole(cyclicUnreachable, 21)).toBeNull();
  });

  it("throws a typed error when another expansion would exceed the node budget", () => {
    const distantHole = layout({
      width: 9,
      height: 9,
      hole: { column: 8, row: 7 },
    });

    let thrown: unknown;
    try {
      solveGolfHole(distantHole, 1);
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(GolfSearchBudgetExhausted);
    expect(thrown).toMatchObject({
      name: "GolfSearchBudgetExhausted",
      maxNodes: 1,
      expandedNodes: 1,
      message:
        "Golf search exhausted its 1-node budget after expanding 1 nodes.",
    });
  });

  it("may solve on exactly the final expansion allowed by the node budget", () => {
    const twoExpansionHole = layout({
      width: 7,
      hole: { column: 5, row: 0 },
    });

    expect(() => solveGolfHole(twoExpansionHole, 1)).toThrow(
      GolfSearchBudgetExhausted,
    );
    expect(solveGolfHole(twoExpansionHole, 2)).toHaveLength(2);
  });

  it("preserves the requested landing beyond a one-space overshoot", () => {
    const overshoot = layout({
      width: 7,
      hole: { column: 5, row: 0 },
    });

    const route = solveGolfHole(overshoot);

    expect(route).toHaveLength(2);
    expect(route?.at(-1)).toMatchObject({
      club: "iron",
      direction: "E",
      requestedLanding: { column: 6, row: 0 },
      resolvedLanding: { column: 5, row: 0 },
      overshoot: true,
      completesHole: true,
    });
  });

  it.each([
    0,
    -1,
    1.5,
    Number.NaN,
    Number.POSITIVE_INFINITY,
    Number.MAX_SAFE_INTEGER + 1,
  ])("rejects invalid node budget %s", (nodeBudget) => {
    expect(() => solveGolfHole(layout(), nodeBudget)).toThrow(RangeError);
  });

  it("rejects an out-of-bounds tee", () => {
    expect(() =>
      solveGolfHole(layout({ tee: { column: 8, row: 0 } })),
    ).toThrow(RangeError);
  });

  it("rejects an out-of-bounds hole", () => {
    expect(() =>
      solveGolfHole(layout({ hole: { column: 7, row: 1 } })),
    ).toThrow(RangeError);
  });

  it.each([
    ["zero width", { width: 0 }],
    ["negative height", { height: -1 }],
    ["fractional width", { width: 1.5 }],
    ["unsafe height", { height: Number.MAX_SAFE_INTEGER + 1 }],
  ] as const)("rejects a layout with %s", (_case, overrides) => {
    expect(() => solveGolfHole(layout(overrides))).toThrow(RangeError);
  });

  it("rejects a tee that is already on the hole", () => {
    expect(() =>
      solveGolfHole(layout({ hole: { column: 0, row: 0 } })),
    ).toThrow(RangeError);
  });
});
