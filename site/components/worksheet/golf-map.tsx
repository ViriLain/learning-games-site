import { useId } from "react";

import { buildGolfHolePresentation } from "../../lib/presentation/golf";
import type { GolfHole } from "../../lib/puzzles/golf/types";

export interface GolfMapProps {
  readonly hole: GolfHole;
  readonly id?: string;
}

export function GolfMap({ hole, id }: GolfMapProps) {
  const generatedId = useId();
  const baseId =
    id === undefined ? buildFallbackId(generatedId) : requireExplicitId(id);
  const titleId = `${baseId}-title`;
  const descriptionId = `${baseId}-description`;
  const presentation = buildGolfHolePresentation(hole);

  return (
    <svg
      className="golf-map"
      role="img"
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      viewBox={presentation.viewBox.value}
    >
      <title id={titleId}>{presentation.title}</title>
      <desc id={descriptionId}>{presentation.description}</desc>

      <g className="golf-map__terrain-layer">
        {presentation.terrainPatches.map((patch) => (
          <ellipse
            key={patch.key}
            className={`golf-map__terrain ${patch.className}`}
            cx={patch.x}
            cy={patch.y}
            rx={patch.radiusX}
            ry={patch.radiusY}
          />
        ))}
      </g>

      <g className="golf-map__grid-layer">
        {presentation.gridPoints.map((point) => (
          <circle
            key={point.key}
            className="golf-map__grid-dot"
            cx={point.x}
            cy={point.y}
            r="1.75"
            fill="currentColor"
          />
        ))}
      </g>

      <g className="golf-map__tree-layer" fill="currentColor">
        {presentation.trees.map((tree) => (
          <g
            key={tree.key}
            className="golf-map__tree"
            transform={`translate(${tree.x} ${tree.y})`}
          >
            <path
              d="M 0 -9 L 7 3 H 3 L 8 9 H -8 L -3 3 H -7 Z"
              fill="currentColor"
            />
            <path
              d="M -1.5 9 V 13 H 1.5 V 9 Z"
              fill="currentColor"
            />
          </g>
        ))}
      </g>

      <g className="golf-map__slope-layer">
        {presentation.slopes.map((slope) => (
          <g key={slope.key} className="golf-map__slope">
            <path
              className="golf-map__slope-caret"
              d="M 0 -8 L 6 5 L 0 2 L -6 5 Z"
              fill="currentColor"
              transform={`translate(${slope.x} ${slope.y}) rotate(${slope.rotation})`}
            />
          </g>
        ))}
      </g>

      <g className="golf-map__marker-layer">
        <circle
          className="golf-map__marker golf-map__marker--tee"
          cx={presentation.tee.x}
          cy={presentation.tee.y}
          r="6"
          fill="none"
          stroke="currentColor"
        />
        <circle
          className="golf-map__marker golf-map__marker--hole"
          cx={presentation.hole.x}
          cy={presentation.hole.y}
          r="5"
          fill="currentColor"
        />
      </g>
    </svg>
  );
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
