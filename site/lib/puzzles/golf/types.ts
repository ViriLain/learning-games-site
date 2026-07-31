import type { Result } from "../result";

export type GolfPar = 3 | 4 | 5;

export type GolfHoleCount = 1 | 3 | 6 | 9;

export type GolfGeneratorVersion = 1 | 2;

export type GolfDirection = "N" | "NE" | "E" | "SE" | "S" | "SW" | "W" | "NW";

export type GolfTerrain = "rough" | "fairway" | "sand" | "water";

export type GolfClub = "driver" | "iron" | "putter";

export interface GolfCoordinate {
  readonly column: number;
  readonly row: number;
}

export interface GolfStroke {
  readonly club: GolfClub;
  readonly direction: GolfDirection;
  readonly requestedDistance: number;
  readonly requestedLanding: GolfCoordinate;
  readonly resolvedLanding: GolfCoordinate;
  readonly slopeRoll: GolfDirection | null;
  /** Ordered forced steps for chained slopes. Omitted by the frozen g1 model. */
  readonly slopeRolls?: readonly GolfDirection[];
  readonly overshoot: boolean;
  readonly completesHole: boolean;
}

export type GolfDieRoll = 1 | 2 | 3 | 4 | 5 | 6;

export type GolfDiceTurnChoice =
  | { readonly kind: "roll"; readonly dieRoll: GolfDieRoll }
  | { readonly kind: "putt" };

export type GolfDiceStroke = Omit<GolfStroke, "club"> &
  (
    | {
        readonly club: "die";
        readonly dieRoll: GolfDieRoll;
        readonly terrainModifier: -1 | 0 | 1;
      }
    | {
        readonly club: "putter";
        readonly dieRoll: null;
        readonly terrainModifier: 0;
      }
  );

export interface GolfTerrainPatch {
  readonly terrain: Exclude<GolfTerrain, "rough">;
  readonly center: GolfCoordinate;
  readonly radiusColumns: number;
  readonly radiusRows: number;
}

export interface GolfSlope {
  readonly position: GolfCoordinate;
  readonly direction: GolfDirection;
}

export interface GolfSlopeRegion {
  readonly cells: readonly GolfCoordinate[];
  readonly direction: GolfDirection;
}

interface GolfHoleLayoutBase {
  readonly width: number;
  readonly height: number;
  readonly tee: GolfCoordinate;
  readonly hole: GolfCoordinate;
  readonly terrainPatches: readonly GolfTerrainPatch[];
  readonly trees: readonly GolfCoordinate[];
  readonly par: GolfPar;
}

export interface GolfVersionOneHoleLayout extends GolfHoleLayoutBase {
  /** Frozen g1 point slopes. */
  readonly slopes: readonly GolfSlope[];
  readonly slopeRegions?: never;
}

export interface GolfVersionTwoHoleLayout extends GolfHoleLayoutBase {
  readonly slopes?: never;
  /** Canonical g2 slope masks. */
  readonly slopeRegions: readonly GolfSlopeRegion[];
}

export type GolfHoleLayout =
  | GolfVersionOneHoleLayout
  | GolfVersionTwoHoleLayout;

export interface GolfCourseIdentity {
  readonly generatorVersion: GolfGeneratorVersion;
  readonly par: GolfPar;
  readonly holeCount: GolfHoleCount;
  readonly seed: string;
  readonly courseCode: string;
}

export type GolfHole = GolfHoleLayout & {
  readonly holeNumber: number;
  readonly solution: readonly GolfStroke[];
};

export interface GolfCourse extends GolfCourseIdentity {
  readonly holes: readonly GolfHole[];
}

export type GolfCandidateFeatureIssue =
  | "invalid_dimensions"
  | "invalid_par"
  | "invalid_terrain_patch"
  | "invalid_point_feature"
  | "duplicate_point_feature"
  | "invalid_endpoint_placement"
  | "insufficient_fairway"
  | "insufficient_sand"
  | "insufficient_water"
  | "insufficient_trees"
  | "insufficient_slopes"
  | "insufficient_slope_regions"
  | "tee_not_on_rough"
  | "illegal_hole"
  | "feature_too_close_to_endpoint"
  | "invalid_slope_region"
  | "invalid_slope_exit"
  | "no_slope_interaction"
  | "no_putt_route";

export type GolfCandidateRejection =
  | {
      readonly code: "invalid_features";
      readonly reasons: readonly GolfCandidateFeatureIssue[];
    }
  | {
      readonly code: "wrong_par";
      readonly expectedPar: GolfPar;
      readonly actualPar: number;
    };

interface GolfGenerationFailureBase {
  readonly seed: string;
  readonly holeNumber: number;
  readonly par: GolfPar;
  readonly attempts: number;
  readonly message: string;
}

/**
 * The candidate budget ran out. Generation is deterministic in
 * (generatorVersion, seed, par, holeCount), so repeating the same request
 * reproduces this exactly — only different settings can succeed.
 */
export interface GolfRetryExhaustedFailure extends GolfGenerationFailureBase {
  readonly code: "retry_exhausted";
}

/**
 * The wall-clock safety valve fired before the candidate budget did. This
 * depends on device speed rather than the seed, so the same request may succeed
 * on a retry.
 */
export interface GolfTimeBudgetExhaustedFailure
  extends GolfGenerationFailureBase {
  readonly code: "time_budget_exhausted";
  readonly elapsedMs: number;
}

export type GolfGenerationFailure =
  | GolfRetryExhaustedFailure
  | GolfTimeBudgetExhaustedFailure;

export type GolfGenerationResult = Result<GolfCourse, GolfGenerationFailure>;

export type GolfSeedFailure =
  | { readonly code: "invalid_seed" }
  | { readonly code: "malformed_course_code" }
  | {
      readonly code: "unsupported_version";
      readonly generatorVersion: number;
    };
