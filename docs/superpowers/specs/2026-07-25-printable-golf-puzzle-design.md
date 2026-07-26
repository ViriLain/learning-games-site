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
  grid point one space beyond the hole on the same line. Completion is checked
  at the hole, before evaluating the unused overshoot point as a landing point.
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
- The course scorecard totals par, strokes, and score to par.
- Six Dice Golf mulligans are shared across the course regardless of hole
  count, matching the source rules.

## Seed Contract

The form accepts an optional seed or reproduction code with these rules:

- Trim leading and trailing whitespace.
- Normalize Unicode to NFC.
- Preserve case and internal spaces.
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

Generator version 1 uses the reproduction-code format `v1:<normalized-seed>`.
Submitting an unversioned seed such as `family-night` selects the current
generator and resolves to the printable code `v1:family-night`. Submitting a
versioned code dispatches to that version. Blank generation similarly resolves
to a code such as `v1:golf-a4c91e2b`.

Print both the seed and complete reproduction code on all course materials.
The version prefix is part of the reproduction identity but not part of the
seed hash. The initial implementation contains a version-dispatch boundary
with generator version 1. Future generation changes must add a new version and
retain dispatch for prior versions rather than silently changing existing
course codes. Unsupported versions produce a field-level error.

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

- generator version;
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
course owns the generator version, normalized seed, and printable reproduction
code. Tee placement must resolve to rough before its special tee state is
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
   fairway patches, rough, sand, water, trees, and zero or more slopes.
4. Preserve at least one putt-connected route for Dice Golf.
5. Run the Speed Golf breadth-first solver with the complete movement rules.
6. Accept only a candidate whose shortest route is exactly the selected par.
7. Reject candidates with unreachable feature states, slope exits onto another
   slope or an illegal point, fairway/sand under the tee, or illegible feature
   collisions.
8. Retry deterministically, up to 250 candidates per hole.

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
- Optional text seed or versioned reproduction code.
- Include-answer-key checkbox.
- Generate button, validation summary, progress announcement, failure panel,
  retry, and reset behavior.

Generation runs in the existing worker protocol. Extend the protocol with a
Golf request/response rather than adding a second worker abstraction.

When a blank seed is submitted, resolve and store the generated seed and
versioned reproduction code before starting the worker. "Try same settings"
repeats that resolved code. Returning to the form and submitting blank again
creates a fresh seed.

### Worksheet Screen

Display:

- course title, par, hole count, resolved seed, and reproduction code;
- print controls and a new-course action;
- the rules/legend;
- every hole;
- course scorecard;
- optional answer key, hidden on screen until requested but included in print
  when selected.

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
- Unsupported reproduction-code versions are seed-field errors and never fall
  back to the current generator.
- Invalid par and hole-count values are rejected before generation even if a
  request bypasses the UI.
- Worker timeouts and disposal follow the existing typed failure paths.
- Generation exhaustion identifies the failed hole and seed and offers retry
  or settings adjustment.
- Unexpected exceptions continue to the existing error boundary.

## Testing

Follow test-driven development for every behavior.

### Unit Tests

- seed normalization, validation, generated format, hashing, derivation,
  version dispatch, unsupported versions, and reproduction;
- terrain precedence and point classification;
- all eight directions;
- water crossing and landing rejection;
- tree crossing from fairway and rejection from other terrain;
- sand, fairway, and putt distances;
- tee terrain semantics, slope rolls, invalid slope exits, slopes entering the
  hole, and non-chaining slope behavior;
- exact-hole and one-space-overshoot completion;
- deterministic shortest-route choice;
- unsolvable and wrong-par rejection;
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
- answer-key visibility and print inclusion;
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
