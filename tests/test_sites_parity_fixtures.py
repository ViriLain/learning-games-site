import json
from pathlib import Path

import numpy as np
import pytest

from symbol_grid.app import (
    _build_cage_borders,
    _build_cage_labels,
    _build_hint_lookup,
)
from symbol_grid.config import SYMBOL_CSS_COLORS, SYMBOLS
from symbol_grid.kenken_puzzle import (
    Cage,
    KenKenPuzzle,
    _try_operation,
    assign_cage_operations,
    solve_kenken,
)
from symbol_grid.puzzle import (
    Hint,
    Puzzle,
    _build_coefficient_matrix,
    _has_full_rank,
)

FIXTURE_PATH = (
    Path(__file__).parent.parent / "site" / "tests" / "fixtures" / "parity.json"
)
BORDER_ORDER = ("top", "right", "bottom", "left")


@pytest.fixture(scope="module")
def parity_fixtures():
    return json.loads(FIXTURE_PATH.read_text(encoding="utf-8"))


def _cage_from_json(data):
    return Cage(
        cells=tuple(tuple(cell) for cell in data["cells"]),
        target=data["target"],
        operation=data["operation"],
    )


def _kenken_from_json(data):
    return KenKenPuzzle(
        size=data["size"],
        solution=data["solution"],
        cages=[_cage_from_json(cage) for cage in data["cages"]],
    )


def _serialize_solution(solution):
    return json.dumps(solution, separators=(",", ":"))


def _normalize_solution_set(solutions):
    return sorted(_serialize_solution(solution) for solution in solutions)


def _assert_structurally_valid_kenken(puzzle):
    expected_values = set(range(1, puzzle.size + 1))
    assert len(puzzle.solution) == puzzle.size
    assert all(len(row) == puzzle.size for row in puzzle.solution)
    assert all(set(row) == expected_values for row in puzzle.solution)
    assert all(
        {puzzle.solution[row][column] for row in range(puzzle.size)} == expected_values
        for column in range(puzzle.size)
    )

    cells = [cell for cage in puzzle.cages for cell in cage.cells]
    assert len(cells) == puzzle.size * puzzle.size
    assert set(cells) == {
        (row, column) for row in range(puzzle.size) for column in range(puzzle.size)
    }

    for cage in puzzle.cages:
        remaining = set(cage.cells)
        visited = {remaining.pop()}
        while remaining:
            adjacent = {
                cell
                for cell in remaining
                if any(
                    abs(cell[0] - seen[0]) + abs(cell[1] - seen[1]) == 1
                    for seen in visited
                )
            }
            assert adjacent
            visited.update(adjacent)
            remaining.difference_update(adjacent)

        values = [puzzle.solution[row][column] for row, column in cage.cells]
        if cage.operation == "":
            assert len(values) == 1
            assert cage.target == values[0]
        else:
            assert cage.target == _try_operation(cage.operation, values)


def test_matrix_rank_cases_match_numpy_oracle(parity_fixtures):
    assert parity_fixtures["schemaVersion"] == 1

    for case in parity_fixtures["matrixRankCases"]:
        matrix = np.asarray(case["matrix"], dtype=float)

        assert int(np.linalg.matrix_rank(matrix)) == case["expectedRank"], case["id"]
        assert (
            _has_full_rank(matrix, case["numSymbols"]) == case["expectedHasFullRank"]
        ), case["id"]


def test_symbol_grid_fixture_matches_logic_and_presentation_oracles(parity_fixtures):
    fixture = parity_fixtures["symbolGrid"]
    hints = [Hint(**hint) for hint in fixture["hints"]]
    puzzle = Puzzle(
        grid=fixture["grid"],
        symbol_values=fixture["symbolValues"],
        hints=hints,
        num_symbols=fixture["numSymbols"],
        value_min=fixture["valueMin"],
        value_max=fixture["valueMax"],
    )

    matrix = _build_coefficient_matrix(puzzle.grid, puzzle.num_symbols)
    assert matrix.astype(int).tolist() == fixture["expectedCoefficientMatrix"]
    assert _has_full_rank(matrix, puzzle.num_symbols) is fixture["expectedHasFullRank"]

    row_totals = [
        sum(puzzle.symbol_values[symbol] for symbol in row) for row in puzzle.grid
    ]
    column_totals = [
        sum(
            puzzle.symbol_values[puzzle.grid[row][column]]
            for row in range(puzzle.grid_size)
        )
        for column in range(puzzle.grid_size)
    ]
    assert row_totals == fixture["expectedRowTotals"]
    assert column_totals == fixture["expectedColumnTotals"]

    for hint in hints:
        totals = row_totals if hint.axis == "row" else column_totals
        assert hint.total == totals[hint.index]

    hint_lookup = _build_hint_lookup(puzzle)
    json_hint_lookup = {
        axis: {str(index): total for index, total in values.items()}
        for axis, values in hint_lookup.items()
    }
    assert json_hint_lookup == fixture["expectedHintLookup"]

    answer_rows = [
        {
            "symbolIndex": index,
            "symbol": SYMBOLS[index],
            "color": SYMBOL_CSS_COLORS[index],
            "value": value,
        }
        for index, value in enumerate(puzzle.symbol_values)
    ]
    assert answer_rows == fixture["expectedAnswerRows"]


def test_kenken_arithmetic_target_cases_match_oracle(parity_fixtures):
    fixture = parity_fixtures["kenKen"]
    assignment_case_ids = {case["id"] for case in fixture["assignmentCases"]}
    assert {
        "single-cell",
        "fallback-to-addition",
        "forced-subtraction",
        "forced-multiplication",
        "forced-division",
        "multi-cell-filters-binary-operations",
    } <= assignment_case_ids

    for case in fixture["arithmeticTargetCases"]:
        assert (
            _try_operation(case["operation"], case["values"]) == case["expectedTarget"]
        ), case["id"]

    for case in fixture["assignmentCases"]:
        cells = [tuple(cell) for cell in case["cells"]]
        cages = assign_cage_operations(
            case["grid"], [cells], list(case["allowedOperations"])
        )
        actual = {
            "cells": [list(cell) for cell in cages[0].cells],
            "target": cages[0].target,
            "operation": cages[0].operation,
        }
        assert actual == case["expectedCage"], case["id"]


def test_kenken_solver_cases_match_oracle(parity_fixtures):
    solver_cases = parity_fixtures["kenKen"]["solverCases"]
    assert "mixed-operations-unique" in {case["id"] for case in solver_cases}

    for case in solver_cases:
        puzzle = _kenken_from_json(case["puzzle"])
        _assert_structurally_valid_kenken(puzzle)
        solutions = solve_kenken(puzzle, max_solutions=case["maxSolutions"])

        assert len(solutions) == case["expectedSolutionCount"], case["id"]
        expected_solution_set = [
            _serialize_solution(solution) for solution in case["expectedSolutionSet"]
        ]
        assert expected_solution_set == sorted(expected_solution_set), case["id"]
        assert _normalize_solution_set(solutions) == expected_solution_set, case["id"]

        if case["id"] == "mixed-operations-unique":
            assert {"-", "×", "÷"} <= {cage.operation for cage in puzzle.cages}


def test_kenken_presentation_fixture_matches_app_helpers(parity_fixtures):
    fixture = parity_fixtures["kenKen"]["presentation"]
    puzzle = _kenken_from_json(fixture["puzzle"])

    borders = _build_cage_borders(puzzle)
    border_cells = [
        [
            {
                "edges": [edge for edge in BORDER_ORDER if edge in cell],
                "classes": [f"cage-{edge}" for edge in BORDER_ORDER if edge in cell],
            }
            for cell in row
        ]
        for row in borders
    ]
    assert border_cells == fixture["expectedBorderCells"]

    labels = [
        {"cell": list(cell), "label": label}
        for cell, label in sorted(_build_cage_labels(puzzle).items())
    ]
    assert labels == fixture["expectedCageLabels"]
