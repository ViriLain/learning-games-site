export type GolfPar = 3 | 4 | 5;

export type GolfHoleCount = 1 | 3 | 6 | 9;

export type GolfGeneratorVersion = 1;

export type GolfDirection = "N" | "NE" | "E" | "SE" | "S" | "SW" | "W" | "NW";

export type GolfTerrain = "rough" | "fairway" | "sand" | "water";

export type GolfClub = "driver" | "iron" | "putter";

export interface GolfCoordinate {
  readonly column: number;
  readonly row: number;
}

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

export interface GolfHoleLayout {
  readonly width: number;
  readonly height: number;
  readonly tee: GolfCoordinate;
  readonly hole: GolfCoordinate;
  readonly terrainPatches: readonly GolfTerrainPatch[];
  readonly trees: readonly GolfCoordinate[];
  readonly slopes: readonly GolfSlope[];
  readonly par: GolfPar;
}

export interface GolfCourseIdentity {
  readonly generatorVersion: GolfGeneratorVersion;
  readonly par: GolfPar;
  readonly holeCount: GolfHoleCount;
  readonly seed: string;
  readonly courseCode: string;
}

export type GolfSeedFailure =
  | { readonly code: "invalid_seed" }
  | { readonly code: "malformed_course_code" }
  | {
      readonly code: "unsupported_version";
      readonly generatorVersion: number;
    };
