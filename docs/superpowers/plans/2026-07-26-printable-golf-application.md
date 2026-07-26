# Printable Golf Application Integration Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Integrate the green Golf core into the maintained Sites app with validated form controls, worker generation, accessible state transitions, a `/golf` route, landing navigation, and a complete on-screen course flow.

**Architecture:** Reuse the existing generator form/screen/hook and shared generation worker patterns. Golf resolves a complete course identity before the worker, transports one course as a one-item generated batch to avoid refactoring the shared hook, and renders a semantic structural SVG that the print plan will polish without changing gameplay data.

**Tech Stack:** Next 16, React 19, TypeScript 5.9, Vitest, Testing Library, existing vinext/Vite worker.

**Spec:** `docs/superpowers/specs/2026-07-25-printable-golf-puzzle-design.md`

**Prerequisite:** `docs/superpowers/plans/2026-07-26-printable-golf-core.md` is fully implemented and green.

---

## File Structure

- Modify `site/lib/puzzles/validation.ts` — Golf par/count/seed selection validation.
- Modify `site/tests/puzzles/validation.test.ts`.
- Create `site/components/generator/golf-form.tsx`.
- Create `site/tests/components/golf-form-focus.test.tsx`.
- Modify `site/lib/puzzles/worker/protocol.ts`.
- Modify `site/lib/puzzles/worker/batch.ts`.
- Modify `site/tests/puzzles/generation-worker.test.ts`.
- Modify `site/tests/puzzles/generation-worker-batch.test.ts`.
- Create `site/lib/presentation/golf.ts`.
- Create `site/tests/presentation/golf.test.ts`.
- Create `site/components/worksheet/golf-map.tsx`.
- Create `site/components/worksheet/golf-worksheet.tsx`.
- Create `site/app/golf/golf-screen.tsx`.
- Create `site/app/golf/page.tsx`.
- Create `site/tests/components/golf-flow.test.tsx`.
- Modify `site/components/puzzle-card.tsx`.
- Modify `site/app/page.tsx`.
- Modify `site/app/globals.css`.
- Modify `site/app/layout.tsx`.
- Modify `site/tests/components/landing.test.tsx`.
- Modify `site/tests/smoke.test.ts`.
- Modify `site/tests/rendered-html.test.mjs`.

Do not add final print pagination, terrain patterns, full rule-page copy, scorecard, or answer-route overlay in this plan; those belong to Plan 3.

### Task 1: Validate Golf Settings and Resolve Course Codes

**Files:**
- Modify: `site/lib/puzzles/validation.ts`
- Modify: `site/tests/puzzles/validation.test.ts`

- [ ] **Step 1: Write failing shared-validation tests**

Add `GolfSelectionInput` cases for:

```ts
expect(
  validateGolfSelection({
    par: "4",
    holeCount: "6",
    seed: "family-night",
  }),
).toEqual({
  ok: true,
  value: {
    generatorVersion: 1,
    par: 4,
    holeCount: 6,
    seed: "family-night",
    courseCode: "g1-p4-h6:family-night",
  },
});
```

Also assert:

- valid pars are only 3/4/5;
- valid counts are only 1/3/6/9;
- a complete course code overrides submitted par/count;
- malformed and unsupported codes map to the `seed` field;
- raw seed validation errors map to `seed`;
- object/array/null/number inputs return all required errors;
- errors are ordered `par`, `holeCount`, `seed`.

Keep Golf count separate from existing `WorksheetCount`; do not widen `WorksheetCount` and accidentally permit 3/6/9 for Symbol Grid or KenKen.

- [ ] **Step 2: Run validation tests and verify RED**

Run:

```bash
cd site
npm run test:unit -- tests/puzzles/validation.test.ts
```

Expected: FAIL because `validateGolfSelection` does not exist.

- [ ] **Step 3: Implement focused Golf validation**

Export:

```ts
export interface GolfSelectionInput {
  readonly par?: unknown;
  readonly holeCount?: unknown;
  readonly seed?: unknown;
}

export function validateGolfSelection(
  input?: unknown,
): Result<GolfCourseIdentity, readonly ValidationError<keyof GolfSelectionInput>[]>;
```

Require a nonblank seed at this layer. The form is responsible for turning blank input into a generated seed before validation. Delegate normalization/course-code behavior to `golf/seed.ts`; do not duplicate the parser.

- [ ] **Step 4: Run validation, typecheck, and lint**

Run:

```bash
cd site
npm run test:unit -- tests/puzzles/validation.test.ts
npm run typecheck
npm run lint
```

Expected: all pass.

- [ ] **Step 5: Commit**

```bash
git add site/lib/puzzles/validation.ts site/tests/puzzles/validation.test.ts
git commit -m "feat: validate golf course settings"
```

### Task 2: Build the Accessible Golf Form

**Files:**
- Create: `site/components/generator/golf-form.tsx`
- Create: `site/tests/components/golf-form-focus.test.tsx`

- [ ] **Step 1: Write failing form behavior tests**

Test the form in isolation:

- defaults: Par 4, one hole, blank seed, answer key included;
- par radios expose Par 3/4/5 descriptions;
- hole-count segmented controls expose 1/3/6/9;
- blank submit calls injected `createSeed={() => "golf-a4c91e2b"}`;
- raw `family-night` emits identity `g1-p4-h1:family-night`;
- complete `g1-p5-h9:family-night` updates selected controls and emits Par 5/9;
- seed validation summary receives focus and links to `#golf-seed-input`;
- changing a field clears only that field's error;
- disabled form prevents resubmission;
- answer-key preference is included in `GolfWorksheetRequest`.

Define the request contract in the test:

```ts
export interface GolfWorksheetRequest {
  readonly identity: GolfCourseIdentity;
  readonly includeAnswerKey: boolean;
}
```

- [ ] **Step 2: Run tests and verify RED**

Run:

```bash
cd site
npm run test:unit -- tests/components/golf-form-focus.test.tsx
```

Expected: FAIL because `GolfForm` does not exist.

- [ ] **Step 3: Implement `GolfForm` using existing form patterns**

Use the same:

- `.generator-form`, `.choice-fieldset`, `.choice-card`, `.segmented-options`;
- focused linked validation summary;
- disabled fieldsets;
- answer-key checkbox.

Accept an injectable `createSeed?: () => string` prop defaulting to `createGeneratedGolfSeed` so blank-seed tests never patch global crypto.

When a complete course code parses, call `setPar(String(identity.par))` and `setHoleCount(String(identity.holeCount))` before `onGenerate`; pass the parsed identity directly instead of waiting for React state.

- [ ] **Step 4: Run form tests, typecheck, and lint**

Run:

```bash
cd site
npm run test:unit -- tests/components/golf-form-focus.test.tsx
npm run typecheck
npm run lint
```

Expected: all pass.

- [ ] **Step 5: Commit**

```bash
git add site/components/generator/golf-form.tsx site/tests/components/golf-form-focus.test.tsx
git commit -m "feat: add golf course form"
```

### Task 3: Extend the Shared Worker Protocol

**Files:**
- Modify: `site/lib/puzzles/worker/protocol.ts`
- Modify: `site/lib/puzzles/worker/batch.ts`
- Modify: `site/tests/puzzles/generation-worker.test.ts`
- Modify: `site/tests/puzzles/generation-worker-batch.test.ts`

- [ ] **Step 1: Write failing Golf worker tests**

Add:

- deterministic Golf request/response through `executeGenerationRequest`;
- one-item course batch result;
- correct `puzzleType: "golf"` correlation in the client;
- batch wrapper forwards exact identity without generating another random seed;
- wrong response type throws a Golf-specific message;
- shared-client recovery works when Golf is one of concurrent requests.

Use:

```ts
const GOLF_IDENTITY = {
  generatorVersion: 1,
  par: 3,
  holeCount: 1,
  seed: "worker-test",
  courseCode: "g1-p3-h1:worker-test",
} as const;
```

- [ ] **Step 2: Reproduce and lock the inherited Linux CI failure**

The base PR currently fails `generation-worker.test.ts` on Node 22 because global `ErrorEvent` is undefined. Add a test helper:

```ts
function workerError(message: string): ErrorEvent {
  return { message } as ErrorEvent;
}
```

Replace `new ErrorEvent(...)` with this environment-independent object. This is not optional: the stacked PR must not inherit known red Node CI.

- [ ] **Step 3: Run worker tests and verify the Golf additions are RED**

Run:

```bash
cd site
npm run test:unit -- tests/puzzles/generation-worker.test.ts tests/puzzles/generation-worker-batch.test.ts
```

Expected: the pre-existing ErrorEvent case is green after the fixture correction; Golf cases fail because the protocol lacks Golf.

- [ ] **Step 4: Add Golf to the discriminated unions**

Add a request carrying `identity: GolfCourseIdentity`, not `seed/count/settings`. Add a response:

```ts
{
  readonly id: number;
  readonly type: "result";
  readonly puzzleType: "golf";
  readonly result: Result<readonly GolfCourse[], GolfGenerationFailure>;
}
```

`executeGenerationRequest` calls `generateGolfCourse(identity)` and wraps a successful course in a one-item array. The one-item array intentionally preserves `useWorksheetGenerator` without a cross-app generic-state refactor.

Add:

```ts
export async function generateGolfCourseInWorker(
  identity: GolfCourseIdentity,
): Promise<Result<readonly GolfCourse[], GolfGenerationFailure>>;
```

- [ ] **Step 5: Run all worker and generation tests**

Run:

```bash
cd site
npm run test:unit -- tests/puzzles/generation-worker.test.ts tests/puzzles/generation-worker-batch.test.ts tests/puzzles/generation-timeout.test.ts
npm run typecheck
npm run lint
```

Expected: all pass under the default Node environment with no `ErrorEvent` global.

- [ ] **Step 6: Commit**

```bash
git add site/lib/puzzles/worker/protocol.ts site/lib/puzzles/worker/batch.ts site/tests/puzzles/generation-worker.test.ts site/tests/puzzles/generation-worker-batch.test.ts
git commit -m "feat: generate golf courses in worker"
```

### Task 4: Add Golf Presentation Data and a Structural Map

**Files:**
- Create: `site/lib/presentation/golf.ts`
- Create: `site/tests/presentation/golf.test.ts`
- Create: `site/components/worksheet/golf-map.tsx`

- [ ] **Step 1: Write failing presentation tests**

For a fixed handcrafted hole, assert:

- SVG viewBox dimensions derive from grid size;
- grid points enumerate row-major but display row 1 at the bottom;
- terrain patches retain documented draw order;
- tee/hole/tree/slope features have stable keys and coordinates;
- slope rotation maps all eight directions;
- accessible description names grid size, tee, hole, tree count, slope count, and par;
- route presentation formats club, direction, distance, slope roll, overshoot, and final coordinate.

- [ ] **Step 2: Run presentation tests and verify RED**

Run:

```bash
cd site
npm run test:unit -- tests/presentation/golf.test.ts
```

Expected: FAIL because Golf presentation code does not exist.

- [ ] **Step 3: Implement a pure presentation adapter**

Export `buildGolfHolePresentation(hole)` and `buildGolfRoutePresentation(hole.solution)`. Do not put SVG pixel constants or React elements in the puzzle core.

- [ ] **Step 4: Implement a structural `GolfMap`**

Render semantic SVG:

```tsx
<svg role="img" aria-labelledby={`${id}-title ${id}-description`}>
  <title id={`${id}-title`}>Hole {holeNumber}, Par {par}</title>
  <desc id={`${id}-description`}>{presentation.description}</desc>
  {/* simple terrain ellipses, grid dots, trees, slopes, tee, hole */}
</svg>
```

Embed the approved filled-caret path locally. Use `currentColor`; do not add Iconify runtime packages or network calls. Plan 3 adds patterns, halos, organic patch chains, and answer overlays.

- [ ] **Step 5: Run tests, typecheck, and lint**

Run:

```bash
cd site
npm run test:unit -- tests/presentation/golf.test.ts
npm run typecheck
npm run lint
```

Expected: all pass.

- [ ] **Step 6: Commit**

```bash
git add site/lib/presentation/golf.ts site/tests/presentation/golf.test.ts site/components/worksheet/golf-map.tsx
git commit -m "feat: present golf course maps"
```

### Task 5: Add `/golf` Generator and Worksheet Flow

**Files:**
- Create: `site/components/worksheet/golf-worksheet.tsx`
- Create: `site/app/golf/golf-screen.tsx`
- Create: `site/app/golf/page.tsx`
- Create: `site/tests/components/golf-flow.test.tsx`
- Modify: `site/tests/rendered-html.test.mjs`

- [ ] **Step 1: Write failing screen and worksheet tests**

Test:

- page metadata and “All puzzle types” link;
- configure → generating → ready transitions;
- exact course code and seed shown when ready;
- generation completion announces hole count and answer preference;
- focus moves to worksheet heading and back to generator heading;
- typed retry exhaustion identifies the failed hole and seed, locks the form,
  retries the captured identity, then unlocks for adjustment;
- generating from a blank seed twice (with “New course” between) calls the
  injected `createSeed` twice, produces two different course codes, and never
  retains the first resolved code;
- one-item course result is enforced; zero/two courses throw;
- every hole renders one labeled `GolfMap`;
- worksheet controls print/new-course actions work;
- answer control is absent in this plan until Plan 3 supplies answer content.
- production build output includes the `/golf` route and Golf metadata.

- [ ] **Step 2: Run flow tests and verify RED**

Run:

```bash
cd site
npm run test:unit -- tests/components/golf-flow.test.tsx
npm run build
npm run test:rendered
```

Expected: component tests FAIL because the Golf route/screen/worksheet do not
exist, and rendered checks FAIL because `/golf` has not been added.

- [ ] **Step 3: Implement `GolfScreen`**

Copy the state/focus structure from `kenken-screen.tsx`, changing copy and
result validation. Accept an optional `createSeed` prop and pass it through to
`GolfForm` so fresh-seed behavior is deterministic in tests. Default generation
uses `generateGolfCourseInWorker(request.identity)`. Pass the one returned
course to `GolfWorksheet`.

For `retry_exhausted`, render a failure panel that names
`Hole ${error.holeNumber}` and the exact `error.seed`; keep the captured
identity for Retry and clear it only when the player returns to configuration.

- [ ] **Step 4: Implement the structural worksheet**

Render:

- heading with par, hole count, seed, complete course code;
- `WorksheetControls` with answer key temporarily forced false;
- one article and structural `GolfMap` per hole;
- semantic placeholder stating that printable rules, scorecard, and Speed Golf route key are completed in Plan 3.

The placeholder is developer-facing only and must not ship past Plan 3.

- [ ] **Step 5: Implement `/golf` page metadata and shell**

Follow `site/app/kenken/page.tsx`; use a Golf-specific title and description.

- [ ] **Step 6: Run flow tests, all component tests, typecheck, and lint**

Run:

```bash
cd site
npm run test:unit -- tests/components/golf-flow.test.tsx tests/components/golf-form-focus.test.tsx
npm run test:unit -- tests/components
npm run typecheck
npm run lint
npm run build
npm run test:rendered
```

Expected: all pass.

- [ ] **Step 7: Commit**

```bash
git add site/app/golf site/components/worksheet/golf-worksheet.tsx site/tests/components/golf-flow.test.tsx site/tests/rendered-html.test.mjs
git commit -m "feat: add golf course generator flow"
```

### Task 6: Add Golf to the Landing Page and Product Metadata

**Files:**
- Modify: `site/components/puzzle-card.tsx`
- Modify: `site/app/page.tsx`
- Modify: `site/app/globals.css`
- Modify: `site/app/layout.tsx`
- Modify: `site/tests/components/landing.test.tsx`
- Modify: `site/tests/smoke.test.ts`

- [ ] **Step 1: Write failing landing and smoke tests**

Assert:

- “Three ways to stretch a brain”;
- Golf heading and `/golf` link;
- `GolfPreview` is selected by `puzzleType="golf"`;
- card props support a green accent;
- home product description names Symbol Grid, KenKen, and Golf;
- smoke imports/render `/golf`.

- [ ] **Step 2: Run landing/smoke tests and verify RED**

Run:

```bash
cd site
npm run test:unit -- tests/components/landing.test.tsx tests/smoke.test.ts
```

Expected: FAIL because Golf is absent.

- [ ] **Step 3: Implement the Golf card and responsive three-card grid**

Add a compact preview with visible grid dots, tee/hole, terrain, and filled caret. Use a green accent with text contrast meeting WCAG AA.

At wide sizes, use three equal vertical cards so each preview remains legible. At tablet sizes, use one column, preserving the current mobile card behavior. Do not squeeze the current horizontal two-card layout into unreadable thirds.

- [ ] **Step 4: Update metadata copy**

Update `site/app/layout.tsx` description to include Golf without changing origin/security behavior or social image dimensions.

- [ ] **Step 5: Run landing, smoke, CSS-sensitive, typecheck, and lint checks**

Run:

```bash
cd site
npm run test:unit -- tests/components/landing.test.tsx tests/smoke.test.ts
npm run test:unit -- tests/components
npm run typecheck
npm run lint
```

Expected: all pass.

- [ ] **Step 6: Commit**

```bash
git add site/components/puzzle-card.tsx site/app/page.tsx site/app/globals.css site/app/layout.tsx site/tests/components/landing.test.tsx site/tests/smoke.test.ts
git commit -m "feat: add golf to puzzle picker"
```

### Task 7: Verify the Application Plan

**Files:**
- No production file changes expected.

- [ ] **Step 1: Run the complete application gate**

Run:

```bash
cd site
npm run test:rendered
npm test
```

Expected: zero failures, including rendered HTML after the landing/CSS changes
and the formerly Linux-only `ErrorEvent` test. `npm test` repeats all unit,
typecheck, lint, build, and rendered gates against the final Plan 2 state.

- [ ] **Step 2: Run the production build**

Run:

```bash
cd site
npm run build
```

Expected: exit 0 and `/golf` included in the built routes.

- [ ] **Step 3: Inspect scope and repository state**

Run:

```bash
git diff --check codex/github-cleanup...HEAD
git status --short
```

Expected: no whitespace errors and no uncommitted files.

- [ ] **Step 4: Confirm the Plan 3 handoff**

Confirm the structural Golf flow is intentionally not release-ready until Plan 3 removes the placeholder and supplies rules, scorecard, answers, print pagination, polished map styles, rendered-matrix coverage, and documentation.
