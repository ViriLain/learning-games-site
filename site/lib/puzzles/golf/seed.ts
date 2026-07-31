import type { Result } from "../result";
import { createProductionSeed } from "../random";
import type {
  GolfCourseIdentity,
  GolfGeneratorVersion,
  GolfHoleCount,
  GolfPar,
  GolfSeedFailure,
} from "./types";

const CURRENT_GENERATOR_VERSION: GolfGeneratorVersion = 1;
const FNV1A_OFFSET_BASIS = 0x811c_9dc5;
const FNV1A_PRIME = 0x0100_0193;
const MAX_SEED_CODE_POINTS = 64;
/**
 * A course code is only useful if reading it off paper reproduces the course.
 * Format characters (zero-width spaces, bidi controls, BOM, soft hyphen) are
 * invisible in print but change the FNV-1a hash, so two visually identical
 * codes would otherwise build different courses. `Cc` covers the C0/C1
 * controls and `Zl`/`Zp` cover U+2028/U+2029.
 */
const PROHIBITED_SEED_CHARACTER = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u;
const COMPLETE_COURSE_CODE = /^g([1-9]\d*)-p([345])-h([1369]):(.*)$/u;

export function normalizeGolfSeed(value: string): string {
  return value.trim().normalize("NFC");
}

/**
 * True when `value` carries a complete, anchored course-code prefix. Callers use
 * this to decide whether the embedded par and hole count replace the selected
 * ones, without having to probe the parser with sentinel settings.
 */
export function isCompleteCourseCode(value: string): boolean {
  return COMPLETE_COURSE_CODE.test(normalizeGolfSeed(value));
}

export function isGolfPar(value: number): value is GolfPar {
  return value === 3 || value === 4 || value === 5;
}

export function isGolfHoleCount(value: number): value is GolfHoleCount {
  return value === 1 || value === 3 || value === 6 || value === 9;
}

export function parseGolfCourseInput(
  value: string,
  selectedPar: GolfPar,
  selectedHoleCount: GolfHoleCount,
): Result<GolfCourseIdentity, GolfSeedFailure> {
  const normalizedInput = normalizeGolfSeed(value);
  const courseCodeMatch = COMPLETE_COURSE_CODE.exec(normalizedInput);

  if (!courseCodeMatch) {
    return createCourseIdentity(
      normalizedInput,
      CURRENT_GENERATOR_VERSION,
      selectedPar,
      selectedHoleCount,
    );
  }

  const [, versionText, parText, holeCountText, rawSeed] = courseCodeMatch;
  const generatorVersion = Number(versionText);
  if (!Number.isSafeInteger(generatorVersion)) {
    return { ok: false, error: { code: "malformed_course_code" } };
  }
  if (generatorVersion !== CURRENT_GENERATOR_VERSION) {
    return {
      ok: false,
      error: { code: "unsupported_version", generatorVersion },
    };
  }

  const par = Number(parText);
  const holeCount = Number(holeCountText);
  if (!isGolfPar(par) || !isGolfHoleCount(holeCount)) {
    return { ok: false, error: { code: "malformed_course_code" } };
  }

  return createCourseIdentity(
    normalizeGolfSeed(rawSeed),
    CURRENT_GENERATOR_VERSION,
    par,
    holeCount,
  );
}

export function createGeneratedGolfSeed(createWord?: () => number): string {
  const word = (createWord ?? createProductionSeed)() >>> 0;
  return `golf-${word.toString(16).padStart(8, "0")}`;
}

export function hashGolfSeed(seed: string): number {
  let hash = FNV1A_OFFSET_BASIS;
  for (const byte of new TextEncoder().encode(seed)) {
    hash = Math.imul(hash ^ byte, FNV1A_PRIME) >>> 0;
  }
  return hash;
}

export function deriveGolfHoleSeed(seed: string, holeNumber: number): number {
  if (!Number.isSafeInteger(holeNumber) || holeNumber < 1) {
    throw new RangeError("Golf hole number must be a positive safe integer.");
  }

  return hashGolfSeed(`${seed}#${holeNumber}`);
}

/**
 * Re-targets an already-validated seed at a different par and hole count.
 * Seed validity does not depend on either, so callers that have parsed the
 * seed once must not parse it again just to change them.
 */
export function buildGolfCourseIdentity(
  validatedSeed: string,
  par: GolfPar,
  holeCount: GolfHoleCount,
): GolfCourseIdentity {
  return {
    generatorVersion: CURRENT_GENERATOR_VERSION,
    par,
    holeCount,
    seed: validatedSeed,
    courseCode: formatCourseCode(
      CURRENT_GENERATOR_VERSION,
      par,
      holeCount,
      validatedSeed,
    ),
  };
}

function createCourseIdentity(
  seed: string,
  generatorVersion: GolfGeneratorVersion,
  par: GolfPar,
  holeCount: GolfHoleCount,
): Result<GolfCourseIdentity, GolfSeedFailure> {
  if (!isValidSeed(seed)) {
    return { ok: false, error: { code: "invalid_seed" } };
  }

  return {
    ok: true,
    value: {
      generatorVersion,
      par,
      holeCount,
      seed,
      courseCode: formatCourseCode(generatorVersion, par, holeCount, seed),
    },
  };
}

function formatCourseCode(
  generatorVersion: GolfGeneratorVersion,
  par: GolfPar,
  holeCount: GolfHoleCount,
  seed: string,
): string {
  return `g${generatorVersion}-p${par}-h${holeCount}:${seed}`;
}

function isValidSeed(seed: string): boolean {
  return (
    seed.length > 0 &&
    [...seed].length <= MAX_SEED_CODE_POINTS &&
    !PROHIBITED_SEED_CHARACTER.test(seed)
  );
}
