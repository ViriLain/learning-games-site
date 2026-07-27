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
fairway. A slope forces one additional space without chaining. Landing exactly
on the hole or overshooting it by exactly one space completes a hole.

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
g1-p<3|4|5>-h<1|3|6|9>:<seed>
```

For example, `g1-p4-h6:family-night` restores generator version 1, Par 4, and
six holes. The same complete code regenerates the same course. Pasting a
complete code overrides the selected par and hole count with the values
embedded in the code. Leaving the field blank creates a seed such as
`golf-1a2b3c4d`.

Seeds are trimmed and NFC-normalized. They preserve case and internal spaces,
must contain no control characters, and are limited to 64 Unicode code points.

### Print and accessibility

Terrain uses distinct patterns as well as color so maps remain legible in
grayscale. Each SVG map has an accessible title and spatial description,
coordinates use `A1` at the bottom-left, and the scorecard is a semantic table.
Generation status and focus use the same live-region and focus-management
behavior as the other puzzle generators.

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

The project keeps the vinext/Vite worker build and `.openai/hosting.json` Sites
configuration. The hosting declaration intentionally leaves D1 and R2 unset.
