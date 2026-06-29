# Puzzle Worksheets

[![CI](https://github.com/virilain/learning-games-site/actions/workflows/ci.yml/badge.svg)](https://github.com/virilain/learning-games-site/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

A Flask web app that generates printable math puzzle worksheets. Two puzzle types:

**Symbol Grid** — A grid filled with symbols (★, ♦, ♠, etc.), each mapped to a hidden numeric value. Row and column sum hints let the player deduce each symbol's value.

**KenKen** — Fill an NxN grid with numbers 1..N so each row and column contains every number exactly once. Cages group adjacent cells with an arithmetic clue (e.g., "12+", "2÷").

Both puzzle types support four difficulty presets (Easy through Expert), 1/2/4 puzzles per page, and optional answer keys.

## Setup

Requires Python 3.11+.

```bash
pip install -e ".[dev]"
```

## Usage

```bash
python3 -m symbol_grid.app
```

Open `http://localhost:8080`. Pick a puzzle type, choose a difficulty, and print the worksheet.

Use `-p` to change the port:

```bash
python3 -m symbol_grid.app -p 5000
```

## Tests

```bash
pytest
```

## Linting & formatting

Lint and format with [ruff](https://docs.astral.sh/ruff/) (installed via the
`dev` extra):

```bash
ruff check .      # lint
ruff format .     # format
```

CI runs `ruff check`, `ruff format --check`, and `pytest` on Python 3.11–3.13.

## Deployment

The dev server (`app.run`) is for local use only — never expose it publicly.
For production, serve the WSGI app (`symbol_grid.app:app`) with a real server.

### Docker (recommended)

```bash
docker build -t puzzle-worksheets .
docker run -p 8080:8080 puzzle-worksheets
```

The image runs gunicorn as a non-root user and binds to `$PORT` (default
`8080`), so platforms like Render, Fly.io, and Cloud Run can override the port.

### Gunicorn (without Docker)

```bash
pip install ".[prod]"
gunicorn --bind 0.0.0.0:8080 --workers 2 symbol_grid.app:app
```

The app is stateless — no database, sessions, or secrets — so it scales
horizontally by adding workers or replicas.

## How It Works

### Symbol Grid

Generates a random grid of symbols, assigns each symbol a numeric value, then builds a system of linear equations from row/column sums. A greedy algorithm selects a solvable subset of hints ensuring the coefficient matrix has full rank (unique solution). Uses numpy for linear algebra.

### KenKen

Generates a random Latin square, partitions it into connected cages, assigns arithmetic operations (+, −, ×, ÷) with computed targets, then validates uniqueness via a constraint-propagation backtracking solver. Retries if the puzzle has multiple solutions. Pure Python — no numpy.

### Difficulty

| Preset | Symbol Grid | KenKen |
|--------|------------|--------|
| Easy | 3×3, 3 symbols, all hints | 3×3, addition only, small cages |
| Medium | 4×4, 4 symbols, 75% hints | 4×4, addition & subtraction |
| Hard | 5×5, 6 symbols, 60% hints | 5×5, add/subtract/multiply, larger cages |
| Expert | 5×5, 7 symbols, minimal hints | 6×6, all four operations |
