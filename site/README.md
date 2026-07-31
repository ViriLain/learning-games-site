# Puzzle Worksheets site

This is the maintained Puzzle Worksheets app. It generates three kinds of
printable puzzles:

- **Symbol Grid** — deduce hidden symbol values from row and column sums.
- **KenKen** — complete arithmetic cages within a Latin-square grid.
- **Golf** — play a seeded course with either Dice Golf or deterministic Speed
  Golf rules.

Puzzle generation runs locally in the app. The site requires no authentication
or persistent storage, and it does not send puzzle data to a server.

## Routes

| Route | Purpose |
| --- | --- |
| `/` | Puzzle picker |
| `/symbol-grid` | Symbol Grid generator |
| `/kenken` | KenKen generator |
| `/golf` | Golf course generator |

## Printable Golf

Golf supports Par 3, 4, and 5 courses with 1, 3, 6, or 9 holes. Each worksheet
prints one rules and terrain-legend page, one page per hole, a dual-mode
scorecard, and optional per-hole Speed Golf answer pages. The raw seed and full
course code appear on the rules page, every hole page, the scorecard, and every
included answer page.

Both modes use eight-direction movement. Water may be crossed but not landed
in; trees cannot be landed on and may be crossed only when starting from the
fairway. Current g2 courses use broad connected slope regions: every tinted
grid dot is active, and landing on one follows the region arrow one space. That
movement may chain through tinted dots for at most three forced spaces. Flat
ground or sand stops the roll, and reaching the hole completes it. Older g1
courses retain their point slopes, which force one additional space without
chaining. Landing exactly on the hole or overshooting it by exactly one space
completes a hole.

### Dice Golf

Roll a d6 for stroke distance. Fairway adds 1, sand subtracts 1, and tee shots
may be rerolled but must use the second result. A course has six mulligans. A
one-space putt is always available instead of rolling.

### Speed Golf

Choose a club for each stroke:

- Driver: 6 spaces, only from fairway.
- Iron: 3 spaces normally or 2 from sand.
- Putter: 1 space from any legal point.

The optional answer key shows one deterministic shortest Speed Golf route with
exactly the selected par in strokes. Dice Golf remains stochastic, so par is a
benchmark rather than a guaranteed Dice score.

### Seeds and course codes

A raw seed uses the currently selected par and hole count. A complete code has
this format:

```text
g2-p<3|4|5>-h<1|3|6|9>:<seed>
```

For example, `g2-p4-h6:family-night` restores generator version 2, Par 4, and
six holes. The same complete code regenerates the same course. Pasting a
complete code overrides the selected par and hole count with the values
embedded in the code. Leaving the field blank creates a current-version seed
such as `golf-1a2b3c4d`.

Generator version 2 is the current broad-slope-region topology. Generator
version 1 is the frozen point-slope baseline: old codes such as
`g1-p4-h6:family-night` still reproduce their original courses. Canonical g1
compatibility courses and g2 baseline courses are fingerprinted in the test
suite, so future algorithm changes that alter course output must use a new
generator version and retain versioned dispatch for both g1 and g2. Existing
course codes must never silently change meaning.

Seeds are NFC-normalized and trimmed. Case and visible internal spaces are
preserved, but each run of Unicode space separators collapses to one plain
space so a code read from paper cannot hide a different hash. Seeds must contain
no control characters and are limited to 64 Unicode code points.

A course code whose generator version is not 1 or 2 is reported as an
unsupported version rather than silently falling back to the current
generator. A value shaped like a course code but carrying malformed metadata
is reported as a bad code rather than as seed text.

### When generation fails

Each hole is searched for up to 250 candidate layouts, and a whole course is
also bounded by a wall-clock budget so a slow device cannot stall the page.
The two failures are reported differently because only one of them is worth
retrying:

- **Search exhausted** — deterministic in the generator version, seed, par, and
  hole count, so the same request always fails the same way. The worksheet
  screen offers only "Adjust settings".
- **Ran out of time** — depends on device speed, not on the seed, so the screen
  offers "Try again".

### Print and accessibility

Terrain uses distinct patterns as well as color so maps remain legible in
grayscale. G2 slope regions pair a light tint with a dashed perimeter and one
arrow for each active region. Each SVG map has an accessible title and spatial
description, coordinates use `A1` at the bottom-left, and the scorecard is a
semantic table. Generation status and focus use the same live-region and
focus-management behavior as the other puzzle generators.

## Development

Requires Node.js `>=22.13.0`.

```bash
npm install
npm run dev
npm run test:unit
npm run typecheck
npm run lint
npm run build
npm test
```

`npm test` runs unit tests, type checking, linting, a production build, and
rendered-route checks. Render coverage includes a separate 24-case Golf matrix
across par, hole count, and answer-key choices; the canonical Symbol Grid and
KenKen matrix remains 48 cases.

### Generation benchmark

The generation benchmark exercises the same module Worker used by the app:

```bash
npm run bench:build
npm run bench:serve -- --host 127.0.0.1
```

Open the preview URL and wait for `#benchmark-results` to report
`data-status="pass"`. The JSON includes each workload's deterministic base
identity or preset/count details, P95 and maximum round-trip times, threshold
checks, and generation failures. Every Golf warm-up and sample derives a
distinct deterministic seed and matching complete course code from that base
identity.

**Run it in an ordinary browser.** The benchmark calibrates the host engine
before timing anything and reports the factor under `engineCalibration`.
Instrumented and automation-driven browsers execute plain integer JavaScript
roughly 40x slower than a release engine, which turns every threshold into a
false failure. A run on an engine more than 4x slower than the reference
reports `data-status="inconclusive"` rather than `"fail"`, because its latency
numbers say nothing about what a user experiences.

Current g2 Golf coverage includes one-hole Par 3, 4, and 5 courses plus a
nine-hole Par 5 worst case. One-hole Golf workloads require P95 at most 150 ms
and every sample at most 400 ms. The nine-hole workload requires P95 at most
500 ms and every sample at most 1,500 ms. Existing Symbol Grid and KenKen
thresholds remain 75 ms P95 for count one, 100 ms P95 for Expert count four,
and 200 ms for every sample.

The project keeps the vinext/Vite worker build and `.openai/hosting.json` Sites
configuration. The hosting declaration intentionally leaves D1 and R2 unset.
