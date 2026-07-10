import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import test from "node:test";

const developmentPreviewMeta =
  /<meta(?=[^>]*\bname=["']codex-preview["'])(?=[^>]*\bcontent=["']development["'])[^>]*>/i;
const templateRoot = new URL("../", import.meta.url);

async function render() {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}`);
  const { default: worker } = await import(workerUrl.href);

  return worker.fetch(
    new Request("http://localhost/", {
      headers: { accept: "text/html" },
    }),
    {
      ASSETS: {
        fetch: async () => new Response("Not found", { status: 404 }),
      },
    },
    {
      waitUntil() {},
      passThroughOnException() {},
    },
  );
}

test("server-renders the Puzzle Worksheets landing page", async () => {
  const response = await render();
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);

  const html = await response.text();
  assert.doesNotMatch(html, developmentPreviewMeta);
  assert.match(
    html,
    /<title>Puzzle Worksheets \| Printable Math Puzzles<\/title>/i,
  );
  assert.match(html, /Printable math puzzles/);
  assert.match(html, /Teachers, tutors, and grown-ups/);
  assert.match(html, /href="\/symbol-grid"/);
  assert.match(html, /href="\/kenken"/);
  assert.doesNotMatch(
    html,
    /Your site is taking shape|Codex is building|react-loading-skeleton/i,
  );
});

test("removes disposable starter surfaces and dependencies", async () => {
  const [page, layout, css, packageJson] = await Promise.all([
    readFile(new URL("../app/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/layout.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/globals.css", import.meta.url), "utf8"),
    readFile(new URL("../package.json", import.meta.url), "utf8"),
  ]);

  assert.doesNotMatch(page, /SkeletonPreview|codex-preview|_sites-preview/);
  assert.match(layout, /Puzzle Worksheets \| Printable Math Puzzles/);
  assert.doesNotMatch(layout, /Starter Project|next\/font/);
  assert.match(css, /background-image:/);
  assert.match(css, /:focus-visible/);
  assert.match(css, /prefers-reduced-motion:\s*reduce/);
  assert.doesNotMatch(css, /@import\s+["']tailwindcss["']/);
  assert.doesNotMatch(
    packageJson,
    /site-creator-vinext-starter|react-loading-skeleton|drizzle-orm|drizzle-kit|tailwindcss/,
  );

  const removedPaths = [
    "app/_sites-preview",
    "app/chatgpt-auth.ts",
    "db",
    "drizzle",
    "drizzle.config.ts",
    "examples/d1",
    "postcss.config.mjs",
    "public/file.svg",
    "public/globe.svg",
    "public/window.svg",
  ];

  await Promise.all(
    removedPaths.map((path) =>
      assert.rejects(access(new URL(path, templateRoot))),
    ),
  );
});
