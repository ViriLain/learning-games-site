# Puzzle Worksheets site

The Sites frontend for generating printable Symbol Grid and KenKen math puzzle
worksheets. Puzzle generation runs locally in the app; this first release does
not require authentication or persistent storage.

## Prerequisite

- Node.js `>=22.13.0`

## Commands

```bash
npm install
npm run dev
npm run test:unit
npm run typecheck
npm run lint
npm run build
npm test
```

The project keeps the vinext/Vite worker build and `.openai/hosting.json` Sites
configuration. The hosting declaration intentionally leaves D1 and R2 unset.
