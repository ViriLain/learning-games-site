# Printable Golf Experience and Release Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the working Golf application flow into the approved Classroom Cartography printable game with complete two-mode rules, full-page holes, separate score columns, Speed Golf route keys, render-matrix coverage, documentation, and release verification.

**Architecture:** Keep gameplay and presentation separated. Pure presentation adapters produce SVG/layout data; focused React components render rules, maps, scorecards, and answer routes; Golf-specific screen/print classes override the shared worksheet shell without changing Symbol Grid or KenKen pagination.

**Tech Stack:** React 19, SVG, CSS print media, Vitest, Testing Library, vinext build/render checks, browser-based visual verification.

**Spec:** `docs/superpowers/specs/2026-07-25-printable-golf-puzzle-design.md`

**Prerequisites:** Both `2026-07-26-printable-golf-core.md` and `2026-07-26-printable-golf-application.md` are fully implemented and green.

---

## File Structure

- Create `site/components/worksheet/golf-rules.tsx` — printable legend and both rule modes.
- Create `site/components/worksheet/golf-scorecard.tsx` — separate Dice/Speed scoring table.
- Create `site/components/worksheet/golf-answer-key.tsx` — compact map, route overlay, stroke list.
- Modify `site/components/worksheet/golf-map.tsx` — final terrain patterns, coordinate labels, local icons, optional route overlay.
- Modify `site/components/worksheet/golf-worksheet.tsx` — final page order and answer behavior; remove the Plan 2 placeholder.
- Modify `site/components/worksheet/answer-key.tsx` — optional class hook only if needed for Golf layout.
- Create `site/tests/components/golf-worksheet.test.tsx`.
- Modify `site/tests/components/worksheet.test.tsx` only for shared AnswerKey regression coverage.
- Modify `site/app/globals.css`.
- Modify `site/app/print.css`.
- Modify `site/tests/render-matrix.test.tsx`.
- Modify `site/README.md`.
- Modify `README.md`.

Do not change Golf generation or movement rules in this plan unless a visual test exposes a genuine core defect; route such a defect back through a failing core test first.

### Task 1: Render the Complete Rules and Terrain Legend

**Files:**
- Create: `site/components/worksheet/golf-rules.tsx`
- Create: `site/tests/components/golf-worksheet.test.tsx`

- [ ] **Step 1: Write failing rules-page tests**

Render a fixed course and assert one `region` named “Golf rules and terrain legend” contains:

- ball/tee and hole markers;
- rough, fairway, slope, sand, water, and tree symbols;
- water crossing but no landing;
- trees are illegal landing points and may be crossed only from fairway;
- eight movement directions and one-space hole overshoot;
- draw a line for every stroke and circle each landing;
- tee uses its special rules rather than underlying terrain modifiers;
- exactly one-space overshoot completes the hole, while farther overshoots do
  not;
- slope forced roll, including that illegal exits invalidate the stroke and
  the forced move never chains through another slope;
- Dice: d6, fairway +1, sand −1, tee reroll/mandatory second roll, six course-wide mulligans, always-available one-space putt;
- Dice: a roll of 1 from sand produces a zero-space stroke;
- Speed: driver 6 from fairway, iron 3 normally/2 from sand, putter 1 from any legal point;
- the answer key gives one shortest Speed Golf route, while Dice par is a
  benchmark rather than a guaranteed score;
- seed and complete course code.
- separate, labeled Dice Golf and Speed Golf rule sections are present for the
  required two-column print layout.

Use role/text assertions rather than snapshots so wording omissions fail clearly.

- [ ] **Step 2: Run the test and verify RED**

Run:

```bash
cd site
npm run test:unit -- tests/components/golf-worksheet.test.tsx
```

Expected: FAIL because `GolfRules` does not exist.

- [ ] **Step 3: Implement `GolfRules`**

Render one print-page component:

```tsx
<section
  aria-label="Golf rules and terrain legend"
  className="golf-print-page golf-rules-page"
>
  <header>...</header>
  <div className="golf-rules-modes">...</div>
  <dl className="golf-terrain-legend">...</dl>
</section>
```

Use concise original wording from the approved spec; do not copy the reference notebook's typography or proprietary layout. Reuse the actual map marker components/pattern swatches so legend and holes cannot drift.

- [ ] **Step 4: Run rules tests, typecheck, and lint**

Run:

```bash
cd site
npm run test:unit -- tests/components/golf-worksheet.test.tsx
npm run typecheck
npm run lint
```

Expected: all pass.

- [ ] **Step 5: Commit**

```bash
git add site/components/worksheet/golf-rules.tsx site/tests/components/golf-worksheet.test.tsx
git commit -m "feat: add printable golf rules"
```

### Task 2: Finish Classroom Cartography Maps

**Files:**
- Modify: `site/lib/presentation/golf.ts`
- Modify: `site/components/worksheet/golf-map.tsx`
- Modify: `site/tests/presentation/golf.test.ts`
- Modify: `site/tests/components/golf-worksheet.test.tsx`
- Modify: `site/app/globals.css`

- [ ] **Step 1: Write failing final-map tests**

Assert:

- SVG layer groups appear in order: paper, terrain, terrain patterns/borders, grid, trees, slopes, tee/hole;
- every grid point is rendered after every terrain patch;
- rough/fairway/sand/water use distinct classes and pattern IDs;
- slope caret is a local SVG path with direction rotation, no box, and a white-halo class;
- tree, tee, and hole markers are explicit and larger than grid dots;
- sparse column/row coordinate labels include `A1` origin semantics;
- all IDs are instance-prefixed so nine maps produce no SVG ID collisions;
- `aria-labelledby` references local title/description IDs;
- compact mode retains all gameplay features for answer keys.
- every full-size hole page repeats the exact seed and complete course code.

Avoid brittle path-coordinate snapshots; assert stable semantic/class hooks and counts.

- [ ] **Step 2: Run presentation/map tests and verify RED**

Run:

```bash
cd site
npm run test:unit -- tests/presentation/golf.test.ts tests/components/golf-worksheet.test.tsx
```

Expected: FAIL on missing final layers/patterns.

- [ ] **Step 3: Extend the presentation adapter**

Add presentation fields for:

- scaled point coordinates with a fixed margin;
- ellipse patch geometry;
- coordinate labels;
- marker sizes;
- route segments/numbers for optional answer overlays.

Keep axis conversion in the adapter: data row 0 renders at the SVG bottom.

- [ ] **Step 4: Implement final SVG defs and layers**

Use inline `<pattern>` definitions:

- rough: sparse light texture;
- fairway: solid light fill;
- sand: diagonal hatch;
- water: horizontal wave lines.

Render dark grid dots above fills. Render the filled caret in black with a tight white SVG stroke/paint-order halo and no surrounding rectangle. Use local SVG tree shapes; do not load Iconify at runtime.

- [ ] **Step 5: Add screen styles**

Add Golf-specific CSS for:

- responsive map container;
- paper border and course metadata;
- terrain colors with accessible contrast;
- map sizing for Par 3/4/5;
- reduced motion compatibility.

Do not alter shared KenKen/Symbol Grid selectors unless a regression test covers the change.

- [ ] **Step 6: Run focused and complete component checks**

Run:

```bash
cd site
npm run test:unit -- tests/presentation/golf.test.ts tests/components/golf-worksheet.test.tsx
npm run test:unit -- tests/components/worksheet.test.tsx
npm run typecheck
npm run lint
```

Expected: all pass.

- [ ] **Step 7: Commit**

```bash
git add site/lib/presentation/golf.ts site/components/worksheet/golf-map.tsx site/tests/presentation/golf.test.ts site/tests/components/golf-worksheet.test.tsx site/app/globals.css
git commit -m "feat: render classroom golf maps"
```

### Task 3: Add the Dual-Mode Scorecard

**Files:**
- Create: `site/components/worksheet/golf-scorecard.tsx`
- Modify: `site/components/worksheet/golf-worksheet.tsx`
- Modify: `site/tests/components/golf-worksheet.test.tsx`

- [ ] **Step 1: Write failing scorecard tests**

For 1/3/6/9 holes, assert:

- one row per hole;
- Par column repeats selected par;
- separate Dice Golf Strokes, Dice +/−, Speed Golf Strokes, Speed +/− columns;
- totals row has correct total par;
- blank writing areas are visible but have screen-reader labels;
- six-mulligan tracker has exactly six marks and is identified as Dice-only;
- scorecard page repeats the exact seed and complete course code;
- scorecard follows all hole pages and precedes the answer key.

- [ ] **Step 2: Run test and verify RED**

Run:

```bash
cd site
npm run test:unit -- tests/components/golf-worksheet.test.tsx
```

Expected: FAIL because `GolfScorecard` is absent.

- [ ] **Step 3: Implement the semantic score table**

Use a real `<table>` with `<caption>`, column headers, row headers, and a totals row. Do not use CSS grid for tabular score data.

- [ ] **Step 4: Integrate page order**

`GolfWorksheet` order must be:

1. screen-only heading/controls;
2. `GolfRules`;
3. one `golf-hole-page` per hole;
4. `GolfScorecard`;
5. optional answer key.

Remove the Plan 2 developer placeholder.

- [ ] **Step 5: Run tests, typecheck, and lint**

Run:

```bash
cd site
npm run test:unit -- tests/components/golf-worksheet.test.tsx
npm run typecheck
npm run lint
```

Expected: all pass.

- [ ] **Step 6: Commit**

```bash
git add site/components/worksheet/golf-scorecard.tsx site/components/worksheet/golf-worksheet.tsx site/tests/components/golf-worksheet.test.tsx
git commit -m "feat: add golf course scorecard"
```

### Task 4: Add the Speed Golf Answer Key

**Files:**
- Create: `site/components/worksheet/golf-answer-key.tsx`
- Modify: `site/components/worksheet/golf-map.tsx`
- Modify: `site/components/worksheet/golf-worksheet.tsx`
- Modify: `site/components/worksheet/answer-key.tsx`
- Modify: `site/tests/components/golf-worksheet.test.tsx`
- Modify: `site/tests/components/worksheet.test.tsx`

- [ ] **Step 1: Write failing answer behavior tests**

Assert:

- no key or reveal toggle when `includeAnswerKey=false`;
- included key begins screen-hidden;
- existing “Show answers on screen” reveals it;
- every hole has one compact map with numbered route overlay;
- every hole entry states the selected par;
- stroke list includes club, direction, requested distance, slope effect, overshoot, and resolved coordinate;
- every answer-key page repeats the exact seed and complete course code;
- answer content remains in DOM while screen-hidden for print;
- shared Symbol Grid and KenKen answer behavior remains unchanged.

- [ ] **Step 2: Run answer tests and verify RED**

Run:

```bash
cd site
npm run test:unit -- tests/components/golf-worksheet.test.tsx tests/components/worksheet.test.tsx
```

Expected: Golf assertions fail; existing answer tests stay green.

- [ ] **Step 3: Implement `GolfAnswerKey`**

Compose the shared `AnswerKey`, compact `GolfMap route={solution}`, and an ordered stroke list. Add only an optional `className` prop to `AnswerKey` if needed:

```ts
interface AnswerKeyProps {
  readonly children: ReactNode;
  readonly className?: string;
  readonly visible: boolean;
}
```

Preserve existing output when `className` is omitted.

- [ ] **Step 4: Wire the saved answer preference**

Plan 2 temporarily forced `includeAnswerKey=false` in `GolfWorksheet`. Replace that placeholder behavior with the actual request preference and shared `WorksheetControls` toggle.

- [ ] **Step 5: Run answer/component checks**

Run:

```bash
cd site
npm run test:unit -- tests/components/golf-worksheet.test.tsx tests/components/worksheet.test.tsx tests/components/golf-flow.test.tsx
npm run typecheck
npm run lint
```

Expected: all pass.

- [ ] **Step 6: Commit**

```bash
git add site/components/worksheet/golf-answer-key.tsx site/components/worksheet/golf-map.tsx site/components/worksheet/golf-worksheet.tsx site/components/worksheet/answer-key.tsx site/tests/components/golf-worksheet.test.tsx site/tests/components/worksheet.test.tsx
git commit -m "feat: add speed golf route key"
```

### Task 5: Implement Letter-Page Pagination and Monochrome Print

**Files:**
- Modify: `site/app/print.css`
- Modify: `site/app/globals.css`
- Modify: `site/tests/components/golf-worksheet.test.tsx`
- Modify: `site/tests/render-matrix.test.tsx`

- [ ] **Step 1: Write failing page-structure and render-matrix tests**

Add a separate Golf render matrix:

```ts
const GOLF_RENDER_CASES = ([3, 4, 5] as const).flatMap((par) =>
  ([1, 3, 6, 9] as const).flatMap((holeCount) =>
    ([false, true] as const).map((includeAnswerKey) => ({
      par,
      holeCount,
      includeAnswerKey,
      seed: `matrix-${par}-${holeCount}`,
    })),
  ),
);
```

Assert all 24 combinations:

- one rules page;
- exactly `holeCount` hole pages;
- one scorecard page;
- answer-key presence matches preference;
- every full page has a unique `data-print-page`;
- map grid counts match par dimensions;
- all solution lengths equal par;
- complete course codes include par/count;
- every hole page, the scorecard page, and every answer-key page contains both
  the raw seed and complete course code;
- no Golf case changes the existing 48-case Symbol Grid/KenKen matrix.

- [ ] **Step 2: Run matrix tests and verify RED**

Run:

```bash
cd site
npm run test:unit -- tests/components/golf-worksheet.test.tsx tests/render-matrix.test.tsx
```

Expected: FAIL because Golf print page hooks/styles are incomplete.

- [ ] **Step 3: Add Golf-specific print CSS**

Inside `@media print`:

- hide the screen-only Golf heading/controls;
- size `.golf-print-page` to 7.25in × 10in safe area;
- force one page per rules/hole/scorecard;
- prevent blank trailing pages;
- keep terrain patterns in forced-color/monochrome output;
- ensure every grid dot and caret stays black;
- make answer pages break cleanly and use compact maps;
- render `.golf-rules-modes` as two equal columns with Dice Golf and Speed Golf
  kept in their respective columns;
- avoid shared `.worksheet-layout` multi-puzzle rules for Golf.

Use both modern `break-*` and legacy `page-break-*` where existing CSS does.

- [ ] **Step 4: Add screen page separation**

On screen, make rules, each hole, scorecard, and key readable paper cards with clear page boundaries. On mobile, allow horizontal SVG scaling without clipping coordinate labels.

- [ ] **Step 5: Run render matrix, all worksheet tests, and CSS lint**

Run:

```bash
cd site
npm run test:unit -- tests/components/golf-worksheet.test.tsx tests/render-matrix.test.tsx tests/components/worksheet.test.tsx
npm run typecheck
npm run lint
```

Expected: all pass.

- [ ] **Step 6: Commit**

```bash
git add site/app/print.css site/app/globals.css site/tests/components/golf-worksheet.test.tsx site/tests/render-matrix.test.tsx
git commit -m "feat: paginate printable golf courses"
```

### Task 6: Update Documentation and Recheck Rendered Output

**Files:**
- Modify: `site/README.md`
- Modify: `README.md`

- [ ] **Step 1: Confirm Plan 2 rendered-route coverage is green**

Run:

```bash
cd site
npm run build
npm run test:rendered
```

Expected: `/golf`, home Golf navigation, metadata, and existing puzzle routes
all pass. If Plan 2 did not leave these assertions in place, stop and repair
that plan before editing documentation.

- [ ] **Step 2: Update `site/README.md`**

Document:

- Golf as the third maintained Sites puzzle;
- Dice and Speed rules;
- Par 3/4/5 and 1/3/6/9 holes;
- raw seed versus complete course code;
- Speed-only answer routes;
- local generation/privacy;
- existing commands.

- [ ] **Step 3: Correct the root README authority boundary**

Lead with the maintained Sites app under `site/`. Move Flask instructions into a clearly labeled “Legacy Flask implementation” section. Update the product summary from two to three puzzle types without claiming Flask supports Golf.

- [ ] **Step 4: Run rendered and full static checks**

Run:

```bash
cd site
npm run build
npm run test:rendered
npm run typecheck
npm run lint
```

Expected: all pass.

- [ ] **Step 5: Commit**

```bash
git add site/README.md README.md
git commit -m "docs: document printable golf courses"
```

### Task 7: Perform Visual, Print, and Full Release Verification

**Files:**
- Modify only if verification exposes a defect, and then add a failing regression test first.

- [ ] **Step 1: Run the complete project gates fresh**

Run:

```bash
cd site
npm test
```

Expected: unit tests, typecheck, lint, production build, and rendered HTML all pass.

Run legacy regression gates because the root PR still ships Flask:

```bash
ruff check .
ruff format --check .
pytest -q
```

Expected: all pass; Golf adds no Flask behavior.

- [ ] **Step 2: Start the Sites app**

Run:

```bash
cd site
npm run dev -- --host 127.0.0.1 --port 4173 --strictPort
```

Use `@browser:control-in-app-browser` for the live journey.

- [ ] **Step 3: Verify screen journeys**

Check:

- home has three legible cards at desktop/tablet/mobile widths;
- `/golf` keyboard order and focus states;
- blank seed resolves and prints a complete code;
- pasting a complete code updates par/count and reproduces the same course;
- Par 3/4/5 maps fit and grid/slopes are unmistakable;
- 1/3/6/9 flow succeeds;
- new course and retry behavior;
- answer reveal;
- no console errors.

- [ ] **Step 4: Verify print media**

Inspect print preview or browser print-media emulation for:

- one rules page first;
- Dice Golf and Speed Golf rules render as two side-by-side columns on the
  rules page at Letter print width;
- one hole per page;
- scorecard after holes;
- optional key last;
- no clipped labels or blank pages;
- visible grid dots and filled-caret slopes;
- patterns distinguish terrain in grayscale/monochrome;
- nine-hole pagination.

Capture representative Par 3, 4, and 5 evidence. Do not claim visual completion from DOM tests alone.

- [ ] **Step 5: Run final verification after any visual fixes**

If any file changed during manual verification, rerun:

```bash
cd site
npm test
cd ..
ruff check .
ruff format --check .
pytest -q
git diff --check codex/github-cleanup...HEAD
git status --short
```

Expected: all green and worktree clean.

- [ ] **Step 6: Request independent code review**

Invoke `@superpowers:requesting-code-review` against base `581318c` (or the then-current `origin/codex/github-cleanup`) and current `HEAD`. Fix every Critical or Important finding through a failing test and rerun the full verification gate.

- [ ] **Step 7: Prepare the stacked PR handoff**

Invoke `@superpowers:finishing-a-development-branch`. Push `codex/golf-puzzle` and open a PR targeting `codex/github-cleanup`, clearly marking it as stacked on PR #1. Include:

- summary of both modes, exact-par seeded generation, and print output;
- course-code reproduction contract;
- fresh test/build/render/visual evidence;
- inherited Node CI `ErrorEvent` fix;
- instruction to retarget to `main` after PR #1 merges.
