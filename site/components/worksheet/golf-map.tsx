import { useId, useMemo } from "react";

import {
  buildGolfHolePresentation,
  GOLF_GRID_MARGIN,
  GOLF_GRID_PATTERN_OFFSET,
  GOLF_GRID_STEP,
} from "../../lib/presentation/golf";
import type {
  GolfDirection,
  GolfHole,
  GolfStroke,
  GolfTerrain,
} from "../../lib/puzzles/golf/types";

export interface GolfMapProps {
  readonly hole: GolfHole;
  readonly id?: string;
  readonly compact?: boolean;
  readonly route?: readonly GolfStroke[];
}

interface GolfTerrainPatternDefinitionsProps {
  readonly id: string;
}

interface GolfTerrainSwatchProps {
  readonly id: string;
  readonly terrain: GolfTerrain;
  readonly x?: number;
  readonly y?: number;
  readonly width?: number;
  readonly height?: number;
}

interface GolfSymbolProps {
  readonly x: number;
  readonly y: number;
  readonly size: number;
}

interface GolfSlopeSymbolProps extends GolfSymbolProps {
  readonly direction: GolfDirection;
  readonly rotation: number;
}

interface GolfSlopeRegionLegendSymbolProps extends GolfSlopeSymbolProps {
  readonly width?: number;
  readonly height?: number;
}

interface GolfSlopeRegionArrowSymbolProps extends GolfSlopeSymbolProps {
  readonly coordinateLabel?: string;
}

const GOLF_TERRAINS = ["rough", "fairway", "sand", "water"] as const;

/** Stable identity so the presentation memo survives renders of a routeless map. */
const NO_ROUTE: readonly GolfStroke[] = [];

export function GolfMap({
  hole,
  id,
  compact = false,
  route = NO_ROUTE,
}: GolfMapProps) {
  const generatedId = useId();
  const baseId =
    id === undefined ? buildFallbackId(generatedId) : requireExplicitId(id);
  const titleId = `${baseId}-title`;
  const descriptionId = `${baseId}-description`;
  // Builds the whole grid plus the spatial description; both are O(width x height).
  const presentation = useMemo(
    () => buildGolfHolePresentation(hole, route),
    [hole, route],
  );

  return (
    <svg
      className={compact ? "golf-map golf-map--compact" : "golf-map"}
      role="img"
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      viewBox={presentation.viewBox.value}
    >
      <title id={titleId}>{presentation.title}</title>
      <desc id={descriptionId}>{presentation.description}</desc>
      <defs>
        <GolfTerrainPatternDefinitions id={baseId} />
        <pattern
          id={`${baseId}-grid-pattern`}
          width={GOLF_GRID_STEP}
          height={GOLF_GRID_STEP}
          patternUnits="userSpaceOnUse"
          patternTransform={`translate(${GOLF_GRID_PATTERN_OFFSET} ${GOLF_GRID_PATTERN_OFFSET})`}
          data-grid-step={GOLF_GRID_STEP}
        >
          <circle
            className="golf-map__grid-dot"
            cx={GOLF_GRID_STEP / 2}
            cy={GOLF_GRID_STEP / 2}
            r={presentation.markerSizes.gridDot}
            fill="currentColor"
          />
        </pattern>
        {presentation.slopeRegions === undefined ? null : (
          <clipPath id={`${baseId}-slope-region-clip`}>
            <rect
              x={GOLF_GRID_MARGIN - GOLF_GRID_STEP / 2}
              y={GOLF_GRID_MARGIN - GOLF_GRID_STEP / 2}
              width={presentation.width * GOLF_GRID_STEP}
              height={presentation.height * GOLF_GRID_STEP}
            />
          </clipPath>
        )}
      </defs>

      <g className="golf-map__paper-layer">
        <rect
          className="golf-map__paper"
          x="0"
          y="0"
          width={presentation.viewBox.width}
          height={presentation.viewBox.height}
        />
      </g>

      <g className="golf-map__terrain-layer">
        <rect
          className="golf-map__terrain-fill golf-map__terrain golf-map__terrain--rough"
          x="0"
          y="0"
          width={presentation.viewBox.width}
          height={presentation.viewBox.height}
        />
        {presentation.terrainPatches.map((patch) => (
          <ellipse
            key={patch.key}
            className={`golf-map__terrain-fill golf-map__terrain ${patch.className}`}
            cx={patch.x}
            cy={patch.y}
            rx={patch.radiusX}
            ry={patch.radiusY}
          />
        ))}
      </g>

      <g className="golf-map__terrain-pattern-layer">
        <rect
          className="golf-map__terrain-pattern golf-map__terrain-pattern--rough golf-map__terrain--rough"
          x="0"
          y="0"
          width={presentation.viewBox.width}
          height={presentation.viewBox.height}
          fill={`url(#${patternId(baseId, "rough")})`}
        />
        {presentation.terrainPatches.map((patch) => (
          <ellipse
            key={`${patch.key}-pattern`}
            className={`golf-map__terrain-pattern golf-map__terrain-pattern--${patch.terrain} ${patch.className}`}
            cx={patch.x}
            cy={patch.y}
            rx={patch.radiusX}
            ry={patch.radiusY}
            fill={`url(#${patternId(baseId, patch.terrain)})`}
          />
        ))}
      </g>

      {presentation.slopeRegions === undefined ? null : (
        <g
          className="golf-map__slope-region-layer"
          clipPath={`url(#${baseId}-slope-region-clip)`}
        >
          {presentation.slopeRegions.map((region) => (
            <g
              className="golf-map__slope-region"
              data-active-cells={region.cells
                .map((cell) => cell.coordinateLabel)
                .join(" ")}
              data-direction={region.direction}
              key={region.key}
            >
              <path
                className="golf-map__slope-region-mask"
                d={region.maskPath}
                data-cell-count={region.cells.length}
              />
              <path
                className="golf-map__slope-region-perimeter"
                d={region.perimeterPath}
              />
            </g>
          ))}
        </g>
      )}

      <g className="golf-map__grid-layer">
        <rect
          className="golf-map__grid-dots"
          x="0"
          y="0"
          width={presentation.viewBox.width}
          height={presentation.viewBox.height}
          fill={`url(#${baseId}-grid-pattern)`}
        />
        {/*
          No aria-label here: `role="img"` on the root svg makes this subtree
          presentational, so the origin statement lives in `<desc>` instead.
        */}
        <g className="golf-map__coordinate-label-layer">
          {presentation.coordinateLabels.map((label) => (
            <text
              key={label.key}
              x={label.x}
              y={label.y}
              className={`golf-map__coordinate-label golf-map__coordinate-label--${label.axis}`}
            >
              {label.text}
            </text>
          ))}
        </g>
      </g>

      <g className="golf-map__tree-layer">
        {presentation.trees.map((tree) => (
          <GolfTreeSymbol
            key={tree.key}
            x={tree.x}
            y={tree.y}
            size={presentation.markerSizes.tree}
          />
        ))}
      </g>

      {presentation.slopeRegions === undefined ? (
        <g className="golf-map__slope-layer">
          {presentation.slopes.map((slope) => (
            <GolfSlopeSymbol
              key={slope.key}
              x={slope.x}
              y={slope.y}
              size={presentation.markerSizes.slope}
              direction={slope.direction}
              rotation={slope.rotation}
            />
          ))}
        </g>
      ) : (
        <g className="golf-map__slope-region-arrow-layer">
          {presentation.slopeRegions.map((region) => (
            <GolfSlopeRegionArrowSymbol
              coordinateLabel={region.arrow.coordinateLabel}
              direction={region.direction}
              key={`${region.key}-arrow`}
              rotation={region.rotation}
              size={presentation.markerSizes.slope}
              x={region.arrow.x}
              y={region.arrow.y}
            />
          ))}
        </g>
      )}

      <g className="golf-map__marker-layer">
        <GolfTeeSymbol
          x={presentation.tee.x}
          y={presentation.tee.y}
          size={presentation.markerSizes.tee}
        />
        <GolfHoleSymbol
          x={presentation.hole.x}
          y={presentation.hole.y}
          size={presentation.markerSizes.hole}
        />
      </g>

      {presentation.routeSegments.length > 0 ? (
        <g className="golf-map__route-layer">
          {presentation.routeSegments.map((segment) => (
            <g className="golf-map__route-segment" key={segment.key}>
              <polyline
                points={segment.points
                  .map((point) => `${point.x},${point.y}`)
                  .join(" ")}
              />
              <text x={segment.numberX} y={segment.numberY}>
                {segment.strokeNumber}
              </text>
            </g>
          ))}
        </g>
      ) : null}
    </svg>
  );
}

export function GolfTerrainPatternDefinitions({
  id,
}: GolfTerrainPatternDefinitionsProps) {
  const safeId = requireExplicitId(id);

  return (
    <>
      <pattern
        id={patternId(safeId, "rough")}
        width="14"
        height="14"
        patternUnits="userSpaceOnUse"
        data-terrain="rough"
      >
        <circle
          className="golf-map__rough-texture-dot"
          cx="3"
          cy="4"
          r="1"
        />
        <circle
          className="golf-map__rough-texture-dot"
          cx="11"
          cy="10"
          r="0.8"
        />
      </pattern>
      <pattern
        id={patternId(safeId, "fairway")}
        width="8"
        height="8"
        patternUnits="userSpaceOnUse"
        data-terrain="fairway"
      >
        <rect
          className="golf-map__fairway-pattern-fill"
          width="8"
          height="8"
        />
      </pattern>
      <pattern
        id={patternId(safeId, "sand")}
        width="10"
        height="10"
        patternUnits="userSpaceOnUse"
        patternTransform="rotate(0)"
        data-terrain="sand"
      >
        <rect
          className="golf-map__sand-pattern-fill"
          width="10"
          height="10"
        />
        <path className="golf-map__sand-hatch" d="M -2 10 L 10 -2 M 2 12 L 12 2" />
      </pattern>
      <pattern
        id={patternId(safeId, "water")}
        width="16"
        height="10"
        patternUnits="userSpaceOnUse"
        data-terrain="water"
      >
        <rect
          className="golf-map__water-pattern-fill"
          width="16"
          height="10"
        />
        <path
          className="golf-map__water-wave"
          d="M 0 4 Q 4 1 8 4 T 16 4 M 0 9 Q 4 6 8 9 T 16 9"
        />
      </pattern>
    </>
  );
}

export function GolfTerrainSwatch({
  id,
  terrain,
  x = 0,
  y = 0,
  width = 40,
  height = 26,
}: GolfTerrainSwatchProps) {
  if (!(GOLF_TERRAINS as readonly string[]).includes(terrain)) {
    throw new RangeError("Golf terrain swatch requires a known terrain.");
  }
  const safeId = requireExplicitId(id);

  return (
    <g className={`golf-terrain-swatch golf-terrain-swatch--${terrain}`}>
      <defs>
        <GolfTerrainPatternDefinitions id={safeId} />
      </defs>
      <rect
        className={`golf-map__terrain-fill golf-map__terrain golf-map__terrain--${terrain}`}
        x={x}
        y={y}
        width={width}
        height={height}
      />
      <rect
        className={`golf-map__terrain-pattern golf-map__terrain-pattern--${terrain}`}
        x={x}
        y={y}
        width={width}
        height={height}
        fill={`url(#${patternId(safeId, terrain)})`}
      />
    </g>
  );
}

export function GolfTreeSymbol({ x, y, size }: GolfSymbolProps) {
  const canopyWidth = size * 0.62;
  const trunkWidth = size * 0.14;

  return (
    <g
      className="golf-map__tree"
      data-marker-size={size}
      transform={`translate(${x} ${y})`}
    >
      <path
        className="golf-map__tree-canopy"
        d={`M 0 ${-size} L ${canopyWidth} ${size * 0.28} H ${
          canopyWidth * 0.45
        } L ${canopyWidth * 0.78} ${size * 0.7} H ${
          -canopyWidth * 0.78
        } L ${-canopyWidth * 0.45} ${size * 0.28} H ${-canopyWidth} Z`}
      />
      <path
        className="golf-map__tree-trunk"
        d={`M ${-trunkWidth} ${size * 0.7} V ${size} H ${trunkWidth} V ${
          size * 0.7
        } Z`}
      />
    </g>
  );
}

export function GolfSlopeSymbol({
  x,
  y,
  size,
  direction,
  rotation,
}: GolfSlopeSymbolProps) {
  return (
    <g
      className="golf-map__slope"
      data-direction={direction}
      data-marker-size={size}
    >
      <path
        className="golf-map__slope-caret golf-map__slope-caret--halo"
        d={`M 0 ${-size} L ${size * 0.72} ${size * 0.72} L 0 ${
          size * 0.28
        } L ${-size * 0.72} ${size * 0.72} Z`}
        fill="currentColor"
        stroke="white"
        strokeWidth="2.5"
        strokeLinejoin="round"
        paintOrder="stroke fill"
        transform={`translate(${x} ${y}) rotate(${rotation})`}
      />
    </g>
  );
}

export function GolfSlopeRegionArrowSymbol({
  x,
  y,
  size,
  direction,
  rotation,
  coordinateLabel,
}: GolfSlopeRegionArrowSymbolProps) {
  const arrowPath = `M 0 ${size * 0.8} V ${-size} M ${-size * 0.62} ${
    -size * 0.32
  } L 0 ${-size} L ${size * 0.62} ${-size * 0.32}`;

  return (
    <g
      className="golf-map__slope-region-arrow"
      data-arrow-cell={coordinateLabel ?? `${x},${y}`}
      data-direction={direction}
      data-marker-size={size}
      transform={`translate(${x} ${y}) rotate(${rotation})`}
    >
      <path
        className="golf-map__slope-region-arrow-halo"
        d={arrowPath}
      />
      <path
        className="golf-map__slope-region-arrow-ink"
        d={arrowPath}
      />
    </g>
  );
}

export function GolfSlopeRegionLegendSymbol({
  x,
  y,
  size,
  direction,
  rotation,
  width = 36,
  height = 24,
}: GolfSlopeRegionLegendSymbolProps) {
  return (
    <g className="golf-map__slope-region golf-map__slope-region--legend">
      <rect
        className="golf-map__slope-region-mask"
        height={height}
        width={width}
        x={x - width / 2}
        y={y - height / 2}
      />
      <rect
        className="golf-map__slope-region-perimeter"
        height={height}
        width={width}
        x={x - width / 2}
        y={y - height / 2}
      />
      <GolfSlopeRegionArrowSymbol
        direction={direction}
        rotation={rotation}
        size={size}
        x={x}
        y={y}
      />
    </g>
  );
}

export function GolfTeeSymbol({ x, y, size }: GolfSymbolProps) {
  return (
    <g
      className="golf-map__marker golf-map__marker--tee"
      data-marker-size={size}
      transform={`translate(${x} ${y})`}
    >
      <circle className="golf-map__tee-ring" r={size} />
      <path
        className="golf-map__tee-mark"
        d={`M ${-size * 0.45} ${-size * 0.35} H ${size * 0.45} M 0 ${
          -size * 0.35
        } V ${size * 0.5}`}
      />
    </g>
  );
}

export function GolfHoleSymbol({ x, y, size }: GolfSymbolProps) {
  return (
    <g
      className="golf-map__marker golf-map__marker--hole"
      data-marker-size={size}
      transform={`translate(${x} ${y})`}
    >
      <circle className="golf-map__hole-cup" r={size * 0.72} />
      <path
        className="golf-map__hole-flag"
        d={`M 0 ${size * 0.3} V ${-size * 1.35} L ${size} ${
          -size
        } L 0 ${-size * 0.65}`}
      />
    </g>
  );
}

function patternId(baseId: string, terrain: GolfTerrain): string {
  return `${baseId}-${terrain}-pattern`;
}

const SAFE_EXPLICIT_ID = /^[A-Za-z][A-Za-z0-9_-]*$/;

function requireExplicitId(value: string): string {
  if (!SAFE_EXPLICIT_ID.test(value)) {
    throw new RangeError(
      "Golf map id must start with a letter and contain only letters, numbers, underscores, or hyphens.",
    );
  }
  return value;
}

function buildFallbackId(generatedId: string): string {
  const sanitized = generatedId
    .replace(/[^A-Za-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `golf-map-${sanitized === "" ? "generated" : sanitized}`;
}
