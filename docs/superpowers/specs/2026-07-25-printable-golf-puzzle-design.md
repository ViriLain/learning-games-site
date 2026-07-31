# Printable Golf Puzzle Design

## Summary

Add Golf as the third puzzle type in the maintained Puzzle Worksheets Sites
application. A player prints a seeded course, draws each stroke on the grid,
and tries to reach each hole at or under par. Every course supports both Dice
Golf and Speed Golf without regenerating the maps.

The feature is implemented only in `site/`. The Flask application is a legacy
implementation and will not receive a parallel Golf port.

## Product Decisions

- Support both Dice Golf and Speed Golf on the same course.
- Generate 1, 3, 6, or 9 holes with one hole per printed page.
- Use Par 3, Par 4, or Par 5 as the only course-complexity control.
- Generate every course from a printable text seed.
- Include one shared rules/legend page and an optional answer key.
- Use the approved Classroom Cartography visual direction.
- Render slopes as a small filled caret centered on one grid point.
- Do not add a runtime dependency for icons; embed the approved caret as local
  SVG markup.

## Rules

### Shared Movement Rules

- The ball begins at the outlined tee marker and finishes at the filled hole
  marker.
- A stroke travels in a straight line in one of eight directions: north,
  northeast, east, southeast, south, southwest, west, or northwest.
- A player draws a line for each stroke and circles the final landing point.
- Water and trees are not legal landing points.
- Water may be crossed.
- Trees may be crossed only when the stroke begins on fairway.
- Landing directly on a slope moves the ball one additional grid space in the
  caret's direction. The roll is part of the same stroke.
- A stroke completes the hole when it reaches the hole exactly or reaches the
  grid point exactly one space beyond the hole on the same line. A stroke that
  passes the hole and ends two or more spaces beyond it does not complete the
  hole, though it may otherwise be a legal stroke.
- A one-space overshoot route step stores the requested landing point beyond
  the hole, resolves the terminal position to the hole coordinate, and marks
  the step as an overshoot. Completion is checked at the hole before evaluating
  the unused overshoot point as a landing point.
- The tee is a special starting point, not fairway or sand. Dice Golf applies
  no terrain distance modifier at the tee. Speed Golf allows an iron or putter
  from the tee, not a driver.
- A forced slope roll that leaves the board or ends on water or a tree is not a
  legal stroke.
- A slope triggers only when it is the direct landing point of a stroke. The
  forced one-space roll does not trigger another slope, and generated slopes
  may not roll onto another slope. A slope is therefore transient: the ball
  never begins a stroke on one, and the forced destination's terrain controls
  the next stroke.

### Dice Golf

- Choose between rolling for a normal hit and taking a one-space putt.
- A normal hit rolls a six-sided die to determine distance.
- Add one space when the stroke begins on fairway.
- Subtract one space when the stroke begins in sand. A roll of one therefore
  spends a stroke without moving; the player can choose to putt instead of
  rolling.
- When teeing off, the player may reroll once but must use the second roll.
- The player has six course-wide mulligans. A mulligan rerolls a normal hit,
  consumes one mulligan, and replaces the previous roll.
- A putt always moves exactly one space and receives no terrain modifier.

### Speed Golf

- Driver: move six spaces; available only when the stroke begins on fairway.
- Iron: move three spaces from tee, rough, or fairway; move two spaces when the
  stroke begins in sand.
- Putter: move one space from any legal landing point.

### Scoring

- The selected par applies to every generated hole in the course.
- Record strokes and score to par for each hole.
- The course scorecard has separate Dice Golf and Speed Golf stroke/score
  columns, allowing one or both modes to be recorded. Each mode totals par,
  strokes, and score to par independently.
- Six Dice Golf mulligans are shared across the course regardless of hole
  count, matching the source rules.

## Seed Contract

The form accepts an optional seed or complete course code with these rules:

- Trim leading and trailing whitespace.
- Normalize Unicode to NFC.
- Preserve case and visible internal spaces, but collapse each run of Unicode
  space separators to one plain space so printed codes remain authoritative.
- Reject control characters, line breaks, and values longer than 64 Unicode
  code points.
- If blank, create `golf-` followed by eight lowercase hexadecimal characters
  using `crypto.getRandomValues`.
- Print the normalized seed on the rules page, every hole, the scorecard, and
  answer-key pages.

Convert seed text to the existing 32-bit seeded random source with a documented
UTF-8 FNV-1a hash. Derive each hole independently by hashing
`<course-seed>#<one-based-hole-number>`. Adding more holes therefore preserves
all previously generated holes for the same seed and par.

Generator version 1 uses the complete course-code format
`g1-p<par>-h<hole-count>:<normalized-seed>`, for example
`g1-p4-h6:family-night`. The identity includes generator version, par, hole
count, and seed.

The rewritten deterministic generator described by this specification is the
first released `g1`/version 1 baseline. Three-hole canonical courses are locked
by UTF-8 FNV-1a fingerprints over their serialized course data:
`g1-lock-par-3` = `1561611790`, `g1-lock-par-4` = `1366270748`, and
`g1-lock-par-5` = `3057883332`. These compact fixtures detect any output change
to the released generator.

Submitting an unversioned seed such as `family-night` uses the currently
selected par and hole count and resolves to a complete code. Blank generation
similarly resolves to a code such as `g1-p4-h6:golf-a4c91e2b`. Submitting a
complete course code uses the embedded par and hole count, updates those form
controls before generation, and dispatches to the embedded generator version.

Parse a value as a course code only when it matches the complete, anchored
prefix `g<positive-integer>-p<3|4|5>-h<1|3|6|9>:`. Split at the first colon, so
the normalized seed may itself contain colons. An empty seed after the prefix
is invalid. The 64-code-point limit applies to the normalized seed, not the
prefix. A string that merely resembles part of a prefix remains an ordinary
seed. A syntactically complete code with an unsupported version is an error and
never falls back to the current generator.

Print both the seed and complete course code on all course materials. The
prefix is part of the reproduction identity but not part of the seed hash. The
initial implementation contains a version-dispatch boundary with the locked
generator version 1 implementation. Any later algorithm change that alters
generated course output must add a new generator version and retain dispatch
for version 1 rather than changing the meaning of existing `g1` course codes.

## Course Model

Create focused modules under `site/lib/puzzles/golf/`:

- `types.ts`: coordinates, directions, terrain, terrain patches, strokes,
  solved routes, generation settings, course data, and failures.
- `seed.ts`: normalization, validation, generated seed text, UTF-8 FNV-1a
  hashing, and per-hole derivation.
- `rules.ts`: legal stroke enumeration and terrain/path checks.
- `solver.ts`: deterministic breadth-first shortest-route solver for Speed
  Golf.
- `generate.ts`: deterministic hole and course generation with bounded retries.

A hole contains:

- grid width and height;
- tee and hole coordinates;
- ordered terrain patches;
- tree coordinates;
- slope coordinates and directions;
- the selected par;
- the solver's shortest Speed Golf route.

Terrain patches are ellipses or overlapping ellipse chains expressed in grid
coordinates. The same patches determine both point-level gameplay terrain and
the organic SVG shapes behind the grid. Terrain precedence is water, sand,
fairway, rough. Trees and slopes are point features layered over terrain. The
course owns the generator version, normalized seed, selected par, hole count,
and printable course code. Holes do not independently select generator
versions. Tee placement must resolve to rough before its special tee state is
applied. Slope-point terrain is visual only because a slope is never a starting
state.

Initial grid targets are:

| Par | Grid |
| --- | --- |
| 3 | 13 × 17 |
| 4 | 15 × 21 |
| 5 | 17 × 25 |

These dimensions may be reduced during implementation only if print-fit tests
prove that the listed sizes violate the existing Letter-page safe area. The
selected par and exact shortest-route requirement may not be weakened.

## Generation and Validation

For each hole:

1. Seed a dedicated random source from the course seed and hole number.
2. Place tee and hole far enough apart for the selected par.
3. Construct a candidate terrain layout with a connected intended corridor,
   fairway patches, rough, sand, water, trees, and slopes.
4. Preserve at least one putt-connected route for Dice Golf.
5. Run the Speed Golf breadth-first solver with the complete movement rules.
6. Accept only a candidate whose shortest route is exactly the selected par.
7. Apply the explicit feature and legibility acceptance criteria below.
8. Retry deterministically, up to 250 candidates per hole, bounded additionally
   by a wall-clock budget for the whole course so a slow device cannot walk the
   full retry budget into the Worker request timeout. The attempt cap is the
   primary bound and is what keeps a given seed reproducible; the time budget is
   a safety valve and reports a distinct, retryable failure.

Candidate tee and hole placement spans separations shorter than a clear
straight-line route needs, so some accepted holes only reach par by detouring
around hazards. Hazards are sampled along the tee-to-hole corridor rather than
away from it. Layouts that happen to satisfy par by construction are not
privileged over layouts that satisfy it through the solver: acceptance is
decided only by the criteria below.

Every accepted hole must satisfy all of these criteria:

- contain at least one fairway patch covering five grid points, one sand patch
  covering two grid points, one water patch covering three grid points, four
  trees, and one slope;
- keep tee, hole, tree, and slope coordinates distinct and in bounds;
- place the tee on underlying rough and the hole on a legal non-tree,
  non-water point;
- keep trees and slopes at least one grid space away from the tee and hole;
- give every slope an in-bounds, non-tree, non-water, non-slope exit;
- preserve a putt-connected Dice Golf route;
- produce a shortest Speed Golf solution exactly equal to the selected par.

Terrain patches may overlap because the documented precedence resolves their
gameplay and visual result. Point-feature collisions are never allowed. No
other undefined "feature reachability" or subjective legibility test is part
of candidate acceptance.

The solver explores coordinates as states and legal strokes as unit-cost
edges. Direction and club iteration order is fixed, so answer routes are stable
when multiple shortest solutions exist. The stored answer route includes the
club, direction, requested distance, any slope roll, and final coordinate for
each stroke.

Coordinates use spreadsheet-style notation. Columns run `A` from left to right;
rows run `1` from the bottom upward. `A1` is the bottom-left grid point, north
increases the row number, and east advances the column letter. Maps show sparse
edge labels, and answer-key landing points use this notation.

If the retry budget is exhausted, return a typed failure containing the course
seed, one-based hole number, selected par, and attempt count. Never lower par,
remove rules, or substitute an unvalidated hole.

## Application Flow

### Landing Page

Add a third Golf card to the puzzle picker. Update the responsive card grid and
copy from "Two ways" to "Three ways." The Golf preview uses a small grid,
tee/hole markers, terrain, and the filled-caret slope.

### Generator

Add `/golf` with the established generator-screen structure:

- Par 3, Par 4, or Par 5 segmented choice.
- 1, 3, 6, or 9 holes.
- Optional text seed or complete course code.
- Include-answer-key checkbox.
- Generate button, validation summary, progress announcement, failure panel,
  retry, and reset behavior.

Generation runs in the existing worker protocol. Extend the protocol with a
Golf request/response rather than adding a second worker abstraction.

When a blank seed is submitted, resolve and store the generated seed and
complete course code before starting the worker. A retry repeats that resolved
code. Returning to the form and submitting blank again creates a fresh seed.

The two generation failures are offered different actions, because they mean
different things. `retry_exhausted` is deterministic in (seed, par, holeCount),
so retrying the identical request cannot succeed; that panel offers only
"Adjust settings". `time_budget_exhausted` depends on device speed, so that
panel also offers "Try again" on the same resolved course code.

### Worksheet Screen

Display:

- course title, par, hole count, resolved seed, and complete course code;
- print controls and a new-course action;
- the rules/legend;
- every hole;
- course scorecard;
- optional answer key. When included at generation time, reuse the existing
  "Show answers on screen" worksheet control: the section begins visually
  hidden on screen, the control reveals it, and print includes it regardless of
  the screen toggle. When not included at generation time, render neither the
  section nor the reveal control.

Reuse the existing focus transition and live-region patterns so generation,
success, failure, and returning to the form are announced consistently.

## Printable Output

Print in this order:

1. One rules-and-terrain-legend page with Dice Golf and Speed Golf in two
   columns.
2. One Classroom Cartography hole per page.
3. A course scorecard.
4. Optional answer-key pages.

Each hole uses an SVG map sized inside the existing 7.25-inch-wide by
10-inch-high Letter-page safe area. Draw layers in this order:

1. paper background;
2. rough, fairway, sand, and water shapes;
3. terrain patterns and boundaries;
4. all grid points;
5. trees;
6. slopes;
7. tee and hole markers.

Grid points always render above terrain. The slope caret is solid black with a
tight white halo, has no surrounding box, and is visibly larger than a grid
dot but smaller than tree and tee/hole markers.

Color is never the only terrain signal:

- rough uses a light sparse texture;
- fairway uses a solid light fill;
- sand uses diagonal hatching;
- water uses horizontal wave lines;
- trees use explicit icons;
- slopes use directional carets.

The rules page repeats all symbols and patterns. Print tests must verify page
break structure and class hooks; browser inspection must verify Letter-page
fit and monochrome readability.

## Answer Key

The answer key is specifically a Speed Golf answer key because Dice Golf is
stochastic. Each hole shows:

- a compact copy of the map;
- a numbered route overlay;
- a stroke list containing club, direction, distance, slope effect, and landing
  coordinate;
- the selected par.

The rules page calls the route "one shortest Speed Golf route." It is a par
benchmark for Dice Golf, not a promise that every Dice Golf playthrough can
match par.

## Error Handling

- Seed errors are shown in a linked validation summary and beside the seed
  field.
- Unsupported course-code versions and malformed complete course codes are
  seed-field errors and never fall back to the current generator.
- Invalid par and hole-count values are rejected before generation even if a
  request bypasses the UI.
- Worker timeouts and disposal follow the existing typed failure paths.
- Generation exhaustion identifies the failed hole and seed, and offers the
  action that can actually help: settings adjustment for `retry_exhausted`,
  retry plus settings adjustment for `time_budget_exhausted`.
- A generator that never returns a result at all (Worker load failure, timeout,
  or disposal) is a distinct `unavailable` state. It keeps the form and its
  settings on screen with a retry action, rather than unwinding to the route
  error boundary and replacing the page.

## Testing

Follow test-driven development for every behavior.

### Unit Tests

- seed normalization, validation, generated format, complete course-code
  parsing, embedded par/count settings, hashing, derivation, version dispatch,
  unsupported versions, colons, empty coded seeds, and reproduction;
- terrain precedence and point classification;
- all eight directions;
- water crossing and landing rejection;
- tree crossing from fairway and rejection from other terrain;
- sand, fairway, and putt distances;
- tee terrain semantics, slope rolls, invalid slope exits, slopes entering the
  hole, and non-chaining slope behavior;
- exact-hole completion, one-space-overshoot terminal coordinates, and
  non-completing longer overshoots;
- deterministic shortest-route choice;
- unsolvable, wrong-par, and feature-acceptance rejection;
- stable generation for a fixed seed corpus across Par 3, 4, and 5;
- preservation of earlier holes when course length increases;
- 1, 3, 6, and 9-hole batching and typed exhaustion failures.

### Component and Integration Tests

- landing card, copy, semantics, and `/golf` navigation;
- form defaults, field validation, seed resolution, and request payload;
- generator progress, retry, reset, live regions, and focus management;
- worker request/response and timeout handling;
- rules and legend completeness;
- map layer hooks, slope icon, grid-point count, coordinate labels, and
  accessible map description;
- rules, hole, scorecard, and answer-key page ordering;
- separate Dice/Speed score columns;
- answer-key reveal behavior and print inclusion;
- all par/count render combinations.

### Verification

Run:

```bash
cd site
npm run test:unit
npm run typecheck
npm run lint
npm run build
npm run test:rendered
npm test
```

Also inspect representative Par 3, 4, and 5 courses in the browser and print
preview, including monochrome output and a nine-hole course.

## Documentation

- Update the root README to distinguish the maintained Sites application from
  the legacy Flask implementation.
- Update `site/README.md` with Golf, seed reproduction, rules, and commands.
- Describe Dice versus Speed rules in the user-facing rules page.
- Document that the answer key solves Speed Golf and that Dice Golf is
  stochastic.

## Implementation Plan Decomposition

This product spec is delivered through three sequential, separately reviewed
implementation plans rather than one oversized plan:

1. **Golf core:** seed/course-code contract, terrain classification, movement
   rules, shortest-route solver, deterministic exact-par generation, and unit
   tests. This plan produces a browser-independent TypeScript library.
2. **Application integration:** validation, worker protocol, batch generation,
   `/golf` form/screen, landing card, typed failures, accessibility behavior,
   and component/integration tests. This plan produces a complete on-screen
   course flow using a structural map renderer.
3. **Printable experience and release:** Classroom Cartography SVG rendering,
   rules/legend, scorecard, answer routes, print pagination and styles, render
   matrix, documentation, browser/print verification, and PR preparation.

Each plan must leave all prior tests green and produce independently testable
software. The stacked Golf PR contains all three completed plans.

## Git and Pull Request Strategy

GitHub `main` currently predates the Sites migration. Draft PR #1,
`codex/github-cleanup` into `main`, contains the maintained Sites application.
Create `codex/golf-puzzle` from `codex/github-cleanup` and open a stacked PR
against `codex/github-cleanup` so the review contains only Golf changes. After
PR #1 merges, retarget the Golf PR to `main` before merging it.

The Golf PR must include:

- the reviewed design and implementation plan;
- generator, solver, UI, print, and worker changes;
- tests and documentation;
- fresh verification results;
- no Flask Golf implementation and no unrelated refactor.
