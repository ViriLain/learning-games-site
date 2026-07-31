import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import {
  GolfHoleSymbol,
  GolfMap,
  GolfSlopeSymbol,
  GolfTeeSymbol,
  GolfTerrainSwatch,
  GolfTreeSymbol,
} from "../../components/worksheet/golf-map";
import {
  GOLF_GRID_MARGIN,
  GOLF_GRID_PATTERN_OFFSET,
  GOLF_GRID_STEP,
  GOLF_MAX_GRID_POINTS,
  buildGolfHolePresentation,
  buildGolfRoutePresentation,
} from "../../lib/presentation/golf";
import { enumerateSpeedGolfStrokes } from "../../lib/puzzles/golf/rules";
import type {
  GolfCoordinate,
  GolfDirection,
  GolfHole,
  GolfSlopeRegion,
  GolfStroke,
  GolfVersionOneHoleLayout,
  GolfVersionTwoHoleLayout,
} from "../../lib/puzzles/golf/types";

type VersionOneGolfHole = GolfVersionOneHoleLayout &
  Pick<GolfHole, "holeNumber" | "solution">;
type VersionTwoGolfHole = GolfVersionTwoHoleLayout &
  Pick<GolfHole, "holeNumber" | "solution">;

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === "object") {
    Object.freeze(value);
    for (const nested of Object.values(value)) {
      deepFreeze(nested);
    }
  }
  return value;
}

function fixtureHole(): GolfHole {
  return {
    width: 10,
    height: 4,
    tee: { column: 0, row: 0 },
    hole: { column: 9, row: 3 },
    terrainPatches: [
      {
        terrain: "fairway",
        center: { column: 4, row: 1 },
        radiusColumns: 3,
        radiusRows: 1,
      },
      {
        terrain: "sand",
        center: { column: 7, row: 2 },
        radiusColumns: 1,
        radiusRows: 1,
      },
      {
        terrain: "water",
        center: { column: 1, row: 2 },
        radiusColumns: 1,
        radiusRows: 1,
      },
    ],
    trees: [
      { column: 2, row: 1 },
      { column: 7, row: 0 },
    ],
    slopes: [
      { position: { column: 0, row: 2 }, direction: "N" },
      { position: { column: 1, row: 2 }, direction: "NE" },
      { position: { column: 2, row: 2 }, direction: "E" },
      { position: { column: 3, row: 2 }, direction: "SE" },
      { position: { column: 4, row: 2 }, direction: "S" },
      { position: { column: 5, row: 2 }, direction: "SW" },
      { position: { column: 6, row: 2 }, direction: "W" },
      { position: { column: 7, row: 2 }, direction: "NW" },
    ],
    par: 4,
    holeNumber: 7,
    solution: [
      {
        club: "driver",
        direction: "NE",
        requestedDistance: 6,
        requestedLanding: { column: 6, row: 3 },
        resolvedLanding: { column: 6, row: 3 },
        slopeRoll: null,
        overshoot: false,
        completesHole: false,
      },
    ],
  };
}

function routeHole(
  overrides: Partial<VersionOneGolfHole> = {},
): VersionOneGolfHole {
  return {
    width: 7,
    height: 1,
    tee: { column: 0, row: 0 },
    hole: { column: 6, row: 0 },
    terrainPatches: [],
    trees: [],
    slopes: [],
    par: 3,
    holeNumber: 1,
    solution: [],
    ...overrides,
  };
}

function regionHole(
  overrides: Partial<VersionTwoGolfHole> = {},
): VersionTwoGolfHole {
  return {
    width: 8,
    height: 6,
    tee: { column: 0, row: 2 },
    hole: { column: 7, row: 5 },
    terrainPatches: [],
    trees: [],
    slopeRegions: [
      {
        direction: "N",
        cells: [
          { column: 1, row: 0 },
          { column: 2, row: 0 },
          { column: 1, row: 1 },
          { column: 2, row: 1 },
          { column: 1, row: 2 },
          { column: 2, row: 2 },
        ],
      },
      {
        direction: "E",
        cells: [
          { column: 1, row: 3 },
          { column: 2, row: 3 },
          { column: 1, row: 4 },
          { column: 2, row: 4 },
          { column: 1, row: 5 },
          { column: 2, row: 5 },
        ],
      },
    ],
    par: 3,
    holeNumber: 2,
    solution: [],
    ...overrides,
  };
}

function legalStroke(
  hole: GolfHole,
  from: GolfCoordinate,
  predicate: (stroke: GolfStroke) => boolean,
): GolfStroke {
  const stroke = enumerateSpeedGolfStrokes(hole, from).find(predicate);
  if (stroke === undefined) {
    throw new Error("Test setup did not produce the expected legal Golf stroke.");
  }
  return stroke;
}

describe("buildGolfHolePresentation", () => {
  it("derives deterministic geometry and maps data row zero to the visual bottom", () => {
    const presentation = buildGolfHolePresentation(fixtureHole());

    expect(presentation.viewBox).toEqual({
      width: GOLF_GRID_MARGIN * 2 + 9 * GOLF_GRID_STEP,
      height: GOLF_GRID_MARGIN * 2 + 3 * GOLF_GRID_STEP,
      value: `0 0 ${GOLF_GRID_MARGIN * 2 + 9 * GOLF_GRID_STEP} ${
        GOLF_GRID_MARGIN * 2 + 3 * GOLF_GRID_STEP
      }`,
    });
    expect(presentation.markerSizes.gridDot).toBeGreaterThan(0);
  });

  it("registers the tiled grid dots on the same lattice as every marker", () => {
    // Grid points render as one tiled pattern rather than one element per
    // point, so the lattice invariant lives in the rendered tile: the tile's
    // translate plus the dot's centre must land on GOLF_GRID_MARGIN, which is
    // where tee, hole, trees, slopes and edge labels are placed.
    const markup = renderToStaticMarkup(
      createElement(GolfMap, { hole: fixtureHole(), id: "lattice" }),
    );

    const transform = /patternTransform="translate\((-?\d+) (-?\d+)\)"/u.exec(
      markup,
    );
    const dot =
      /<circle class="golf-map__grid-dot" cx="(-?\d+)" cy="(-?\d+)"/u.exec(
        markup,
      );
    const tile = /id="lattice-grid-pattern" width="(\d+)" height="(\d+)"/u.exec(
      markup,
    );

    expect(transform).not.toBeNull();
    expect(dot).not.toBeNull();
    expect(tile).not.toBeNull();

    expect(Number(tile?.[1])).toBe(GOLF_GRID_STEP);
    expect(Number(tile?.[2])).toBe(GOLF_GRID_STEP);
    expect(Number(transform?.[1]) + Number(dot?.[1])).toBe(GOLF_GRID_MARGIN);
    expect(Number(transform?.[2]) + Number(dot?.[2])).toBe(GOLF_GRID_MARGIN);
    expect(Number(transform?.[1])).toBe(GOLF_GRID_PATTERN_OFFSET);

    // The dot rect has to cover the whole board or the lattice stops early.
    const presentation = buildGolfHolePresentation(fixtureHole());
    expect(markup).toContain(
      `<rect class="golf-map__grid-dots" x="0" y="0" width="${presentation.viewBox.width}" height="${presentation.viewBox.height}"`,
    );
  });

  it("derives terrain and feature render metadata", () => {
    const presentation = buildGolfHolePresentation(fixtureHole());

    expect(presentation.terrainPatches).toEqual([
      {
        key: "terrain-0-fairway-E2",
        terrain: "fairway",
        className: "golf-map__terrain--fairway",
        coordinateLabel: "E2",
        x: GOLF_GRID_MARGIN + 4 * GOLF_GRID_STEP,
        y: GOLF_GRID_MARGIN + 2 * GOLF_GRID_STEP,
        radiusX: 3 * GOLF_GRID_STEP,
        radiusY: GOLF_GRID_STEP,
      },
      {
        key: "terrain-1-sand-H3",
        terrain: "sand",
        className: "golf-map__terrain--sand",
        coordinateLabel: "H3",
        x: GOLF_GRID_MARGIN + 7 * GOLF_GRID_STEP,
        y: GOLF_GRID_MARGIN + GOLF_GRID_STEP,
        radiusX: GOLF_GRID_STEP,
        radiusY: GOLF_GRID_STEP,
      },
      {
        key: "terrain-2-water-B3",
        terrain: "water",
        className: "golf-map__terrain--water",
        coordinateLabel: "B3",
        x: GOLF_GRID_MARGIN + GOLF_GRID_STEP,
        y: GOLF_GRID_MARGIN + GOLF_GRID_STEP,
        radiusX: GOLF_GRID_STEP,
        radiusY: GOLF_GRID_STEP,
      },
    ]);
    expect(presentation.tee).toMatchObject({
      key: "tee-A1",
      coordinateLabel: "A1",
      x: GOLF_GRID_MARGIN,
      y: GOLF_GRID_MARGIN + 3 * GOLF_GRID_STEP,
    });
    expect(presentation.hole).toMatchObject({
      key: "hole-J4",
      coordinateLabel: "J4",
      x: GOLF_GRID_MARGIN + 9 * GOLF_GRID_STEP,
      y: GOLF_GRID_MARGIN,
    });
    expect(presentation.trees).toEqual([
      {
        key: "tree-0-C2",
        coordinateLabel: "C2",
        x: GOLF_GRID_MARGIN + 2 * GOLF_GRID_STEP,
        y: GOLF_GRID_MARGIN + 2 * GOLF_GRID_STEP,
      },
      {
        key: "tree-1-H1",
        coordinateLabel: "H1",
        x: GOLF_GRID_MARGIN + 7 * GOLF_GRID_STEP,
        y: GOLF_GRID_MARGIN + 3 * GOLF_GRID_STEP,
      },
    ]);
    expect(presentation.markerSizes).toEqual({
      gridDot: 2,
      slope: 6,
      tree: 13,
      tee: 8,
      hole: 7,
    });
    expect(presentation.markerSizes.tree).toBeGreaterThan(
      presentation.markerSizes.gridDot,
    );
    expect(presentation.markerSizes.tee).toBeGreaterThan(
      presentation.markerSizes.slope,
    );
    expect(presentation.markerSizes.hole).toBeGreaterThan(
      presentation.markerSizes.slope,
    );
  });

  it("builds sparse edge labels with A1 at the visual bottom-left", () => {
    const presentation = buildGolfHolePresentation(fixtureHole());
    const columns = presentation.coordinateLabels.filter(
      (label) => label.axis === "column",
    );
    const rows = presentation.coordinateLabels.filter(
      (label) => label.axis === "row",
    );

    expect(columns[0]).toMatchObject({
      key: "column-label-A",
      text: "A",
      x: GOLF_GRID_MARGIN,
    });
    expect(columns.at(-1)).toMatchObject({
      key: "column-label-J",
      text: "J",
      x: GOLF_GRID_MARGIN + 9 * GOLF_GRID_STEP,
    });
    expect(rows[0]).toMatchObject({
      key: "row-label-1",
      text: "1",
      y: GOLF_GRID_MARGIN + 3 * GOLF_GRID_STEP,
    });
    expect(rows.at(-1)).toMatchObject({
      key: "row-label-4",
      text: "4",
      y: GOLF_GRID_MARGIN,
    });
    expect(columns.length).toBeLessThanOrEqual(6);
    expect(rows.length).toBeLessThanOrEqual(6);
    expect(presentation.coordinateOriginLabel).toBe(
      "Grid coordinates; A1 is bottom left. Column letters increase east " +
        "(right) and row numbers increase north (up).",
    );
    // The origin statement is what makes every other coordinate readable, so
    // it has to be inside the announced description, not just a field.
    expect(presentation.description).toContain(
      presentation.coordinateOriginLabel,
    );
  });

  it("derives continuous route segments and anchors numbers at resolved landings", () => {
    const hole = routeHole();
    const first = legalStroke(
      hole,
      hole.tee,
      (stroke) => stroke.club === "iron" && stroke.direction === "E",
    );
    const second = legalStroke(
      hole,
      first.resolvedLanding,
      (stroke) => stroke.club === "iron" && stroke.direction === "E",
    );
    const route = deepFreeze([first, second]);
    const snapshot = JSON.stringify(route);

    const presentation = buildGolfHolePresentation(hole, route);

    expect(presentation.routeSegments).toEqual([
      {
        key: "route-segment-1",
        strokeNumber: 1,
        start: presentation.tee,
        requested: expect.objectContaining({
          coordinateLabel: "D1",
        }),
        end: expect.objectContaining({
          coordinateLabel: "D1",
          x: GOLF_GRID_MARGIN + 3 * GOLF_GRID_STEP,
          y: GOLF_GRID_MARGIN,
        }),
        points: [
          presentation.tee,
          expect.objectContaining({ coordinateLabel: "D1" }),
        ],
        numberX: GOLF_GRID_MARGIN + 3 * GOLF_GRID_STEP,
        numberY: GOLF_GRID_MARGIN,
      },
      {
        key: "route-segment-2",
        strokeNumber: 2,
        start: expect.objectContaining({ coordinateLabel: "D1" }),
        requested: expect.objectContaining({ coordinateLabel: "G1" }),
        end: expect.objectContaining({ coordinateLabel: "G1" }),
        points: [
          expect.objectContaining({ coordinateLabel: "D1" }),
          expect.objectContaining({ coordinateLabel: "G1" }),
        ],
        // Stroke 2 holes out, so its number steps off the cup marker.
        numberX: GOLF_GRID_MARGIN + 6 * GOLF_GRID_STEP,
        numberY: GOLF_GRID_MARGIN + GOLF_GRID_STEP / 2,
      },
    ]);
    expect(JSON.stringify(route)).toBe(snapshot);
  });

  it("keeps the completing stroke's number off the hole marker", () => {
    const hole = routeHole();
    const first = legalStroke(
      hole,
      hole.tee,
      (stroke) => stroke.club === "iron" && stroke.direction === "E",
    );
    const second = legalStroke(
      hole,
      first.resolvedLanding,
      (stroke) => stroke.club === "iron" && stroke.direction === "E",
    );

    const presentation = buildGolfHolePresentation(hole, [first, second]);
    const [approach, completing] = presentation.routeSegments;

    expect(second.completesHole).toBe(true);
    // A non-completing stroke's number stays on its landing point.
    expect(approach.numberX).toBe(approach.end.x);
    expect(approach.numberY).toBe(approach.end.y);
    // The completing one would otherwise print on top of the filled cup.
    expect([completing.numberX, completing.numberY]).not.toEqual([
      presentation.hole.x,
      presentation.hole.y,
    ]);
    expect(
      Math.hypot(
        completing.numberX - presentation.hole.x,
        completing.numberY - presentation.hole.y,
      ),
    ).toBe(GOLF_GRID_STEP / 2);
  });

  it("renders a valid slope bend through the requested point to the forced landing", () => {
    const hole = routeHole({
      width: 5,
      height: 3,
      hole: { column: 4, row: 2 },
      slopes: [{ position: { column: 1, row: 0 }, direction: "N" }],
    });
    const stroke = legalStroke(
      hole,
      hole.tee,
      (candidate) =>
        candidate.club === "putter" && candidate.direction === "E",
    );

    const [segment] = buildGolfHolePresentation(hole, [stroke]).routeSegments;

    expect(segment.requested.coordinateLabel).toBe("B1");
    expect(segment.end.coordinateLabel).toBe("B2");
    expect(segment.points.map((point) => point.coordinateLabel)).toEqual([
      "A1",
      "B1",
      "B2",
    ]);
    expect(segment.numberX).toBe(GOLF_GRID_MARGIN + GOLF_GRID_STEP);
    expect(segment.numberY).toBe(
      GOLF_GRID_MARGIN + GOLF_GRID_STEP,
    );
  });

  it("renders every forced bend in a chained g2 slope flow", () => {
    const hole = regionHole();
    const stroke = legalStroke(
      hole,
      hole.tee,
      (candidate) =>
        candidate.club === "putter" && candidate.direction === "E",
    );

    const [segment] = buildGolfHolePresentation(hole, [stroke]).routeSegments;

    expect(stroke).toMatchObject({
      requestedLanding: { column: 1, row: 2 },
      resolvedLanding: { column: 3, row: 3 },
      slopeRoll: "N",
      slopeRolls: ["N", "E", "E"],
    });
    expect(segment.points.map((point) => point.coordinateLabel)).toEqual([
      "A3",
      "B3",
      "B4",
      "C4",
      "D4",
    ]);
  });

  it("draws a direct edge overshoot without a fake return leg", () => {
    const hole = routeHole({
      tee: { column: 4, row: 0 },
      hole: { column: 6, row: 0 },
    });
    const stroke = legalStroke(
      hole,
      hole.tee,
      (candidate) =>
        candidate.club === "iron" && candidate.direction === "E",
    );

    const [segment] = buildGolfHolePresentation(hole, [stroke]).routeSegments;

    expect(stroke).toMatchObject({
      requestedLanding: { column: 7, row: 0 },
      resolvedLanding: { column: 6, row: 0 },
      slopeRoll: null,
      overshoot: true,
      completesHole: true,
    });
    expect(segment.points.map((point) => point.coordinateLabel)).toEqual([
      "E1",
      "H1",
    ]);
    expect(segment.end.coordinateLabel).toBe("G1");
    expect(segment.numberX).toBe(GOLF_GRID_MARGIN + 6 * GOLF_GRID_STEP);
    expect(segment.numberY).toBe(GOLF_GRID_MARGIN + GOLF_GRID_STEP / 2);
  });

  it("renders a valid direct overshoot beyond the negative grid edge", () => {
    const hole = routeHole({
      width: 3,
      tee: { column: 2, row: 0 },
      hole: { column: 0, row: 0 },
    });
    const stroke = legalStroke(
      hole,
      hole.tee,
      (candidate) =>
        candidate.club === "iron" && candidate.direction === "W",
    );

    const [segment] = buildGolfHolePresentation(hole, [stroke]).routeSegments;

    expect(stroke.requestedLanding).toEqual({ column: -1, row: 0 });
    expect(segment.requested.coordinateLabel).toBe("one space beyond A1");
    expect(segment.points).toHaveLength(2);
    expect(segment.end.coordinateLabel).toBe("A1");
    expect(segment.numberX).toBe(GOLF_GRID_MARGIN);
  });

  it("rejects routes longer than par before processing their geometry", () => {
    const hole = routeHole();
    const stroke = legalStroke(
      hole,
      hole.tee,
      (candidate) =>
        candidate.club === "iron" && candidate.direction === "E",
    );

    expect(() =>
      buildGolfHolePresentation(
        hole,
        Array.from({ length: hole.par + 1 }, () => stroke),
      ),
    ).toThrow("Golf route cannot exceed hole par (3 strokes).");
  });

  it("rejects huge route coordinates before mapping SVG geometry", () => {
    const hole = routeHole();
    const stroke = legalStroke(
      hole,
      hole.tee,
      (candidate) =>
        candidate.club === "iron" && candidate.direction === "E",
    );

    expect(() =>
      buildGolfHolePresentation(hole, [
        {
          ...stroke,
          resolvedLanding: {
            column: Number.MAX_SAFE_INTEGER,
            row: 0,
          },
        },
      ]),
    ).toThrow("Golf route stroke 1 resolved landing must be inside the grid.");
    expect(() =>
      buildGolfHolePresentation(hole, [
        {
          ...stroke,
          requestedLanding: {
            column: Number.MAX_SAFE_INTEGER,
            row: 0,
          },
        },
      ]),
    ).toThrow("Golf route stroke 1 is not legal from A1.");
  });

  it("rejects discontinuous route strokes against each resolved start", () => {
    const hole = routeHole();
    const first = legalStroke(
      hole,
      hole.tee,
      (stroke) => stroke.club === "iron" && stroke.direction === "E",
    );

    expect(() =>
      buildGolfHolePresentation(hole, [first, first]),
    ).toThrow("Golf route stroke 2 is not legal from D1.");
  });

  it("rejects fabricated slope-plus-overshoot metadata that core play cannot produce", () => {
    const hole = routeHole({
      width: 5,
      height: 3,
      hole: { column: 4, row: 2 },
      slopes: [{ position: { column: 1, row: 0 }, direction: "N" }],
    });
    const slopeStroke = legalStroke(
      hole,
      hole.tee,
      (candidate) =>
        candidate.club === "putter" && candidate.direction === "E",
    );

    expect(() =>
      buildGolfHolePresentation(hole, [
        { ...slopeStroke, overshoot: true },
      ]),
    ).toThrow("Golf route stroke 1 is not legal from A1.");
  });

  it("orders overlapping terrain by gameplay precedence with stable source keys", () => {
    const shuffled = routeHole({
      height: 3,
      hole: { column: 6, row: 2 },
      terrainPatches: [
        {
          terrain: "water",
          center: { column: 3, row: 1 },
          radiusColumns: 1,
          radiusRows: 1,
        },
        {
          terrain: "fairway",
          center: { column: 3, row: 1 },
          radiusColumns: 3,
          radiusRows: 1,
        },
        {
          terrain: "sand",
          center: { column: 3, row: 1 },
          radiusColumns: 2,
          radiusRows: 1,
        },
        {
          terrain: "fairway",
          center: { column: 3, row: 1 },
          radiusColumns: 3,
          radiusRows: 1,
        },
      ],
    });

    const presentation = buildGolfHolePresentation(shuffled);

    expect(
      presentation.terrainPatches.map(
        ({ key, terrain, coordinateLabel }) => ({
          key,
          terrain,
          coordinateLabel,
        }),
      ),
    ).toEqual([
      {
        key: "terrain-1-fairway-D2",
        terrain: "fairway",
        coordinateLabel: "D2",
      },
      {
        key: "terrain-3-fairway-D2",
        terrain: "fairway",
        coordinateLabel: "D2",
      },
      {
        key: "terrain-2-sand-D2",
        terrain: "sand",
        coordinateLabel: "D2",
      },
      {
        key: "terrain-0-water-D2",
        terrain: "water",
        coordinateLabel: "D2",
      },
    ]);
    expect(
      new Set(presentation.terrainPatches.map((patch) => patch.key)).size,
    ).toBe(presentation.terrainPatches.length);
    expect(presentation.spatialSummary).toBe(
      "Terrain: fairway A2, G2; sand B2, F2; water D1, C2, D2, E2, D3. " +
        "Rough is every remaining unlisted grid point. Trees: none. Slopes: none.",
    );
  });

  it("rotates a north-authored caret clockwise for every compass direction", () => {
    const presentation = buildGolfHolePresentation(fixtureHole());

    expect(
      presentation.slopes.map(
        ({ key, direction, coordinateLabel, rotation }) => ({
          key,
          direction,
          coordinateLabel,
          rotation,
        }),
      ),
    ).toEqual([
      { key: "slope-0-A3-N", direction: "N", coordinateLabel: "A3", rotation: 0 },
      {
        key: "slope-1-B3-NE",
        direction: "NE",
        coordinateLabel: "B3",
        rotation: 45,
      },
      { key: "slope-2-C3-E", direction: "E", coordinateLabel: "C3", rotation: 90 },
      {
        key: "slope-3-D3-SE",
        direction: "SE",
        coordinateLabel: "D3",
        rotation: 135,
      },
      {
        key: "slope-4-E3-S",
        direction: "S",
        coordinateLabel: "E3",
        rotation: 180,
      },
      {
        key: "slope-5-F3-SW",
        direction: "SW",
        coordinateLabel: "F3",
        rotation: 225,
      },
      {
        key: "slope-6-G3-W",
        direction: "W",
        coordinateLabel: "G3",
        rotation: 270,
      },
      {
        key: "slope-7-H3-NW",
        direction: "NW",
        coordinateLabel: "H3",
        rotation: 315,
      },
    ]);
  });

  it("builds exact g2 cell masks, outer perimeters, and cell-anchored arrows", () => {
    const presentation = buildGolfHolePresentation(regionHole());

    expect(presentation.slopes).toEqual([]);
    expect(presentation.slopeRegions).toHaveLength(2);
    expect(
      presentation.slopeRegions?.map((region) => ({
        direction: region.direction,
        cells: region.cells.map((cell) => cell.coordinateLabel),
        arrow: region.arrow.coordinateLabel,
        maskTiles: region.maskPath.match(/M /g)?.length,
        exposedEdges: region.perimeterPath.match(/M /g)?.length,
      })),
    ).toEqual([
      {
        direction: "N",
        cells: ["B1", "C1", "B2", "C2", "B3", "C3"],
        arrow: "B2",
        maskTiles: 6,
        exposedEdges: 10,
      },
      {
        direction: "E",
        cells: ["B4", "C4", "B5", "C5", "B6", "C6"],
        arrow: "B5",
        maskTiles: 6,
        exposedEdges: 10,
      },
    ]);
  });

  it("compresses the exact g2 active cells into accessible row runs", () => {
    const presentation = buildGolfHolePresentation(regionHole());

    expect(presentation.intro).toContain("2 slope regions");
    expect(presentation.spatialSummary).toContain(
      "Slope regions: region 1 N: B1–C1, B2–C2, B3–C3; " +
        "region 2 E: B4–C4, B5–C5, B6–C6.",
    );
    expect(presentation.spatialSummary).not.toMatch(
      /center|radius|contour|elevation/i,
    );
  });

  it("builds a complete accessible description without mutating frozen input", () => {
    const hole = deepFreeze(fixtureHole());
    const snapshot = JSON.stringify(hole);

    const presentation = buildGolfHolePresentation(hole);

    expect(presentation.title).toBe("Hole 7, Par 4");
    expect(presentation.description).toBe(
      "Hole 7, Par 4. 10 by 4 grid. Tee at A1. Hole at J4. 2 trees. 8 slopes. " +
        "Grid coordinates; A1 is bottom left. Column letters increase east (right) and row numbers increase north (up). " +
        "Terrain: fairway E1, C2, D2, E2, F2, G2, E3; " +
        "sand H2, G3, H3, I3, H4; water B2, A3, B3, C3, B4. " +
        "Rough is every remaining unlisted grid point. Trees: C2, H1. " +
        "Slopes: A3 N, B3 NE, C3 E, D3 SE, E3 S, F3 SW, G3 W, H3 NW.",
    );
    expect(JSON.stringify(hole)).toBe(snapshot);
    expect(presentation.terrainPatches).not.toBe(hole.terrainPatches);
    expect(presentation.trees).not.toBe(hole.trees);
    expect(presentation.slopes).not.toBe(hole.slopes);
  });

  it.each([
    [
      "invalid dimensions",
      { width: 0 },
      RangeError,
      "Golf hole width must be positive.",
    ],
    [
      "an out-of-bounds tee",
      { tee: { column: 10, row: 0 } },
      RangeError,
      "Golf tee must be inside the grid.",
    ],
    [
      "an out-of-bounds tree",
      { trees: [{ column: 0, row: 4 }] },
      RangeError,
      "Golf tree 0 must be inside the grid.",
    ],
    [
      "an invalid slope direction",
      {
        slopes: [
          {
            position: { column: 1, row: 1 },
            direction: "UP",
          },
        ],
      },
      TypeError,
      "Golf slope 0 has an invalid direction.",
    ],
  ] as const)("rejects %s", (_label, overrides, errorType, message) => {
    const invalid = {
      ...fixtureHole(),
      ...overrides,
    } as unknown as GolfHole;

    expect(() => buildGolfHolePresentation(invalid)).toThrow(errorType);
    expect(() => buildGolfHolePresentation(invalid)).toThrow(message);
  });

  it.each([
    [
      "terrain patches",
      {
        terrainPatches: Array.from(
          { length: 8 },
          () => fixtureHole().terrainPatches[0],
        ),
      },
      "Golf holes cannot contain more than 7 terrain patches.",
    ],
    [
      "trees",
      { trees: Array.from({ length: 8 }, () => ({ column: 1, row: 1 })) },
      "Golf holes cannot contain more than 7 trees.",
    ],
    [
      "point slopes",
      {
        slopes: Array.from({ length: 9 }, () => ({
          position: { column: 1, row: 1 },
          direction: "N" as const,
        })),
      },
      "Golf holes cannot contain more than 8 point slopes.",
    ],
  ] as const)("bounds malformed %s before rendering", (_label, overrides, message) => {
    const invalid = {
      ...fixtureHole(),
      ...overrides,
    } as unknown as GolfHole;

    expect(() => buildGolfHolePresentation(invalid)).toThrow(message);
  });

  it("rejects an oversized sparse collection before scanning its slots", () => {
    const invalid = {
      ...fixtureHole(),
      terrainPatches: Array(1_000_000),
    } as unknown as GolfHole;

    expect(() => buildGolfHolePresentation(invalid)).toThrow(
      "Golf holes cannot contain more than 7 terrain patches.",
    );
  });

  it.each([
    [
      "too few regions",
      () => [regionHole().slopeRegions[0]],
      "Golf holes must contain 2 to 3 slope regions.",
    ],
    [
      "too many regions",
      () => [
        ...regionHole().slopeRegions,
        ...regionHole().slopeRegions,
      ],
      "Golf holes must contain 2 to 3 slope regions.",
    ],
    [
      "too few cells",
      () => [
        {
          ...regionHole().slopeRegions[0],
          cells: regionHole().slopeRegions[0].cells.slice(0, 5),
        },
        regionHole().slopeRegions[1],
      ],
      "Golf slope region 0 must contain 6 to 15 cells.",
    ],
    [
      "too many cells",
      () => [
        {
          direction: "S" as const,
          cells: Array.from({ length: 16 }, (_, index) => ({
            column: 3 + (index % 4),
            row: Math.floor(index / 4),
          })),
        },
        regionHole().slopeRegions[1],
      ],
      "Golf slope region 0 must contain 6 to 15 cells.",
    ],
    [
      "duplicate cells",
      () => [
        {
          ...regionHole().slopeRegions[0],
          cells: [
            ...regionHole().slopeRegions[0].cells.slice(0, 5),
            regionHole().slopeRegions[0].cells[0],
          ],
        },
        regionHole().slopeRegions[1],
      ],
      "Golf slope region 0 cannot contain duplicate cells.",
    ],
    [
      "overlapping cells",
      () => [
        regionHole().slopeRegions[0],
        {
          ...regionHole().slopeRegions[1],
          cells: [
            regionHole().slopeRegions[0].cells[0],
            ...regionHole().slopeRegions[1].cells.slice(1),
          ],
        },
      ],
      "Golf slope regions cannot overlap.",
    ],
    [
      "a disconnected mask",
      () => [
        {
          direction: "N" as const,
          cells: [
            { column: 0, row: 0 },
            { column: 1, row: 0 },
            { column: 0, row: 1 },
            { column: 1, row: 1 },
            { column: 6, row: 0 },
            { column: 7, row: 0 },
          ],
        },
        regionHole().slopeRegions[1],
      ],
      "Golf slope region 0 cells must be orthogonally connected.",
    ],
    [
      "a narrow mask without a 2 by 2 block",
      () => [
        {
          direction: "E" as const,
          cells: Array.from({ length: 6 }, (_, column) => ({
            column,
            row: 0,
          })),
        },
        regionHole().slopeRegions[1],
      ],
      "Golf slope region 0 must contain an occupied 2 by 2 block.",
    ],
  ] as const)("rejects g2 presentation with %s", (_label, buildRegions, message) => {
    const invalid = regionHole({
      slopeRegions: buildRegions() as readonly GolfSlopeRegion[],
    });

    expect(() => buildGolfHolePresentation(invalid)).toThrow(message);
  });

  it("rejects sparse g2 region and cell arrays", () => {
    const sparseRegions = Array<GolfSlopeRegion>(2);
    sparseRegions[0] = regionHole().slopeRegions[0];
    const sparseCells = Array<GolfCoordinate>(6);
    const invalidCells = regionHole({
      slopeRegions: [
        { direction: "N", cells: sparseCells },
        regionHole().slopeRegions[1],
      ],
    });

    expect(() =>
      buildGolfHolePresentation(
        regionHole({ slopeRegions: sparseRegions }),
      ),
    ).toThrow("Golf slope regions must be a dense array.");
    expect(() => buildGolfHolePresentation(invalidCells)).toThrow(
      "Golf slope region 0 cells must be a dense array.",
    );
  });

  it("rejects an unsafe grid product before allocating grid points", () => {
    const invalid: GolfHole = {
      ...fixtureHole(),
      width: Number.MAX_SAFE_INTEGER,
      height: 2,
    };

    expect(() => buildGolfHolePresentation(invalid)).toThrow(RangeError);
    expect(() => buildGolfHolePresentation(invalid)).toThrow(
      "Golf grid point count must be a safe integer.",
    );
  });

  it("rejects grids above the strict presentation point limit", () => {
    const invalid: GolfHole = {
      ...fixtureHole(),
      width: 101,
      height: 100,
    };

    expect(GOLF_MAX_GRID_POINTS).toBe(10_000);
    expect(() => buildGolfHolePresentation(invalid)).toThrow(RangeError);
    expect(() => buildGolfHolePresentation(invalid)).toThrow(
      "Golf grid cannot exceed 10000 points.",
    );
  });
});

describe("buildGolfRoutePresentation", () => {
  it("rejects an oversized route before iterating it", () => {
    const stroke = fixtureHole().solution[0];

    expect(() =>
      buildGolfRoutePresentation(Array.from({ length: 6 }, () => stroke)),
    ).toThrow("Golf routes cannot contain more than 5 strokes.");
  });

  it("formats structured stroke details and concise answer-key descriptions", () => {
    const strokes: readonly GolfStroke[] = deepFreeze([
      {
        club: "putter",
        direction: "N",
        requestedDistance: 1,
        requestedLanding: { column: 0, row: 1 },
        resolvedLanding: { column: 0, row: 1 },
        slopeRoll: null,
        overshoot: false,
        completesHole: false,
      },
      {
        club: "driver",
        direction: "NE",
        requestedDistance: 6,
        requestedLanding: { column: 6, row: 2 },
        resolvedLanding: { column: 7, row: 2 },
        slopeRoll: "E",
        overshoot: true,
        completesHole: true,
      },
    ]);
    const snapshot = JSON.stringify(strokes);

    const route = buildGolfRoutePresentation(strokes);

    expect(route).toEqual([
      {
        key: "stroke-1",
        strokeNumber: 1,
        club: "putter",
        direction: "N",
        requestedDistance: 1,
        requestedDistanceLabel: "1 space",
        requestedLanding: { column: 0, row: 1 },
        requestedLandingLabel: "A2",
        resolvedLanding: { column: 0, row: 1 },
        resolvedLandingLabel: "A2",
        slopeRoll: null,
        overshoot: false,
        completesHole: false,
        description: "Stroke 1: putter N, 1 space to A2; final A2.",
      },
      {
        key: "stroke-2",
        strokeNumber: 2,
        club: "driver",
        direction: "NE",
        requestedDistance: 6,
        requestedDistanceLabel: "6 spaces",
        requestedLanding: { column: 6, row: 2 },
        requestedLandingLabel: "G3",
        resolvedLanding: { column: 7, row: 2 },
        resolvedLandingLabel: "H3",
        slopeRoll: "E",
        overshoot: true,
        completesHole: true,
        description:
          "Stroke 2: driver NE, 6 spaces to G3; slope roll E; overshoot; final H3.",
      },
    ]);
    expect(route[0].requestedLanding).not.toBe(strokes[0].requestedLanding);
    expect(route[0].resolvedLanding).not.toBe(strokes[0].resolvedLanding);
    expect(JSON.stringify(strokes)).toBe(snapshot);
  });

  it("pluralizes a zero-distance request", () => {
    const [stroke] = buildGolfRoutePresentation([
      {
        club: "putter",
        direction: "N",
        requestedDistance: 0,
        requestedLanding: { column: 0, row: 0 },
        resolvedLanding: { column: 0, row: 0 },
        slopeRoll: null,
        overshoot: false,
        completesHole: false,
      },
    ]);

    expect(stroke.requestedDistanceLabel).toBe("0 spaces");
    expect(stroke.description).toBe(
      "Stroke 1: putter N, 0 spaces to A1; final A1.",
    );
  });

  it("formats and defensively copies ordered g2 slope flow", () => {
    const slopeRolls = ["N", "E"] as const;
    const [stroke] = buildGolfRoutePresentation([
      {
        club: "putter",
        direction: "E",
        requestedDistance: 1,
        requestedLanding: { column: 1, row: 1 },
        resolvedLanding: { column: 2, row: 2 },
        slopeRoll: "N",
        slopeRolls,
        overshoot: false,
        completesHole: false,
      },
    ]);

    expect(stroke.slopeRolls).toEqual(["N", "E"]);
    expect(stroke.slopeRolls).not.toBe(slopeRolls);
    expect(stroke.description).toBe(
      "Stroke 1: putter E, 1 space to B2; slope flow N → E; final C3.",
    );
  });

  it("rejects sparse route arrays", () => {
    const sparse = Array<GolfStroke>(1);

    expect(() => buildGolfRoutePresentation(sparse)).toThrow(
      "Golf route must be a dense array.",
    );
  });

  it.each([
    [
      "an empty flow",
      { slopeRoll: "N", slopeRolls: [] },
      "Golf stroke 0 slope rolls must contain 1 to 3 directions.",
    ],
    [
      "more than three forced directions",
      { slopeRoll: "N", slopeRolls: ["N", "N", "N", "N"] },
      "Golf stroke 0 slope rolls must contain 1 to 3 directions.",
    ],
    [
      "inconsistent scalar metadata",
      { slopeRoll: "N", slopeRolls: ["E"] },
      "Golf stroke 0 slope roll must match the first chained direction.",
    ],
  ] as const)("rejects %s", (_label, metadata, message) => {
    const invalid = {
      ...fixtureHole().solution[0],
      ...metadata,
    } as GolfStroke;

    expect(() => buildGolfRoutePresentation([invalid])).toThrow(message);
  });

  it("rejects sparse chained direction arrays", () => {
    const slopeRolls = Array<GolfDirection>(1);
    const invalid = {
      ...fixtureHole().solution[0],
      slopeRoll: "N" as const,
      slopeRolls,
    };

    expect(() => buildGolfRoutePresentation([invalid])).toThrow(
      "Golf stroke 0 slope rolls must be a dense array.",
    );
  });

  it("rejects an oversized slope chain before scanning its entries", () => {
    const invalid = {
      ...fixtureHole().solution[0],
      slopeRoll: "N" as const,
      slopeRolls: Array.from(
        { length: 1_000_000 },
        () => "N" as GolfDirection,
      ),
    } as GolfStroke;

    expect(() => buildGolfRoutePresentation([invalid])).toThrow(
      "Golf stroke 0 slope rolls must contain 1 to 3 directions.",
    );
  });

  it.each([
    [
      "club",
      { club: "wedge" },
      "Golf stroke 0 has an invalid club.",
    ],
    [
      "requested landing",
      { requestedLanding: { column: 0.5, row: 0 } },
      "Golf stroke 0 requested landing column must be a safe integer.",
    ],
  ] as const)("rejects a malformed %s", (_label, overrides, message) => {
    const invalid = {
      ...fixtureHole().solution[0],
      ...overrides,
    } as unknown as GolfStroke;

    expect(() => buildGolfRoutePresentation([invalid])).toThrow(message);
  });
});

describe("GolfMap", () => {
  it("paints overlapping fairway, sand, and water in gameplay precedence order", () => {
    const hole = routeHole({
      height: 3,
      hole: { column: 6, row: 2 },
      terrainPatches: [
        {
          terrain: "water",
          center: { column: 3, row: 1 },
          radiusColumns: 1,
          radiusRows: 1,
        },
        {
          terrain: "sand",
          center: { column: 3, row: 1 },
          radiusColumns: 2,
          radiusRows: 1,
        },
        {
          terrain: "fairway",
          center: { column: 3, row: 1 },
          radiusColumns: 3,
          radiusRows: 1,
        },
      ],
    });

    const markup = renderToStaticMarkup(
      createElement(GolfMap, { hole, id: "terrain-precedence" }),
    );
    const renderedTerrainOrder = (layerClassName: string) => {
      const layerStart = markup.indexOf(`class="${layerClassName}"`);
      const layerEnd = markup.indexOf("</g>", layerStart);
      return Array.from(
        markup
          .slice(layerStart, layerEnd)
          .matchAll(/golf-map__terrain--(fairway|sand|water)/g),
        (match) => match[1],
      );
    };

    expect(renderedTerrainOrder("golf-map__terrain-layer")).toEqual([
      "fairway",
      "sand",
      "water",
    ]);
    expect(renderedTerrainOrder("golf-map__terrain-pattern-layer")).toEqual([
      "fairway",
      "sand",
      "water",
    ]);
  });

  it("renders final semantic layers in stable order with the grid above terrain", () => {
    const markup = renderToStaticMarkup(
      createElement(GolfMap, { hole: fixtureHole(), id: "seventh-hole" }),
    );

    expect(markup).toContain(
      '<svg class="golf-map" role="img" aria-labelledby="seventh-hole-title" aria-describedby="seventh-hole-description"',
    );
    expect(markup).toContain(
      '<title id="seventh-hole-title">Hole 7, Par 4</title>',
    );
    expect(markup).toContain(
      '<desc id="seventh-hole-description">Hole 7, Par 4. 10 by 4 grid. Tee at A1. Hole at J4. 2 trees. 8 slopes. ' +
        "Grid coordinates; A1 is bottom left. Column letters increase east (right) and row numbers increase north (up). " +
        "Terrain: fairway E1, C2, D2, E2, F2, G2, E3; " +
        "sand H2, G3, H3, I3, H4; water B2, A3, B3, C3, B4. " +
        "Rough is every remaining unlisted grid point. Trees: C2, H1. " +
        "Slopes: A3 N, B3 NE, C3 E, D3 SE, E3 S, F3 SW, G3 W, H3 NW.</desc>",
    );
    const orderedLayers = [
      "golf-map__paper-layer",
      "golf-map__terrain-layer",
      "golf-map__terrain-pattern-layer",
      "golf-map__grid-layer",
      "golf-map__tree-layer",
      "golf-map__slope-layer",
      "golf-map__marker-layer",
    ];
    const layerPositions = orderedLayers.map((className) =>
      markup.indexOf(`class="${className}"`),
    );
    expect(layerPositions.every((position) => position >= 0)).toBe(true);
    expect(layerPositions).toEqual([...layerPositions].sort((a, b) => a - b));
    // Grid points must paint above terrain: the tiled rect, not the pattern
    // definition in <defs>, is what carries the draw order.
    expect(markup.indexOf('class="golf-map__grid-dots"')).toBeGreaterThan(
      markup.lastIndexOf('class="golf-map__terrain-pattern '),
    );

    for (const terrain of ["rough", "fairway", "sand", "water"]) {
      expect(markup).toContain(`golf-map__terrain--${terrain}`);
      expect(markup).toContain(`id="seventh-hole-${terrain}-pattern"`);
      expect(markup).toContain(
        `fill="url(#seventh-hole-${terrain}-pattern)"`,
      );
    }
    expect(markup).toContain('class="golf-map__rough-texture-dot"');
    expect(markup).toContain('class="golf-map__fairway-pattern-fill"');
    expect(markup).toContain('class="golf-map__sand-hatch"');
    expect(markup).toContain('class="golf-map__water-wave"');

    expect(markup.match(/class="golf-map__grid-dot"/g)).toHaveLength(1);
    expect(markup).toContain('fill="url(#seventh-hole-grid-pattern)"');
    expect(markup.match(/class="golf-map__tree"/g)).toHaveLength(2);
    expect(markup.match(/class="golf-map__slope"/g)).toHaveLength(8);
    expect(markup).not.toContain("golf-map__slope-region");
    expect(markup).toContain('class="golf-map__marker golf-map__marker--tee"');
    expect(markup).toContain('class="golf-map__marker golf-map__marker--hole"');
    expect(markup).toMatch(
      /<path class="golf-map__slope-caret golf-map__slope-caret--halo" d="[^"]+" fill="currentColor" stroke="white"[^>]*transform="translate\([^)]*\) rotate\(45\)"><\/path>/,
    );
    const slopeLayer = markup.slice(
      markup.indexOf('class="golf-map__slope-layer"'),
      markup.indexOf('class="golf-map__marker-layer"'),
    );
    expect(slopeLayer).not.toContain("<rect");
    expect(markup).toContain('data-marker-size="13"');
    expect(markup).toContain('data-marker-size="8"');
    expect(markup).toContain('data-marker-size="7"');
    // `role="img"` makes the subtree presentational, so an aria-label here
    // would never be announced. The origin statement belongs in <desc>.
    expect(markup).toContain('class="golf-map__coordinate-label-layer"');
    expect(markup).not.toMatch(
      /coordinate-label-layer[^>]*aria-label/u,
    );
    expect(markup).toContain(
      'class="golf-map__coordinate-label golf-map__coordinate-label--column">A</text>',
    );
    expect(markup).toContain(
      'class="golf-map__coordinate-label golf-map__coordinate-label--row">1</text>',
    );
    expect(markup).not.toMatch(/(?:href|src)=/);
    expect(markup).not.toContain("iconify");
  });

  it("renders clipped g2 masks between terrain patterns and grid dots with one cell arrow each", () => {
    const markup = renderToStaticMarkup(
      createElement(GolfMap, { hole: regionHole(), id: "region-hole" }),
    );
    const terrainPosition = markup.indexOf(
      'class="golf-map__terrain-pattern-layer"',
    );
    const regionPosition = markup.indexOf(
      'class="golf-map__slope-region-layer"',
    );
    const gridPosition = markup.indexOf('class="golf-map__grid-layer"');
    const treePosition = markup.indexOf('class="golf-map__tree-layer"');
    const arrowPosition = markup.indexOf(
      'class="golf-map__slope-region-arrow-layer"',
    );
    const markerPosition = markup.indexOf('class="golf-map__marker-layer"');
    const regionLayer = markup.slice(regionPosition, gridPosition);

    expect([
      terrainPosition,
      regionPosition,
      gridPosition,
      treePosition,
      arrowPosition,
      markerPosition,
    ]).toEqual(
      [
        terrainPosition,
        regionPosition,
        gridPosition,
        treePosition,
        arrowPosition,
        markerPosition,
      ].sort((first, second) => first - second),
    );
    expect(markup).toContain(
      '<clipPath id="region-hole-slope-region-clip"><rect x="8" y="8" width="256" height="192"></rect></clipPath>',
    );
    expect(markup).toContain(
      'class="golf-map__slope-region-layer" clip-path="url(#region-hole-slope-region-clip)"',
    );
    expect(markup.match(/class="golf-map__slope-region"/g)).toHaveLength(2);
    expect(markup.match(/golf-map__slope-region-mask"/g)).toHaveLength(2);
    expect(markup.match(/golf-map__slope-region-perimeter"/g)).toHaveLength(2);
    expect(markup.match(/class="golf-map__slope-region-arrow"/g)).toHaveLength(2);
    expect(markup.match(/golf-map__slope-region-arrow-halo"/g)).toHaveLength(2);
    expect(markup.match(/golf-map__slope-region-arrow-ink"/g)).toHaveLength(2);
    expect(markup).toContain(
      'data-active-cells="B1 C1 B2 C2 B3 C3" data-direction="N"',
    );
    expect(markup).toContain('data-arrow-cell="B2" data-direction="N"');
    expect(regionLayer).not.toContain("<text");
    expect(regionLayer).not.toMatch(/contour|elevation/i);
    expect(markup).not.toContain('class="golf-map__slope-layer"');
  });

  it("gives every non-rough pattern an opaque background before its texture", () => {
    const markup = renderToStaticMarkup(
      createElement(GolfMap, { hole: fixtureHole(), id: "overlap-hole" }),
    );

    for (const terrain of ["fairway", "sand", "water"] as const) {
      const pattern = markup.match(
        new RegExp(
          `<pattern id="overlap-hole-${terrain}-pattern"[^>]*>([\\s\\S]*?)</pattern>`,
        ),
      )?.[1];

      expect(pattern).toBeDefined();
      expect(pattern).toContain(
        `class="golf-map__${terrain}-pattern-fill"`,
      );
      expect(pattern!.indexOf(`golf-map__${terrain}-pattern-fill`)).toBeLessThan(
        terrain === "sand"
          ? pattern!.indexOf("golf-map__sand-hatch")
          : terrain === "water"
            ? pattern!.indexOf("golf-map__water-wave")
            : pattern!.length,
      );
    }
  });

  it("prefixes every local reference so nine maps have no SVG ID collisions", () => {
    const markup = renderToStaticMarkup(
      createElement(
        "div",
        null,
        ...Array.from({ length: 9 }, (_, index) =>
          createElement(GolfMap, {
            hole: { ...fixtureHole(), holeNumber: index + 1 },
            id: `course-hole-${index + 1}`,
            key: index,
          }),
        ),
      ),
    );
    const ids = Array.from(
      markup.matchAll(/\sid="([^"]+)"/g),
      (match) => match[1],
    );
    const labelledBy = Array.from(
      markup.matchAll(
        /aria-labelledby="([^"]+)" aria-describedby="([^"]+)"/g,
      ),
      (match) => [match[1], match[2]],
    );
    const urlReferences = Array.from(
      markup.matchAll(/url\(#([^)]+)\)/g),
      (match) => match[1],
    );

    expect(ids).toHaveLength(9 * 7);
    expect(new Set(ids)).toHaveProperty("size", ids.length);
    expect(labelledBy).toHaveLength(9);
    for (const references of labelledBy) {
      for (const reference of references) {
        expect(ids).toContain(reference);
      }
    }
    for (const reference of urlReferences) {
      expect(ids).toContain(reference);
    }
  });

  it.each(["front nine / 7", "---", "7th-hole", "front.hole"])(
    "rejects unsafe explicit ID %s",
    (id) => {
      expect(() =>
        renderToStaticMarkup(createElement(GolfMap, { hole: fixtureHole(), id })),
      ).toThrow(RangeError);
      expect(() =>
        renderToStaticMarkup(createElement(GolfMap, { hole: fixtureHole(), id })),
      ).toThrow(
        "Golf map id must start with a letter and contain only letters, numbers, underscores, or hyphens.",
      );
    },
  );

  it("gives fallback maps distinct title and description IDs in the same tree", () => {
    const markup = renderToStaticMarkup(
      createElement(
        "div",
        null,
        createElement(GolfMap, { hole: fixtureHole() }),
        createElement(GolfMap, { hole: fixtureHole() }),
      ),
    );
    const titleIds = Array.from(
      markup.matchAll(/<title id="([^"]+)">/g),
      (match) => match[1],
    );
    const descriptionIds = Array.from(
      markup.matchAll(/<desc id="([^"]+)">/g),
      (match) => match[1],
    );

    expect(titleIds).toHaveLength(2);
    expect(descriptionIds).toHaveLength(2);
    expect(new Set(titleIds)).toHaveProperty("size", 2);
    expect(new Set(descriptionIds)).toHaveProperty("size", 2);
    for (const [index, titleId] of titleIds.entries()) {
      expect(markup).toContain(
        `aria-labelledby="${titleId}" aria-describedby="${descriptionIds[index]}"`,
      );
    }
  });

  it("keeps labels and every gameplay feature in compact mode", () => {
    const markup = renderToStaticMarkup(
      createElement(GolfMap, {
        compact: true,
        hole: fixtureHole(),
        id: "compact-hole",
      }),
    );

    expect(markup).toContain('class="golf-map golf-map--compact"');
    expect(markup.match(/class="golf-map__grid-dot"/g)).toHaveLength(1);
    expect(markup).toContain('fill="url(#compact-hole-grid-pattern)"');
    expect(markup.match(/class="golf-map__tree"/g)).toHaveLength(2);
    expect(markup.match(/class="golf-map__slope"/g)).toHaveLength(8);
    expect(markup).toContain("golf-map__marker--tee");
    expect(markup).toContain("golf-map__marker--hole");
    expect(markup).toContain("golf-map__coordinate-label--column");
    expect(markup).toContain("golf-map__coordinate-label--row");
    expect(markup).toContain('aria-labelledby="compact-hole-title"');
  });

  it("exports the exact local swatch and marker primitives for the rules legend", () => {
    const markup = renderToStaticMarkup(
      createElement(
        "svg",
        null,
        createElement(GolfTerrainSwatch, {
          id: "legend-water",
          terrain: "water",
        }),
        createElement(GolfTreeSymbol, { x: 20, y: 20, size: 13 }),
        createElement(GolfSlopeSymbol, {
          direction: "SE",
          rotation: 135,
          size: 6,
          x: 40,
          y: 20,
        }),
        createElement(GolfTeeSymbol, { x: 60, y: 20, size: 8 }),
        createElement(GolfHoleSymbol, { x: 80, y: 20, size: 7 }),
      ),
    );

    expect(markup).toContain('id="legend-water-water-pattern"');
    expect(markup).toContain("golf-map__water-wave");
    expect(markup).toContain("golf-map__tree");
    expect(markup).toContain("golf-map__slope-caret--halo");
    expect(markup).toContain("golf-map__marker--tee");
    expect(markup).toContain("golf-map__marker--hole");
    expect(markup).not.toMatch(/(?:href|src)=/);
  });
});
