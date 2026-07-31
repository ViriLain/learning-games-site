# Printable Golf Core Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a deterministic, browser-independent Golf rules engine that turns a versioned course code into exact-par, solvable holes with stable Speed Golf answer routes.

**Architecture:** Add a focused `site/lib/puzzles/golf/` package. Seed/course-code parsing resolves the permanent reproduction identity; integer-only terrain geometry feeds legal-move enumeration; a deterministic breadth-first solver validates par; a bounded constructive generator protects one putt-connected route and rejects candidates that violate the spec.

**Tech Stack:** TypeScript 5.9, Vitest 4, existing `RandomSource`/`Result` utilities, no new dependencies.

**Spec:** `docs/superpowers/specs/2026-07-25-printable-golf-puzzle-design.md`

---

## File Structure

- Create `site/lib/puzzles/golf/types.ts` — shared domain types only.
- Create `site/lib/puzzles/golf/seed.ts` — seed normalization, course-code parsing, hashing, identity creation, version dispatch input.
- Create `site/lib/puzzles/golf/terrain.ts` — integer ellipse membership, terrain precedence, coordinate/feature lookup.
- Create `site/lib/puzzles/golf/rules.ts` — Dice/Speed Golf legal strokes and shared path/landing rules.
- Create `site/lib/puzzles/golf/solver.ts` — deterministic BFS and answer-route reconstruction.
- Create `site/lib/puzzles/golf/generate.ts` — version-1 constructive candidates, acceptance checks, bounded retries, course dispatch.
- Create `site/tests/puzzles/golf-seed.test.ts`.
- Create `site/tests/puzzles/golf-terrain.test.ts`.
- Create `site/tests/puzzles/golf-rules.test.ts`.
- Create `site/tests/puzzles/golf-solver.test.ts`.
- Create `site/tests/puzzles/golf-generation.test.ts`.
- Modify `site/tests/puzzles/generation-timeout.test.ts` — add fixed Golf generation budgets.

Do not touch React, worker, CSS, or Flask files in this plan.

### Task 1: Lock Domain Types and the Course-Code Contract

**Files:**
- Create: `site/lib/puzzles/golf/types.ts`
- Create: `site/lib/puzzles/golf/seed.ts`
- Create: `site/tests/puzzles/golf-seed.test.ts`

- [ ] **Step 1: Write failing seed and course-code tests**

Cover:

```ts
expect(normalizeGolfSeed("  Café  ")).toBe("Café");
expect(normalizeGolfSeed("Cafe\u0301")).toBe("Café");
expect(parseGolfCourseInput("family-night", 4, 6)).toEqual({
  ok: true,
  value: {
    generatorVersion: 1,
    par: 4,
    holeCount: 6,
    seed: "family-night",
    courseCode: "g1-p4-h6:family-night",
  },
});
expect(parseGolfCourseInput("g1-p5-h9:club:night", 3, 1)).toMatchObject({
  ok: true,
  value: { par: 5, holeCount: 9, seed: "club:night" },
});
expect(parseGolfCourseInput("g2-p4-h6:family-night", 4, 6)).toEqual({
  ok: false,
  error: { code: "unsupported_version", generatorVersion: 2 },
});
expect(parseGolfCourseInput("g1-p4-h6:", 4, 6).ok).toBe(false);
```

Also assert:

- a partial prefix such as `g1-p4-family-night` remains an ordinary seed;
- control characters and more than 64 Unicode code points fail;
- case and internal spaces are preserved;
- `createGeneratedGolfSeed(() => 0xa4c91e2b)` returns `golf-a4c91e2b`;
- UTF-8 FNV-1a has literal expected values;
- per-hole derivation is stable and differs by one-based hole number;
- a 3-hole and 9-hole identity derive identical first-three hole seeds.

- [ ] **Step 2: Run the tests and verify RED**

Run:

```bash
cd site
npm run test:unit -- tests/puzzles/golf-seed.test.ts
```

Expected: FAIL because `lib/puzzles/golf/seed` and its exports do not exist.

- [ ] **Step 3: Add the minimum domain types**

Define exact unions/interfaces in `types.ts`:

```ts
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

export interface GolfCourseIdentity {
  readonly generatorVersion: GolfGeneratorVersion;
  readonly par: GolfPar;
  readonly holeCount: GolfHoleCount;
  readonly seed: string;
  readonly courseCode: string;
}
```

Add `GolfSeedFailure` with codes `invalid_seed`, `malformed_course_code`, and `unsupported_version`. Keep failures as data; do not throw for user input.

- [ ] **Step 4: Implement seed normalization and strict code parsing**

Implement:

```ts
export function normalizeGolfSeed(value: string): string;
export function parseGolfCourseInput(
  value: string,
  selectedPar: GolfPar,
  selectedHoleCount: GolfHoleCount,
): Result<GolfCourseIdentity, GolfSeedFailure>;
export function createGeneratedGolfSeed(
  createWord?: () => number,
): string;
export function hashGolfSeed(seed: string): number;
export function deriveGolfHoleSeed(seed: string, holeNumber: number): number;
```

Use `TextEncoder` plus 32-bit `Math.imul` FNV-1a. Split a complete course code at the first colon. Apply the 64-code-point limit with `[...normalized].length`, not UTF-16 `.length`.
When no callback is injected, `createGeneratedGolfSeed` must obtain its
32-bit word from `crypto.getRandomValues`; `Math.random` is not an accepted
production entropy source.

- [ ] **Step 5: Run seed tests and all core utility tests**

Run:

```bash
cd site
npm run test:unit -- tests/puzzles/golf-seed.test.ts tests/puzzles/random.test.ts
npm run typecheck
npm run lint
```

Expected: all selected tests, typecheck, and lint pass.

- [ ] **Step 6: Commit**

```bash
git add site/lib/puzzles/golf/types.ts site/lib/puzzles/golf/seed.ts site/tests/puzzles/golf-seed.test.ts
git commit -m "feat: add golf course identity"
```

### Task 2: Add Deterministic Terrain Geometry

**Files:**
- Modify: `site/lib/puzzles/golf/types.ts`
- Create: `site/lib/puzzles/golf/terrain.ts`
- Create: `site/tests/puzzles/golf-terrain.test.ts`

- [ ] **Step 1: Write failing terrain tests**

Create fixed holes that prove:

- coordinates are compared by value, not object identity;
- bounds are inclusive from `(0, 0)` through `(width - 1, height - 1)`;
- axis-aligned ellipse membership uses integer arithmetic;
- precedence is `water > sand > fairway > rough`;
- tee lookup returns special `tee`, independent of underlying rough;
- tree and slope point features override ordinary landing semantics;
- spreadsheet coordinates map bottom-left to `A1` and continue through `Q25`.

Use an integer ellipse assertion:

```ts
expect(pointInPatch({ column: 4, row: 5 }, patch)).toBe(true);
expect(pointInPatch({ column: 8, row: 5 }, patch)).toBe(false);
```

- [ ] **Step 2: Run the tests and verify RED**

Run:

```bash
cd site
npm run test:unit -- tests/puzzles/golf-terrain.test.ts
```

Expected: FAIL because terrain functions do not exist.

- [ ] **Step 3: Extend types with terrain and hole data**

Add:

```ts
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
```

- [ ] **Step 4: Implement integer-only terrain helpers**

Use the cross-multiplied ellipse equation:

```ts
dx * dx * ry * ry + dy * dy * rx * rx <= rx * rx * ry * ry
```

Export small functions:

```ts
coordinateKey()
sameCoordinate()
isInBounds()
pointInPatch()
terrainAt()
treeAt()
slopeAt()
formatGolfCoordinate()
```

Reject invalid radii and unsafe integer geometry with `RangeError`; generated/user-visible failures remain typed elsewhere.

- [ ] **Step 5: Run tests, typecheck, formatter, and linter**

Run:

```bash
cd site
npm run test:unit -- tests/puzzles/golf-terrain.test.ts
npm run typecheck
npm run lint
```

Record that no formatter script is configured for `site/`; do not add a
formatter dependency in this feature. Match the repository's existing style
manually.

- [ ] **Step 6: Commit**

```bash
git add site/lib/puzzles/golf/types.ts site/lib/puzzles/golf/terrain.ts site/tests/puzzles/golf-terrain.test.ts
git commit -m "feat: model golf course terrain"
```

### Task 3: Implement Shared Movement, Dice Golf, and Speed Golf Strokes

**Files:**
- Modify: `site/lib/puzzles/golf/types.ts`
- Create: `site/lib/puzzles/golf/rules.ts`
- Create: `site/tests/puzzles/golf-rules.test.ts`

- [ ] **Step 1: Write one failing test per movement behavior**

Cover all eight direction deltas, then isolate:

- Dice roll distance from 1–6;
- Dice fairway `+1`, sand `-1`, rough `0`, and tee `0` modifiers;
- a Dice roll of 1 from sand resolves as a legal zero-distance stroke;
- Dice one-space putts are available instead of using the roll;
- tee: iron 3 and putter 1, no driver;
- rough: iron 3 and putter 1;
- fairway: driver 6, iron 3, putter 1;
- sand: iron 2 and putter 1;
- water crossing allowed but water landing rejected;
- tree crossing allowed only from fairway;
- tree landing always rejected;
- exact hole is terminal;
- exactly one-space overshoot is terminal and resolves to the hole;
- a valid overshoot does not inspect the unused point beyond the hole for trees
  or illegal landing terrain;
- longer overshoot is non-terminal;
- direct slope landing adds one forced step;
- a direct slope landing whose forced step enters the hole completes the hole;
- a slope exit into water/tree/off-board/another slope rejects the stroke;
- forced movement does not chain;
- putting is available from every legal non-terminal point.

Tests must call the public legal-stroke API rather than internal predicates:

```ts
const moves = enumerateSpeedGolfStrokes(layout, layout.tee);
expect(moves).toContainEqual(
  expect.objectContaining({
    club: "iron",
    direction: "N",
    requestedDistance: 3,
  }),
);
```

- [ ] **Step 2: Run rules tests and verify RED**

Run:

```bash
cd site
npm run test:unit -- tests/puzzles/golf-rules.test.ts
```

Expected: FAIL because `rules.ts` does not exist.

- [ ] **Step 3: Add stroke/outcome types**

Model both aimed and resolved positions. Keep Speed and Dice metadata explicit
instead of pretending a die roll is a club:

```ts
export interface GolfStroke {
  readonly club: GolfClub;
  readonly direction: GolfDirection;
  readonly requestedDistance: number;
  readonly requestedLanding: GolfCoordinate;
  readonly resolvedLanding: GolfCoordinate;
  readonly slopeRoll: GolfDirection | null;
  readonly overshoot: boolean;
  readonly completesHole: boolean;
}

export type GolfDieRoll = 1 | 2 | 3 | 4 | 5 | 6;
export type GolfDiceTurnChoice =
  | { readonly kind: "roll"; readonly dieRoll: GolfDieRoll }
  | { readonly kind: "putt" };

export interface GolfDiceStroke extends Omit<GolfStroke, "club"> {
  readonly club: "die" | "putter";
  readonly dieRoll: GolfDieRoll | null;
  readonly terrainModifier: -1 | 0 | 1;
}
```

- [ ] **Step 4: Implement legal path evaluation**

Keep direction order literal and stable:

```ts
export const GOLF_DIRECTIONS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"] as const;
export const GOLF_CLUB_ORDER = ["driver", "iron", "putter"] as const;
```

Implement `enumerateSpeedGolfStrokes(layout, from)`,
`enumerateDiceGolfStrokes(layout, from, choice)`, and focused shared helpers.
Speed enumeration is club-major in `GOLF_CLUB_ORDER`, then direction-major in
`GOLF_DIRECTIONS`; unavailable clubs are skipped. Dice enumeration emits the
rolled shot in direction order for `{ kind: "roll", dieRoll }`, or the
one-space putt choices for `{ kind: "putt" }`. The discriminated choice makes
the player choose putting instead of rolling, never after seeing the roll.
Apply the tee's zero modifier before terrain lookup and clamp the sand `1 - 1`
result to zero.

Evaluate path trees only across points actually traversed before a legal
terminal hole. Check exact/one-space completion before inspecting the unused
requested landing point beyond the hole, so a tree beyond a valid overshoot
cannot reject it. Resolve a slope's single forced step through the same
hole-completion check, then reject illegal exit terrain; never apply a second
slope. Deduplicate outcomes only when all mode-specific answer metadata is
identical, preserving the first result from the documented order.

- [ ] **Step 5: Run rules and terrain suites**

Run:

```bash
cd site
npm run test:unit -- tests/puzzles/golf-rules.test.ts tests/puzzles/golf-terrain.test.ts
npm run typecheck
npm run lint
```

Expected: all pass with no warnings.

- [ ] **Step 6: Commit**

```bash
git add site/lib/puzzles/golf/types.ts site/lib/puzzles/golf/rules.ts site/tests/puzzles/golf-rules.test.ts
git commit -m "feat: implement speed golf movement"
```

### Task 4: Add the Deterministic Shortest-Route Solver

**Files:**
- Modify: `site/lib/puzzles/golf/types.ts`
- Create: `site/lib/puzzles/golf/solver.ts`
- Create: `site/tests/puzzles/golf-solver.test.ts`

- [ ] **Step 1: Write failing solver tests with handcrafted layouts**

Test:

- a straight Par 3 route is solved in exactly three strokes;
- an exact Par 4 dogleg reconstructs every stroke;
- water/tree obstacles force a longer route;
- an unreachable hole returns `null`;
- two equal routes choose the stable club/direction order;
- cycles do not revisit coordinates indefinitely;
- a low node budget throws `GolfSearchBudgetExhausted`;
- solution route `resolvedLanding` ends at the hole for one-space overshoot.

- [ ] **Step 2: Run solver tests and verify RED**

Run:

```bash
cd site
npm run test:unit -- tests/puzzles/golf-solver.test.ts
```

Expected: FAIL because the solver is absent.

- [ ] **Step 3: Implement BFS with predecessor reconstruction**

Export:

```ts
export class GolfSearchBudgetExhausted extends Error {}

export function solveGolfHole(
  layout: GolfHoleLayout,
  nodeBudget?: number,
): readonly GolfStroke[] | null;
```

Use `coordinateKey` for visited states, a queue with an index cursor instead of `shift()`, and a predecessor map containing the prior coordinate plus stroke. Terminal outcomes return immediately in stable enumeration order.
`GolfSearchBudgetExhausted` always propagates to the caller; it is never
converted to `null`, because budget exhaustion is not proof of
unsolvability.

- [ ] **Step 4: Run solver/rules tests and typecheck**

Run:

```bash
cd site
npm run test:unit -- tests/puzzles/golf-solver.test.ts tests/puzzles/golf-rules.test.ts
npm run typecheck
npm run lint
```

Expected: all pass.

- [ ] **Step 5: Commit**

```bash
git add site/lib/puzzles/golf/types.ts site/lib/puzzles/golf/solver.ts site/tests/puzzles/golf-solver.test.ts
git commit -m "feat: solve speed golf holes"
```

### Task 5: Generate Versioned Exact-Par Courses

**Files:**
- Modify: `site/lib/puzzles/golf/types.ts`
- Create: `site/lib/puzzles/golf/generate.ts`
- Create: `site/tests/puzzles/golf-generation.test.ts`
- Modify: `site/tests/puzzles/generation-timeout.test.ts`

- [ ] **Step 1: Write failing generator tests**

Use literal course identities and assert:

- same identity produces deep-equal courses;
- Par 3/4/5 use 13×17, 15×21, and 17×25 grids;
- each shortest stored route length equals selected par;
- every accepted hole satisfies all feature quotas/collision rules;
- an exported candidate acceptance function deterministically rejects a
  feature-invalid handcrafted layout;
- the same acceptance function rejects a handcrafted layout with no legal
  putt-only route as `invalid_features` before invoking the Speed solver;
- the same acceptance function rejects a solvable layout whose shortest route
  does not equal the requested par;
- solver node-budget exhaustion propagates and is not classified as an
  ordinary candidate rejection;
- every hole retains a putt-connected route;
- 1/3/6/9 counts are honored;
- increasing count preserves earlier holes;
- invalid runtime par/count/version throws before generation;
- `maxAttempts = 0` returns typed `retry_exhausted` with seed, hole, par, attempts;
- a fixed corpus such as `family-night`, `rainy:sunday`, and `Café` succeeds for all pars;
- generator version dispatch rejects unsupported versions.

- [ ] **Step 2: Run generation tests and verify RED**

Run:

```bash
cd site
npm run test:unit -- tests/puzzles/golf-generation.test.ts
```

Expected: FAIL because `generate.ts` does not exist.

- [ ] **Step 3: Add course and generation result types**

Add `GolfHole`, `GolfCourse`, and `GolfGenerationFailure`:

```ts
export interface GolfHole extends GolfHoleLayout {
  readonly holeNumber: number;
  readonly solution: readonly GolfStroke[];
}

export interface GolfCourse extends GolfCourseIdentity {
  readonly holes: readonly GolfHole[];
}

export interface GolfGenerationFailure {
  readonly code: "retry_exhausted";
  readonly seed: string;
  readonly holeNumber: number;
  readonly par: GolfPar;
  readonly attempts: number;
  readonly message: string;
}
```

- [ ] **Step 4: Implement constructive version-1 candidates**

For each hole:

1. Create a new `RandomSource` from `deriveGolfHoleSeed(seed, holeNumber)`.
2. Place tee low and hole high with Chebyshev separation in `[3p-2, 3p]`.
3. Protect every lattice point on one straight/diagonal putt route.
4. Generate integer ellipse patches away from protected landing points.
5. Place at least four trees and one valid non-chaining slope away from tee/hole.
6. Reject candidates failing explicit feature quotas.
7. Solve and accept only when `solution.length === par`.

Keep the random candidate builder private, but export a narrow deterministic
acceptance seam:

```ts
export function validateGolfCandidate(
  layout: GolfHoleLayout,
  expectedPar: GolfPar,
  solverNodeBudget?: number,
): Result<readonly GolfStroke[], GolfCandidateRejection>;
```

Use explicit rejection codes for `invalid_features` and `wrong_par`. A legal
putt-only route necessarily makes the layout Speed-solvable because Speed Golf
uses the same one-space putter, so an `unsolvable` candidate variant would be
unreachable dead contract. Let `GolfSearchBudgetExhausted` escape unchanged. Export
`generateGolfCourse(identity, maxAttempts = 250, solverNodeBudget = ...)` and
dispatch version 1 explicitly with an exhaustive `switch`.

- [ ] **Step 5: Calibrate the fixed corpus without weakening invariants**

Run:

```bash
cd site
npm run test:unit -- tests/puzzles/golf-generation.test.ts
```

If fixed seeds exhaust, adjust candidate placement probabilities or protected geometry. Do not increase the retry limit until the cause is understood, and never relax exact par or feature acceptance.

- [ ] **Step 6: Extend catastrophic timeout coverage**

Add Par 3/4/5 cases for one and nine holes. Use fixed identities and a Golf-specific catastrophic limit justified by a local timing sample. Do not reuse the 2-second limit blindly if nine validated holes legitimately need more, but keep the worker plan responsive.

- [ ] **Step 7: Run all puzzle tests, typecheck, and lint**

Run:

```bash
cd site
npm run test:unit -- tests/puzzles/golf-generation.test.ts tests/puzzles/generation-timeout.test.ts
npm run test:unit -- tests/puzzles
npm run typecheck
npm run lint
```

Expected: all pass.

- [ ] **Step 8: Commit**

```bash
git add site/lib/puzzles/golf site/tests/puzzles/golf-generation.test.ts site/tests/puzzles/generation-timeout.test.ts
git commit -m "feat: generate seeded golf courses"
```

### Task 6: Verify the Core Plan

**Files:**
- No production file changes expected.

- [ ] **Step 1: Run formatting checks available in the project**

Run:

```bash
cd site
npm run lint
npm run typecheck
```

Flag that no formatter script is configured in `site/package.json`; do not add a formatter dependency in this feature.

- [ ] **Step 2: Run the complete application gate**

Run:

```bash
cd site
npm run build
npm run test:rendered
npm test
```

Expected: zero failures across unit tests, typecheck, lint, production build,
and rendered HTML. This deliberately proves the core-only change preserves the
existing application.

- [ ] **Step 3: Inspect the diff for scope and whitespace**

Run:

```bash
git diff --check codex/github-cleanup...HEAD
git status --short
```

Expected: no whitespace errors and no uncommitted files.

- [ ] **Step 4: Record handoff facts for Plan 2**

Record the public Golf exports, fixed-seed timing, test count, and any deliberate deviations from this plan in the Plan 2 execution notes. Do not start worker/UI work until this core is green.
