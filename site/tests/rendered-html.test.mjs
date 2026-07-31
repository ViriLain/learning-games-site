import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import test from "node:test";

const developmentPreviewMeta =
  /<meta(?=[^>]*\bname=["']codex-preview["'])(?=[^>]*\bcontent=["']development["'])[^>]*>/i;
const templateRoot = new URL("../", import.meta.url);

async function render(pathname = "/", requestInit = {}) {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}`);
  const { default: worker } = await import(workerUrl.href);

  return worker.fetch(
    new Request(new URL(pathname, requestInit.origin ?? "http://localhost/"), {
      headers: { accept: "text/html", ...requestInit.headers },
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
  assert.equal(response.headers.get("x-content-type-options"), "nosniff");
  assert.equal(
    response.headers.get("referrer-policy"),
    "strict-origin-when-cross-origin",
  );
  assert.equal(response.headers.get("x-frame-options"), "SAMEORIGIN");

  const html = await response.text();
  assert.doesNotMatch(html, developmentPreviewMeta);
  assert.match(
    html,
    /<title>Puzzle Worksheets \| Printable Math Puzzles<\/title>/i,
  );
  assert.match(
    html,
    /<meta(?=[^>]*\bname=["']description["'])(?=[^>]*\bcontent=["']Teachers can generate fresh printable worksheets for Symbol Grid, KenKen, and Golf math puzzles\.["'])[^>]*>/i,
  );
  assert.match(html, /Printable math puzzles/);
  assert.match(html, /Teachers, tutors, and grown-ups/);
  assert.match(html, /href="\/symbol-grid"/);
  assert.match(html, /href="\/kenken"/);
  assert.doesNotMatch(
    html,
    /Your site is taking shape|Codex is building|react-loading-skeleton|Starter Project|site-creator-vinext-starter/i,
  );
});

test("emits host-aware social metadata with the validated preview card", async () => {
  const response = await render("/", {
    origin: "https://worksheets.example/",
    headers: {
      "x-forwarded-host": "worksheets.example",
      "x-forwarded-proto": "https",
    },
  });
  assert.equal(response.status, 200);

  const html = await response.text();
  assert.match(
    html,
    /<meta(?=[^>]*\bproperty=["']og:type["'])(?=[^>]*\bcontent=["']website["'])[^>]*>/i,
  );
  assert.match(
    html,
    /<meta(?=[^>]*\bproperty=["']og:title["'])(?=[^>]*\bcontent=["']Puzzle Worksheets \| Printable Math Puzzles["'])[^>]*>/i,
  );
  assert.match(
    html,
    /<meta(?=[^>]*\bproperty=["']og:url["'])(?=[^>]*\bcontent=["']https:\/\/worksheets\.example\/["'])[^>]*>/i,
  );
  assert.match(
    html,
    /<meta(?=[^>]*\bproperty=["']og:image["'])(?=[^>]*\bcontent=["']https:\/\/worksheets\.example\/og\.png["'])[^>]*>/i,
  );
  assert.match(
    html,
    /<meta(?=[^>]*\bproperty=["']og:image:width["'])(?=[^>]*\bcontent=["']1730["'])[^>]*>/i,
  );
  assert.match(
    html,
    /<meta(?=[^>]*\bproperty=["']og:image:height["'])(?=[^>]*\bcontent=["']909["'])[^>]*>/i,
  );
  assert.match(
    html,
    /<meta(?=[^>]*\bname=["']twitter:card["'])(?=[^>]*\bcontent=["']summary_large_image["'])[^>]*>/i,
  );
  assert.match(
    html,
    /<meta(?=[^>]*\bname=["']twitter:image["'])(?=[^>]*\bcontent=["']https:\/\/worksheets\.example\/og\.png["'])[^>]*>/i,
  );
  await access(new URL("../public/og.png", import.meta.url));
});

test("derives the social origin from Host when forwarding headers are absent", async () => {
  const response = await render("/", {
    origin: "https://puzzles.example/",
    headers: { host: "puzzles.example" },
  });
  const html = await response.text();

  assert.match(
    html,
    /<meta(?=[^>]*\bproperty=["']og:url["'])(?=[^>]*\bcontent=["']https:\/\/puzzles\.example\/["'])[^>]*>/i,
  );
});

test("falls back safely when the forwarded host is malformed", async () => {
  const response = await render("/", {
    origin: "https://puzzles.example/",
    headers: {
      "x-forwarded-host": "puzzles.example/not-a-host",
      "x-forwarded-proto": "https",
    },
  });
  const html = await response.text();

  assert.match(
    html,
    /<meta(?=[^>]*\bproperty=["']og:url["'])(?=[^>]*\bcontent=["']http:\/\/localhost\/["'])[^>]*>/i,
  );
});

test("server-renders the Symbol Grid generator route", async () => {
  const response = await render("/symbol-grid");
  assert.equal(response.status, 200);

  const html = await response.text();
  assert.match(
    html,
    /<title>Symbol Grid Worksheet Generator \| Puzzle Worksheets<\/title>/i,
  );
  assert.match(
    html,
    /<meta(?=[^>]*\bname=["']description["'])(?=[^>]*\bcontent=["']Generate fresh Symbol Grid puzzles for printable classroom worksheets and answer keys\.["'])[^>]*>/i,
  );
  assert.match(html, /<form\b[^>]*class="generator-form"/i);
  assert.match(html, /name="difficulty"/i);
  assert.match(html, />Custom</i);
  assert.match(html, />Generate worksheet</i);
});

test("server-renders the KenKen generator route", async () => {
  const response = await render("/kenken");
  assert.equal(response.status, 200);

  const html = await response.text();
  assert.match(
    html,
    /<title>KenKen Worksheet Generator \| Puzzle Worksheets<\/title>/i,
  );
  assert.match(
    html,
    /<meta(?=[^>]*\bname=["']description["'])(?=[^>]*\bcontent=["']Generate fresh KenKen puzzles for printable classroom worksheets and answer keys\.["'])[^>]*>/i,
  );
  assert.match(html, /<form\b[^>]*class="generator-form"/i);
  assert.match(html, /name="presetName"/i);
  assert.match(html, />Generate worksheet</i);
});

test("server-renders the Golf generator route", async () => {
  const response = await render("/golf");
  assert.equal(response.status, 200);

  const html = await response.text();
  assert.match(
    html,
    /<title>Golf Puzzle Generator \| Puzzle Worksheets<\/title>/i,
  );
  assert.match(
    html,
    /<meta(?=[^>]*\bname=["']description["'])(?=[^>]*\bcontent=["']Generate seeded printable Golf puzzles with broad slope regions for Dice Golf and Speed Golf\.["'])[^>]*>/i,
  );
  assert.match(
    html,
    /<meta(?=[^>]*\bproperty=["']og:image["'])(?=[^>]*\bcontent=["'][^"']*\/og-golf-topology\.jpg["'])[^>]*>/i,
  );
  assert.match(
    html,
    /<meta(?=[^>]*\bproperty=["']og:image:width["'])(?=[^>]*\bcontent=["']1200["'])[^>]*>/i,
  );
  assert.match(
    html,
    /<meta(?=[^>]*\bproperty=["']og:image:height["'])(?=[^>]*\bcontent=["']800["'])[^>]*>/i,
  );
  await access(new URL("../public/og-golf-topology.jpg", import.meta.url));
  assert.match(html, /<form\b[^>]*class="generator-form"/i);
  assert.match(html, /name="par"/i);
  assert.match(html, /name="holeCount"/i);
  assert.match(html, />Generate worksheet</i);
});

test("returns 404 for an unknown route", async () => {
  const response = await render("/not-a-puzzle-route");
  assert.equal(response.status, 404);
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
