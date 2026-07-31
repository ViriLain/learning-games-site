import { describe, expect, it } from "vitest";

import {
  coordinateKey,
  formatGolfCoordinate,
  isInBounds,
  pointInPatch,
  sameCoordinate,
  slopeAt,
  terrainAt,
  treeAt,
} from "../../lib/puzzles/golf/terrain";

const hole = {
  width: 17,
  height: 25,
  tee: { column: 0, row: 0 },
  hole: { column: 16, row: 24 },
  terrainPatches: [
    {
      terrain: "fairway",
      center: { column: 4, row: 5 },
      radiusColumns: 4,
      radiusRows: 3,
    },
    {
      terrain: "sand",
      center: { column: 4, row: 5 },
      radiusColumns: 2,
      radiusRows: 2,
    },
    {
      terrain: "water",
      center: { column: 4, row: 5 },
      radiusColumns: 1,
      radiusRows: 1,
    },
  ],
  trees: [{ column: 9, row: 9 }],
  slopes: [{ position: { column: 10, row: 10 }, direction: "NE" }],
  par: 4,
} as const;

describe("golf terrain geometry", () => {
  it("compares coordinates by value rather than object identity", () => {
    const first = { column: 4, row: 5 };
    const matchingCopy = { column: 4, row: 5 };

    expect(first).not.toBe(matchingCopy);
    expect(sameCoordinate(first, matchingCopy)).toBe(true);
    expect(coordinateKey(first)).toBe(coordinateKey(matchingCopy));
  });

  it("uses inclusive zero-based layout bounds", () => {
    expect(isInBounds(hole, { column: 0, row: 0 })).toBe(true);
    expect(isInBounds(hole, { column: 16, row: 24 })).toBe(true);
    expect(isInBounds(hole, { column: -1, row: 0 })).toBe(false);
    expect(isInBounds(hole, { column: 0, row: -1 })).toBe(false);
    expect(isInBounds(hole, { column: 17, row: 24 })).toBe(false);
    expect(isInBounds(hole, { column: 16, row: 25 })).toBe(false);
  });

  it("uses exact integer arithmetic for axis-aligned ellipse membership", () => {
    const patch = {
      terrain: "fairway" as const,
      center: { column: 4, row: 5 },
      radiusColumns: 4,
      radiusRows: 3,
    };

    expect(pointInPatch({ column: 4, row: 5 }, patch)).toBe(true);
    expect(pointInPatch({ column: 8, row: 5 }, patch)).toBe(true);
    expect(pointInPatch({ column: 4, row: 8 }, patch)).toBe(true);
    expect(pointInPatch({ column: 7, row: 7 }, patch)).toBe(false);
    expect(pointInPatch({ column: 8, row: 6 }, patch)).toBe(false);
  });

  it("resolves overlapping terrain with water, sand, fairway, rough precedence", () => {
    const reversedPatches = {
      ...hole,
      terrainPatches: [...hole.terrainPatches].reverse(),
    };

    expect(terrainAt(hole, { column: 4, row: 5 })).toBe("water");
    expect(terrainAt(reversedPatches, { column: 4, row: 5 })).toBe("water");
    expect(terrainAt(hole, { column: 6, row: 5 })).toBe("sand");
    expect(terrainAt(hole, { column: 8, row: 5 })).toBe("fairway");
    expect(terrainAt(hole, { column: 15, row: 20 })).toBe("rough");
  });

  it("returns tee independently of its underlying terrain", () => {
    const teeOnWater = {
      ...hole,
      tee: { column: 4, row: 5 },
    };

    expect(terrainAt(teeOnWater, { column: 4, row: 5 })).toBe("tee");
  });

  it("exposes tree and slope point features separately from ordinary terrain", () => {
    expect(terrainAt(hole, { column: 9, row: 9 })).toBe("rough");
    expect(treeAt(hole, { column: 9, row: 9 })).toBe(true);
    expect(treeAt(hole, { column: 9, row: 8 })).toBe(false);
    expect(slopeAt(hole, { column: 10, row: 10 })).toEqual({
      position: { column: 10, row: 10 },
      direction: "NE",
    });
    expect(slopeAt(hole, { column: 10, row: 9 })).toBeUndefined();
  });

  it("uses g2 region cells as the canonical slope lookup", () => {
    const regionHole = {
      width: hole.width,
      height: hole.height,
      tee: hole.tee,
      hole: hole.hole,
      terrainPatches: hole.terrainPatches,
      trees: hole.trees,
      slopeRegions: [
        {
          cells: [
            { column: 10, row: 10 },
            { column: 11, row: 10 },
          ],
          direction: "SW" as const,
        },
      ],
      par: hole.par,
    };

    expect(slopeAt(regionHole, { column: 10, row: 10 })).toEqual({
      position: { column: 10, row: 10 },
      direction: "SW",
    });
    expect(slopeAt(regionHole, { column: 11, row: 10 })).toEqual({
      position: { column: 11, row: 10 },
      direction: "SW",
    });
    expect(slopeAt(regionHole, { column: 12, row: 10 })).toBeUndefined();
  });

  it("rejects unsafe tree queries even when the layout has no trees", () => {
    const withoutFeatures = { ...hole, trees: [], slopes: [] };

    expect(() => treeAt(withoutFeatures, { column: 1.5, row: 1 })).toThrow(
      RangeError,
    );
  });

  it("rejects unsafe slope queries even when the layout has no slopes", () => {
    const withoutFeatures = { ...hole, trees: [], slopes: [] };

    expect(() =>
      slopeAt(withoutFeatures, {
        column: Number.MAX_SAFE_INTEGER + 1,
        row: 1,
      }),
    ).toThrow(RangeError);
  });

  it("formats spreadsheet coordinates with a bottom-left A1 origin", () => {
    expect(formatGolfCoordinate({ column: 0, row: 0 })).toBe("A1");
    expect(formatGolfCoordinate({ column: 16, row: 24 })).toBe("Q25");
  });

  it("rejects invalid radii and unsafe integer geometry", () => {
    const patch = {
      terrain: "fairway" as const,
      center: { column: 4, row: 5 },
      radiusColumns: 4,
      radiusRows: 3,
    };

    expect(() => pointInPatch({ column: 4, row: 5 }, { ...patch, radiusColumns: 0 })).toThrow(
      RangeError,
    );
    expect(() => pointInPatch({ column: 4, row: 5 }, { ...patch, radiusRows: -1 })).toThrow(
      RangeError,
    );
    expect(() =>
      pointInPatch({ column: 4, row: 5 }, {
        ...patch,
        radiusColumns: 100_000_000,
        radiusRows: 100_000_000,
      }),
    ).toThrow(RangeError);
    expect(() => isInBounds({ ...hole, width: Number.MAX_SAFE_INTEGER + 1 }, { column: 0, row: 0 })).toThrow(
      RangeError,
    );
  });
});
