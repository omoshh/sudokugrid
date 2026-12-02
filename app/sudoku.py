"""Grid helpers. A grid is an 81-char string, row-major, '0' = empty cell."""
import random

UNITS = (
    [[r * 9 + c for c in range(9)] for r in range(9)]
    + [[r * 9 + c for r in range(9)] for c in range(9)]
    + [[(br + r) * 9 + bc + c for r in range(3) for c in range(3)] for br in (0, 3, 6) for bc in (0, 3, 6)]
)
PEERS = [{p for u in UNITS if i in u for p in u} - {i} for i in range(81)]


def conflicts(grid: str) -> list[int]:
    """Indices of filled cells that clash with a peer."""
    return [i for i in range(81) if grid[i] != "0" and any(grid[p] == grid[i] for p in PEERS[i])]


def is_valid_solution(grid: str) -> bool:
    return "0" not in grid and not conflicts(grid)


def keeps_givens(givens: str, grid: str) -> bool:
    return all(g == "0" or g == c for g, c in zip(givens, grid))


def solve(grid: str) -> str | None:
    """Backtracking with most-constrained-cell first. Used only for seeding."""
    if conflicts(grid):
        return None
    cells = list(grid)

    def rec():
        best, opts = None, set[str]()
        for i in range(81):
            if cells[i] == "0":
                o = set("123456789") - {cells[p] for p in PEERS[i]}
                if best is None or len(o) < len(opts):
                    best, opts = i, o
                    if not o:
                        return False
        if best is None:
            return True
        for d in opts:
            cells[best] = d
            if rec():
                return True
        cells[best] = "0"
        return False

    return "".join(cells) if rec() else None


def shuffle(givens: str, solution: str, rng: random.Random) -> tuple[str, str]:
    """Apply the same symmetry (digit relabel, row/col permutations, transpose) to both grids.
    Keeps the puzzle valid and its solution unique."""
    digits = list("123456789")
    rng.shuffle(digits)
    relabel = {"0": "0", **{str(i + 1): d for i, d in enumerate(digits)}}

    def perm():
        bands = rng.sample(range(3), 3)
        return [b * 3 + r for b in bands for r in rng.sample(range(3), 3)]

    rows, cols, flip = perm(), perm(), rng.random() < 0.5

    def apply(g):
        out = [relabel[g[rows[r] * 9 + cols[c]]] for r in range(9) for c in range(9)]
        if flip:
            out = [out[c * 9 + r] for r in range(9) for c in range(9)]
        return "".join(out)

    return apply(givens), apply(solution)


if __name__ == "__main__":
    g = "530070000600195000098000060800060003400803001700020006060000280000419005000080079"
    s = solve(g)
    assert s and is_valid_solution(s) and keeps_givens(g, s)
    g2, s2 = shuffle(g, s, random.Random(1))
    assert is_valid_solution(s2) and keeps_givens(g2, s2) and g2.count("0") == g.count("0")
    assert solve(g2) == s2
    assert conflicts("11" + "0" * 79) == [0, 1]
    print("ok")
