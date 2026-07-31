# Puzzle Worksheets

The maintained app lives in [`site/`](site/). It generates three kinds of
printable puzzles:

- **Symbol Grid** — deduce hidden symbol values from row and column sums.
- **KenKen** — solve arithmetic cages within a Latin-square grid.
- **Golf** — regenerate seeded courses with broad connected slope regions and
  play them with Dice Golf or Speed Golf rules.

Golf supports Par 3/4/5, 1/3/6/9 holes, dual-mode scorecards, and optional
shortest-route Speed Golf answer pages. See [`site/README.md`](site/README.md)
for the full course-code, rule, print, accessibility, and privacy contracts.
Raw seeds use the current g2 region topology; old g1 course codes still
reproduce their original point-slope courses.

## Maintained Sites app

Requires Node.js `>=22.13.0`.

```bash
cd site
npm install
npm run dev
```

Run the complete maintained-app quality gate with:

```bash
cd site
npm test
```

## Legacy Flask implementation

The Python app is retained for the original Symbol Grid and KenKen
implementations only. It does **not** support Golf.

### Setup

Requires Python 3.11+.

```bash
pip install -e ".[dev]"
```

### Usage

```bash
python3 -m symbol_grid.app
```

Open `http://localhost:8080`. Pick Symbol Grid or KenKen, choose a difficulty,
and print the worksheet.

Use `-p` to change the port:

```bash
python3 -m symbol_grid.app -p 5000
```

Debug mode is disabled by default. Enable it explicitly for local development:

```bash
python3 -m symbol_grid.app --debug
```

### Quality checks

```bash
ruff check .
ruff format --check .
pytest -q
```

### How it works

#### Symbol Grid

The generator creates a random symbol grid, assigns each symbol a numeric
value, and builds a system of linear equations from row and column sums. A
greedy algorithm selects a solvable subset of hints whose coefficient matrix
has full rank. It uses NumPy for linear algebra.

#### KenKen

The generator creates a random Latin square, partitions it into connected
cages, assigns arithmetic operations and targets, then validates uniqueness
with a constraint-propagation backtracking solver. It retries puzzles with
multiple solutions.

#### Difficulty

| Preset | Symbol Grid | KenKen |
| --- | --- | --- |
| Easy | 3×3, 3 symbols, all hints | 3×3, addition only, small cages |
| Medium | 4×4, 4 symbols, 75% hints | 4×4, addition and subtraction |
| Hard | 5×5, 6 symbols, 60% hints | 5×5, add/subtract/multiply, larger cages |
| Expert | 5×5, 7 symbols, minimal hints | 6×6, all four operations |
