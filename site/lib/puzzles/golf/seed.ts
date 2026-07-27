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
const PROHIBITED_SEED_CHARACTER =
  /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/u;
const COMPLETE_COURSE_CODE = /^g([1-9]\d*)-p([345])-h([1369]):(.*)$/u;

export function normalizeGolfSeed(value: string): string {
  return value.trim().normalize("NFC");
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
      courseCode: `g${generatorVersion}-p${par}-h${holeCount}:${seed}`,
    },
  };
}

function isValidSeed(seed: string): boolean {
  return (
    seed.length > 0 &&
    [...seed].length <= MAX_SEED_CODE_POINTS &&
    !PROHIBITED_SEED_CHARACTER.test(seed)
  );
}

function isGolfPar(value: number): value is GolfPar {
  return value === 3 || value === 4 || value === 5;
}

function isGolfHoleCount(value: number): value is GolfHoleCount {
  return value === 1 || value === 3 || value === 6 || value === 9;
}
