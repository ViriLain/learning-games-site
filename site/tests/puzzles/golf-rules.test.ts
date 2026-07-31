import { describe, expect, it } from "vitest";

import {
  GOLF_CLUB_ORDER,
  GOLF_DIRECTIONS,
  enumerateDiceGolfStrokes,
  enumerateSpeedGolfStrokes,
} from "../../lib/puzzles/golf/rules";
import type {
  GolfCoordinate,
  GolfDiceStroke,
  GolfStroke,
  GolfTerrainPatch,
  GolfVersionOneHoleLayout,
  GolfVersionTwoHoleLayout,
} from "../../lib/puzzles/golf/types";

const directionDeltas = {
  N: { column: 0, row: 1 },
  NE: { column: 1, row: 1 },
  E: { column: 1, row: 0 },
  SE: { column: 1, row: -1 },
  S: { column: 0, row: -1 },
  SW: { column: -1, row: -1 },
  W: { column: -1, row: 0 },
  NW: { column: -1, row: 1 },
} as const;

const completionDirections = [
  "N",
  "NE",
  "E",
  "SE",
  "S",
  "SW",
  "W",
  "NW",
] as const;

const diceStrokeFields = {
  direction: "N",
  requestedDistance: 1,
  requestedLanding: { column: 10, row: 11 },
  resolvedLanding: { column: 10, row: 11 },
  slopeRoll: null,
  overshoot: false,
  completesHole: false,
} as const;

const validDicePutterStroke: GolfDiceStroke = {
  ...diceStrokeFields,
  club: "putter",
  dieRoll: null,
  terrainModifier: 0,
};

const invalidDicePutterStroke: GolfDiceStroke = {
  ...diceStrokeFields,
  club: "putter",
  // @ts-expect-error A Dice putter cannot carry die result metadata.
  dieRoll: 1,
  terrainModifier: 0,
};

// @ts-expect-error A Dice putter cannot carry a terrain modifier.
const invalidDicePutterModifier: GolfDiceStroke = {
  ...diceStrokeFields,
  club: "putter",
  dieRoll: null,
  terrainModifier: 1,
};

void validDicePutterStroke;
void invalidDicePutterStroke;
void invalidDicePutterModifier;

function layout(
  overrides: Partial<GolfVersionOneHoleLayout> = {},
): GolfVersionOneHoleLayout {
  return {
    width: 25,
    height: 25,
    tee: { column: 1, row: 1 },
    hole: { column: 23, row: 23 },
    terrainPatches: [],
    trees: [],
    slopes: [],
    par: 4,
    ...overrides,
  };
}

function chainedLayout(
  overrides: Partial<GolfVersionTwoHoleLayout> = {},
): GolfVersionTwoHoleLayout {
  return {
    width: 25,
    height: 25,
    tee: { column: 1, row: 1 },
    hole: { column: 23, row: 23 },
    terrainPatches: [],
    trees: [],
    slopeRegions: [],
    par: 4,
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

function speedStroke(
  strokes: readonly GolfStroke[],
  club: GolfStroke["club"],
  direction: GolfStroke["direction"],
): GolfStroke | undefined {
  return strokes.find(
    (stroke) => stroke.club === club && stroke.direction === direction,
  );
}

function diceStroke(
  strokes: readonly GolfDiceStroke[],
  club: GolfDiceStroke["club"],
  direction: GolfDiceStroke["direction"],
): GolfDiceStroke | undefined {
  return strokes.find(
    (stroke) => stroke.club === club && stroke.direction === direction,
  );
}

describe("shared golf movement rules", () => {
  it.each([
    {
      start: "out-of-bounds",
      from: { column: -1, row: 10 },
      golfLayout: layout(),
    },
    {
      start: "hole",
      from: { column: 10, row: 10 },
      golfLayout: layout({ hole: { column: 10, row: 10 } }),
    },
    {
      start: "water",
      from: { column: 10, row: 10 },
      golfLayout: layout({
        terrainPatches: [patch("water", { column: 10, row: 10 })],
      }),
    },
    {
      start: "tree",
      from: { column: 10, row: 10 },
      golfLayout: layout({ trees: [{ column: 10, row: 10 }] }),
    },
    {
      start: "slope",
      from: { column: 10, row: 10 },
      golfLayout: layout({
        slopes: [{ position: { column: 10, row: 10 }, direction: "N" }],
      }),
    },
  ] as const)(
    "returns no Speed or Dice strokes from an illegal $start start",
    ({ from, golfLayout }) => {
      expect(enumerateSpeedGolfStrokes(golfLayout, from)).toEqual([]);
      expect(
        enumerateDiceGolfStrokes(golfLayout, from, {
          kind: "roll",
          dieRoll: 3,
        }),
      ).toEqual([]);
    },
  );

  it("uses the documented ordered direction deltas with rows increasing north", () => {
    const from = { column: 12, row: 12 };
    const strokes = enumerateSpeedGolfStrokes(
      layout({ tee: from }),
      from,
    ).filter((stroke) => stroke.club === "putter");

    expect(strokes.map((stroke) => stroke.direction)).toEqual([
      "N",
      "NE",
      "E",
      "SE",
      "S",
      "SW",
      "W",
      "NW",
    ]);
    expect(strokes.map((stroke) => stroke.requestedLanding)).toEqual(
      Object.values(directionDeltas).map(({ column, row }) => ({
        column: from.column + column,
        row: from.row + row,
      })),
    );
  });

  it.each([1, 2, 3, 4, 5, 6] as const)(
    "uses Dice roll %i as its distance on rough",
    (dieRoll) => {
      const from = { column: 10, row: 10 };
      const stroke = diceStroke(
        enumerateDiceGolfStrokes(layout(), from, { kind: "roll", dieRoll }),
        "die",
        "N",
      );

      expect(stroke).toMatchObject({
        requestedDistance: dieRoll,
        requestedLanding: { column: 10, row: 10 + dieRoll },
        dieRoll,
        terrainModifier: 0,
      });
    },
  );

  it.each([
    {
      terrain: "tee",
      expectedModifier: 0,
      expectedDistance: 2,
    },
    {
      terrain: "rough",
      expectedModifier: 0,
      expectedDistance: 2,
    },
    {
      terrain: "fairway",
      expectedModifier: 1,
      expectedDistance: 3,
    },
    {
      terrain: "sand",
      expectedModifier: -1,
      expectedDistance: 1,
    },
  ] as const)(
    "applies the $terrain Dice modifier",
    ({ terrain, expectedModifier, expectedDistance }) => {
      const from = { column: 10, row: 10 };
      const golfLayout = layout({
        tee: terrain === "tee" ? from : { column: 1, row: 1 },
        terrainPatches:
          terrain === "tee"
            ? [patch("fairway", from)]
            : terrain === "fairway" || terrain === "sand"
            ? [patch(terrain, from)]
            : [],
      });
      const stroke = diceStroke(
        enumerateDiceGolfStrokes(golfLayout, from, {
          kind: "roll",
          dieRoll: 2,
        }),
        "die",
        "E",
      );

      expect(stroke).toMatchObject({
        requestedDistance: expectedDistance,
        terrainModifier: expectedModifier,
      });
    },
  );

  it("allows a zero-distance Dice stroke when sand reduces roll 1", () => {
    const from = { column: 10, row: 10 };
    const strokes = enumerateDiceGolfStrokes(
      layout({ terrainPatches: [patch("sand", from)] }),
      from,
      { kind: "roll", dieRoll: 1 },
    );

    expect(strokes).toHaveLength(8);
    expect(strokes[0]).toMatchObject({
      club: "die",
      direction: "N",
      requestedDistance: 0,
      requestedLanding: from,
      resolvedLanding: from,
      dieRoll: 1,
      terrainModifier: -1,
      overshoot: false,
      completesHole: false,
    });
  });

  it("keeps rolling and putting as separate pre-roll Dice choices", () => {
    const from = { column: 10, row: 10 };
    const golfLayout = layout();
    const roll = enumerateDiceGolfStrokes(golfLayout, from, {
      kind: "roll",
      dieRoll: 4,
    });
    const putt = enumerateDiceGolfStrokes(golfLayout, from, { kind: "putt" });

    expect(roll).toHaveLength(8);
    expect(roll.every((stroke) => stroke.club === "die")).toBe(true);
    expect(roll.every((stroke) => stroke.requestedDistance === 4)).toBe(true);
    expect(putt).toHaveLength(8);
    expect(putt.every((stroke) => stroke.club === "putter")).toBe(true);
    expect(putt.every((stroke) => stroke.requestedDistance === 1)).toBe(true);
    expect(putt.every((stroke) => stroke.dieRoll === null)).toBe(true);
  });

  it.each([
    {
      terrain: "tee",
      expected: [
        ["iron", 3],
        ["putter", 1],
      ],
    },
    {
      terrain: "rough",
      expected: [
        ["iron", 3],
        ["putter", 1],
      ],
    },
    {
      terrain: "fairway",
      expected: [
        ["driver", 6],
        ["iron", 3],
        ["putter", 1],
      ],
    },
    {
      terrain: "sand",
      expected: [
        ["iron", 2],
        ["putter", 1],
      ],
    },
  ] as const)(
    "offers the documented Speed clubs and distances from $terrain",
    ({ terrain, expected }) => {
      const from = { column: 12, row: 12 };
      const golfLayout = layout({
        tee: terrain === "tee" ? from : { column: 1, row: 1 },
        terrainPatches:
          terrain === "fairway" || terrain === "sand"
            ? [patch(terrain, from)]
            : [],
      });
      const strokes = enumerateSpeedGolfStrokes(golfLayout, from)
        .filter((stroke) => stroke.direction === "N")
        .map((stroke) => [stroke.club, stroke.requestedDistance]);

      expect(strokes).toEqual(expected);
    },
  );

  it("allows a stroke to cross water", () => {
    const from = { column: 2, row: 10 };
    const golfLayout = layout({
      terrainPatches: [
        patch("fairway", from),
        patch("water", { column: 5, row: 10 }),
      ],
    });

    expect(
      speedStroke(
        enumerateSpeedGolfStrokes(golfLayout, from),
        "driver",
        "E",
      ),
    ).toMatchObject({
      requestedLanding: { column: 8, row: 10 },
      resolvedLanding: { column: 8, row: 10 },
    });
  });

  it("rejects a stroke that lands in water", () => {
    const from = { column: 2, row: 10 };
    const golfLayout = layout({
      terrainPatches: [patch("water", { column: 5, row: 10 })],
    });

    expect(
      speedStroke(
        enumerateSpeedGolfStrokes(golfLayout, from),
        "iron",
        "E",
      ),
    ).toBeUndefined();
  });

  it("allows crossing a tree only when the stroke starts on fairway", () => {
    const from = { column: 2, row: 10 };
    const tree = { column: 4, row: 10 };
    const roughLayout = layout({ trees: [tree] });
    const fairwayLayout = layout({
      terrainPatches: [patch("fairway", from)],
      trees: [tree],
    });

    expect(
      speedStroke(
        enumerateSpeedGolfStrokes(roughLayout, from),
        "iron",
        "E",
      ),
    ).toBeUndefined();
    expect(
      speedStroke(
        enumerateSpeedGolfStrokes(fairwayLayout, from),
        "iron",
        "E",
      ),
    ).toBeDefined();
  });

  it("always rejects landing on a tree", () => {
    const from = { column: 10, row: 10 };
    const golfLayout = layout({
      terrainPatches: [patch("fairway", from)],
      trees: [{ column: 11, row: 10 }],
    });

    expect(
      speedStroke(
        enumerateSpeedGolfStrokes(golfLayout, from),
        "putter",
        "E",
      ),
    ).toBeUndefined();
  });

  it("completes an exact shot at the hole", () => {
    const from = { column: 2, row: 10 };
    const golfLayout = layout({ hole: { column: 5, row: 10 } });
    const stroke = speedStroke(
      enumerateSpeedGolfStrokes(golfLayout, from),
      "iron",
      "E",
    );

    expect(stroke).toMatchObject({
      requestedLanding: golfLayout.hole,
      resolvedLanding: golfLayout.hole,
      overshoot: false,
      completesHole: true,
    });
  });

  it.each(completionDirections)(
    "completes exact and one-space-overshoot shots toward %s",
    (direction) => {
      const from = { column: 12, row: 12 };
      const delta = directionDeltas[direction];
      const requestedLanding = {
        column: from.column + delta.column * 3,
        row: from.row + delta.row * 3,
      };
      const exactLayout = layout({ hole: requestedLanding });
      const overshootHole = {
        column: from.column + delta.column * 2,
        row: from.row + delta.row * 2,
      };
      const overshootLayout = layout({ hole: overshootHole });

      expect(
        speedStroke(
          enumerateSpeedGolfStrokes(exactLayout, from),
          "iron",
          direction,
        ),
      ).toMatchObject({
        requestedLanding,
        resolvedLanding: requestedLanding,
        overshoot: false,
        completesHole: true,
      });
      expect(
        speedStroke(
          enumerateSpeedGolfStrokes(overshootLayout, from),
          "iron",
          direction,
        ),
      ).toMatchObject({
        requestedLanding,
        resolvedLanding: overshootHole,
        overshoot: true,
        completesHole: true,
      });
    },
  );

  it("completes a shot exactly one space beyond the hole", () => {
    const from = { column: 2, row: 10 };
    const golfLayout = layout({ hole: { column: 4, row: 10 } });
    const stroke = speedStroke(
      enumerateSpeedGolfStrokes(golfLayout, from),
      "iron",
      "E",
    );

    expect(stroke).toMatchObject({
      requestedLanding: { column: 5, row: 10 },
      resolvedLanding: golfLayout.hole,
      overshoot: true,
      completesHole: true,
    });
  });

  it.each(["water", "tree"] as const)(
    "ignores %s at the unused one-space overshoot point",
    (feature) => {
      const from = { column: 2, row: 2 };
      const beyond = { column: 5, row: 5 };
      const golfLayout = layout({
        hole: { column: 4, row: 4 },
        terrainPatches:
          feature === "water" ? [patch("water", beyond)] : [],
        trees: feature === "tree" ? [beyond] : [],
      });
      const stroke = speedStroke(
        enumerateSpeedGolfStrokes(golfLayout, from),
        "iron",
        "NE",
      );

      expect(stroke).toMatchObject({
        requestedLanding: beyond,
        resolvedLanding: golfLayout.hole,
        overshoot: true,
        completesHole: true,
      });
    },
  );

  it("does not complete when a stroke ends two spaces beyond the hole", () => {
    const from = { column: 2, row: 10 };
    const golfLayout = layout({
      hole: { column: 6, row: 10 },
      terrainPatches: [patch("fairway", from)],
    });
    const stroke = speedStroke(
      enumerateSpeedGolfStrokes(golfLayout, from),
      "driver",
      "E",
    );

    expect(stroke).toMatchObject({
      requestedLanding: { column: 8, row: 10 },
      resolvedLanding: { column: 8, row: 10 },
      overshoot: false,
      completesHole: false,
    });
    expect(stroke).not.toHaveProperty("slopeRolls");
  });

  it("rolls one tile in the caret direction after directly landing on a slope", () => {
    const from = { column: 10, row: 10 };
    const golfLayout = layout({
      slopes: [
        {
          position: { column: 11, row: 10 },
          direction: "N",
        },
      ],
    });
    const stroke = speedStroke(
      enumerateSpeedGolfStrokes(golfLayout, from),
      "putter",
      "E",
    );

    expect(stroke).toMatchObject({
      requestedLanding: { column: 11, row: 10 },
      resolvedLanding: { column: 11, row: 11 },
      slopeRoll: "N",
      overshoot: false,
      completesHole: false,
    });
  });

  it("does not trigger g2 slope regions that a normal stroke only crosses", () => {
    const from = { column: 10, row: 10 };
    const golfLayout = chainedLayout({
      tee: from,
      slopeRegions: [
        {
          cells: [
            { column: 11, row: 10 },
            { column: 12, row: 10 },
          ],
          direction: "N",
        },
      ],
    });

    const stroke = speedStroke(
      enumerateSpeedGolfStrokes(golfLayout, from),
      "iron",
      "E",
    );

    expect(stroke).toMatchObject({
      requestedLanding: { column: 13, row: 10 },
      resolvedLanding: { column: 13, row: 10 },
      slopeRoll: null,
    });
    expect(stroke).not.toHaveProperty("slopeRolls");
  });

  it("completes when a slope's forced step enters the hole", () => {
    const from = { column: 10, row: 10 };
    const golfLayout = layout({
      hole: { column: 11, row: 11 },
      slopes: [
        {
          position: { column: 11, row: 10 },
          direction: "N",
        },
      ],
    });
    const stroke = speedStroke(
      enumerateSpeedGolfStrokes(golfLayout, from),
      "putter",
      "E",
    );

    expect(stroke).toMatchObject({
      requestedLanding: { column: 11, row: 10 },
      resolvedLanding: golfLayout.hole,
      slopeRoll: "N",
      overshoot: false,
      completesHole: true,
    });
  });

  it.each(["off-board", "water", "tree", "slope"] as const)(
    "rejects a slope forced step into %s",
    (blockedBy) => {
      const from = { column: 2, row: 2 };
      const slopePosition = { column: 3, row: 2 };
      const forcedLanding = { column: 4, row: 3 };
      const golfLayout = layout({
        width: blockedBy === "off-board" ? 4 : 25,
        slopes: [
          { position: slopePosition, direction: "NE" },
          ...(blockedBy === "slope"
            ? [{ position: forcedLanding, direction: "S" as const }]
            : []),
        ],
        terrainPatches:
          blockedBy === "water" ? [patch("water", forcedLanding)] : [],
        trees: blockedBy === "tree" ? [forcedLanding] : [],
      });

      expect(
        speedStroke(
          enumerateSpeedGolfStrokes(golfLayout, from),
          "putter",
          "E",
        ),
      ).toBeUndefined();
    },
  );

  it("does not chain forced movement through a second slope", () => {
    const from = { column: 10, row: 10 };
    const golfLayout = layout({
      slopes: [
        { position: { column: 11, row: 10 }, direction: "N" },
        { position: { column: 11, row: 11 }, direction: "E" },
      ],
    });

    expect(
      speedStroke(
        enumerateSpeedGolfStrokes(golfLayout, from),
        "putter",
        "E",
      ),
    ).toBeUndefined();
  });

  it("chains through at most three g2 slope cells, including a direction change", () => {
    const from = { column: 10, row: 10 };
    const golfLayout = chainedLayout({
      slopeRegions: [
        { cells: [{ column: 11, row: 10 }], direction: "N" },
        {
          cells: [
            { column: 11, row: 11 },
            { column: 12, row: 11 },
          ],
          direction: "E",
        },
      ],
    });

    expect(
      speedStroke(
        enumerateSpeedGolfStrokes(golfLayout, from),
        "putter",
        "E",
      ),
    ).toMatchObject({
      requestedLanding: { column: 11, row: 10 },
      resolvedLanding: { column: 13, row: 11 },
      slopeRoll: "N",
      slopeRolls: ["N", "E", "E"],
      overshoot: false,
      completesHole: false,
    });
  });

  it.each(["off-board", "water", "tree"] as const)(
    "rejects a chained g2 slope flow whose terminal step enters %s",
    (blockedBy) => {
      const from =
        blockedBy === "off-board"
          ? { column: 9, row: 9 }
          : { column: 10, row: 10 };
      const slopeRegions =
        blockedBy === "off-board"
          ? [
              {
                cells: [
                  { column: 10, row: 9 },
                  { column: 11, row: 9 },
                ],
                direction: "E" as const,
              },
            ]
          : [
              {
                cells: [{ column: 11, row: 10 }],
                direction: "NE" as const,
              },
              {
                cells: [{ column: 12, row: 11 }],
                direction: "NE" as const,
              },
            ];
      const blockedLanding = { column: 13, row: 12 };
      const golfLayout = chainedLayout({
        width: blockedBy === "off-board" ? 12 : 25,
        terrainPatches:
          blockedBy === "water" ? [patch("water", blockedLanding)] : [],
        trees: blockedBy === "tree" ? [blockedLanding] : [],
        slopeRegions,
      });

      expect(
        speedStroke(
          enumerateSpeedGolfStrokes(golfLayout, from),
          "putter",
          "E",
        ),
      ).toBeUndefined();
    },
  );

  it("stops a g2 slope chain as soon as it enters sand", () => {
    const from = { column: 10, row: 10 };
    const sand = {
      terrain: "sand" as const,
      center: { column: 12, row: 12 },
      radiusColumns: 1,
      radiusRows: 1,
    };
    const golfLayout = chainedLayout({
      terrainPatches: [sand],
      slopeRegions: [
        { cells: [{ column: 11, row: 10 }], direction: "NE" },
      ],
    });

    expect(
      speedStroke(
        enumerateSpeedGolfStrokes(golfLayout, from),
        "putter",
        "E",
      ),
    ).toMatchObject({
      resolvedLanding: { column: 12, row: 11 },
      slopeRoll: "NE",
      slopeRolls: ["NE"],
      completesHole: false,
    });

    expect(
      speedStroke(
        enumerateSpeedGolfStrokes(golfLayout, { column: 12, row: 11 }),
        "iron",
        "E",
      ),
    ).toMatchObject({ requestedDistance: 2 });
    expect(
      diceStroke(
        enumerateDiceGolfStrokes(
          golfLayout,
          { column: 12, row: 11 },
          { kind: "roll", dieRoll: 3 },
        ),
        "die",
        "E",
      ),
    ).toMatchObject({ requestedDistance: 2, terrainModifier: -1 });
  });

  it("completes when a chained g2 slope step reaches the hole", () => {
    const from = { column: 10, row: 10 };
    const golfLayout = chainedLayout({
      hole: { column: 12, row: 11 },
      slopeRegions: [
        { cells: [{ column: 11, row: 10 }], direction: "N" },
        { cells: [{ column: 11, row: 11 }], direction: "E" },
      ],
    });

    expect(
      speedStroke(
        enumerateSpeedGolfStrokes(golfLayout, from),
        "putter",
        "E",
      ),
    ).toMatchObject({
      resolvedLanding: golfLayout.hole,
      slopeRoll: "N",
      slopeRolls: ["N", "E"],
      completesHole: true,
    });
  });

  it("rejects a malformed g2 chain that would require a fourth forced step", () => {
    const from = { column: 10, row: 10 };
    const golfLayout = chainedLayout({
      slopeRegions: [
        {
          cells: [11, 12, 13, 14].map((column) => ({ column, row: 10 })),
          direction: "E",
        },
      ],
    });

    expect(
      speedStroke(
        enumerateSpeedGolfStrokes(golfLayout, from),
        "putter",
        "E",
      ),
    ).toBeUndefined();
  });

  it("rejects a cyclic g2 chain instead of looping", () => {
    const from = { column: 10, row: 10 };
    const golfLayout = chainedLayout({
      slopeRegions: [
        { cells: [{ column: 11, row: 10 }], direction: "E" },
        { cells: [{ column: 12, row: 10 }], direction: "W" },
      ],
    });

    expect(
      speedStroke(
        enumerateSpeedGolfStrokes(golfLayout, from),
        "putter",
        "E",
      ),
    ).toBeUndefined();
  });

  it.each(["tee", "rough", "fairway", "sand"] as const)(
    "offers Speed and Dice putting from legal nonterminal %s",
    (terrain) => {
      const from = { column: 10, row: 10 };
      const golfLayout = layout({
        tee: terrain === "tee" ? from : { column: 1, row: 1 },
        terrainPatches:
          terrain === "fairway" || terrain === "sand"
            ? [patch(terrain, from)]
            : [],
      });

      expect(
        enumerateSpeedGolfStrokes(golfLayout, from).filter(
          (stroke) => stroke.club === "putter",
        ),
      ).toHaveLength(8);
      expect(
        enumerateDiceGolfStrokes(golfLayout, from, { kind: "putt" }),
      ).toHaveLength(8);
    },
  );

  it("enumerates Speed strokes club-major and then direction-major", () => {
    const from = { column: 12, row: 12 };
    const strokes = enumerateSpeedGolfStrokes(
      layout({ terrainPatches: [patch("fairway", from)] }),
      from,
    );
    const directions = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];

    expect(GOLF_CLUB_ORDER).toEqual(["driver", "iron", "putter"]);
    expect(strokes.map(({ club, direction }) => `${club}:${direction}`)).toEqual(
      ["driver", "iron", "putter"].flatMap((club) =>
        directions.map((direction) => `${club}:${direction}`),
      ),
    );
  });

  it("enumerates Dice strokes in stable direction order", () => {
    const from = { column: 12, row: 12 };
    const strokes = enumerateDiceGolfStrokes(layout(), from, {
      kind: "roll",
      dieRoll: 2,
    });

    expect(GOLF_DIRECTIONS).toEqual([
      "N",
      "NE",
      "E",
      "SE",
      "S",
      "SW",
      "W",
      "NW",
    ]);
    expect(strokes.map((stroke) => stroke.direction)).toEqual([
      "N",
      "NE",
      "E",
      "SE",
      "S",
      "SW",
      "W",
      "NW",
    ]);
  });
});
