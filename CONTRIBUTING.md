# Contributing

Thanks for your interest in improving Puzzle Worksheets. This is a small,
focused project — contributions should keep it that way.

## Development setup

Requires Python 3.11+.

```bash
git clone https://github.com/virilain/learning-games-site.git
cd learning-games-site
pip install -e ".[dev]"
```

## Before opening a pull request

Run the full check suite locally — CI runs the same commands and will fail
the PR otherwise:

```bash
ruff check .          # lint
ruff format .         # format (use --check in CI)
pytest                # tests
```

## Guidelines

- **Tests are required for behavior changes.** Puzzle generation is randomized,
  so test invariants (uniqueness, full rank, Latin-square property), not fixed
  output. See `tests/` for the existing patterns.
- **Keep puzzle logic pure.** `puzzle.py` and `kenken_puzzle.py` contain no
  Flask imports. Keep it that way — the web layer lives in `app.py`.
- **Small, single-purpose commits.** If you need "and" to describe a commit,
  split it.
- **No new runtime dependencies** without justification in the PR description.

## Reporting bugs

Open an issue with the puzzle type, the difficulty/parameters used, and what
you expected versus what happened.
