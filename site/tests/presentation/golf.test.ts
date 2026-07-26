import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { GolfMap } from "../../components/worksheet/golf-map";
import {
  GOLF_GRID_MARGIN,
  GOLF_GRID_STEP,
  buildGolfHolePresentation,
  buildGolfRoutePresentation,
} from "../../lib/presentation/golf";
import type {
  GolfHole,
  GolfStroke,
} from "../../lib/puzzles/golf/types";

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
    expect(
      presentation.gridPoints.map(({ coordinateLabel, x, y }) => ({
        coordinateLabel,
        x,
        y,
      })),
    ).toEqual(
      Array.from({ length: 4 }, (_, row) =>
        Array.from({ length: 10 }, (_, column) => ({
          coordinateLabel: `${String.fromCharCode(65 + column)}${row + 1}`,
          x: GOLF_GRID_MARGIN + column * GOLF_GRID_STEP,
          y: GOLF_GRID_MARGIN + (3 - row) * GOLF_GRID_STEP,
        })),
      ).flat(),
    );
    expect(presentation.gridPoints.slice(0, 11).map((point) => point.key)).toEqual(
      [
        "grid-A1",
        "grid-B1",
        "grid-C1",
        "grid-D1",
        "grid-E1",
        "grid-F1",
        "grid-G1",
        "grid-H1",
        "grid-I1",
        "grid-J1",
        "grid-A2",
      ],
    );
  });

  it("preserves terrain draw order and gives every feature stable render metadata", () => {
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

  it("builds a complete accessible description without mutating frozen input", () => {
    const hole = deepFreeze(fixtureHole());
    const snapshot = JSON.stringify(hole);

    const presentation = buildGolfHolePresentation(hole);

    expect(presentation.title).toBe("Hole 7, Par 4");
    expect(presentation.description).toBe(
      "Hole 7, Par 4. 10 by 4 grid. Tee at A1. Hole at J4. 2 trees. 8 slopes.",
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
});

describe("buildGolfRoutePresentation", () => {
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
});

describe("GolfMap", () => {
  it("renders a complete local SVG map with semantic labels and structural layers", () => {
    const markup = renderToStaticMarkup(
      createElement(GolfMap, { hole: fixtureHole(), id: "seventh-hole" }),
    );

    expect(markup).toContain(
      '<svg class="golf-map" role="img" aria-labelledby="seventh-hole-title seventh-hole-description"',
    );
    expect(markup).toContain(
      '<title id="seventh-hole-title">Hole 7, Par 4</title>',
    );
    expect(markup).toContain(
      '<desc id="seventh-hole-description">Hole 7, Par 4. 10 by 4 grid. Tee at A1. Hole at J4. 2 trees. 8 slopes.</desc>',
    );
    expect(markup).toContain('class="golf-map__terrain-layer"');
    expect(markup.match(/<ellipse /g)).toHaveLength(3);
    expect(markup).toContain('class="golf-map__grid-layer"');
    expect(markup.match(/class="golf-map__grid-dot"/g)).toHaveLength(40);
    expect(markup).toContain('class="golf-map__tree-layer"');
    expect(markup.match(/class="golf-map__tree"/g)).toHaveLength(2);
    expect(markup).toContain('class="golf-map__slope-layer"');
    expect(markup.match(/class="golf-map__slope"/g)).toHaveLength(8);
    expect(markup).toContain('class="golf-map__marker golf-map__marker--tee"');
    expect(markup).toContain('class="golf-map__marker golf-map__marker--hole"');
    expect(markup).toMatch(
      /<path class="golf-map__slope-caret" d="[^"]+" fill="currentColor" transform="translate\([^)]*\) rotate\(45\)"><\/path>/,
    );
    expect(markup).not.toMatch(/(?:href|src)=/);
    expect(markup).not.toContain("iconify");
  });

  it("uses stable sanitized explicit IDs without collisions between maps", () => {
    const first = renderToStaticMarkup(
      createElement(GolfMap, { hole: fixtureHole(), id: "front nine / 7" }),
    );
    const second = renderToStaticMarkup(
      createElement(GolfMap, { hole: fixtureHole(), id: "back-nine-7" }),
    );

    expect(first).toContain(
      'aria-labelledby="front-nine-7-title front-nine-7-description"',
    );
    expect(second).toContain(
      'aria-labelledby="back-nine-7-title back-nine-7-description"',
    );
    expect(first).not.toContain("back-nine-7");
    expect(second).not.toContain("front-nine-7");
  });
});
