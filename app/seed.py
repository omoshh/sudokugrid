import random

import bcrypt
from sqlalchemy import select
from sqlalchemy.orm import Session

from datetime import timedelta

from .db import Attempt, Comment, Puzzle, User, now
from .sudoku import shuffle, solve

BASES = {
    "easy": "530070000600195000098000060800060003400803001700020006060000280000419005000080079",
    "medium": "000260701680070090190004500820100040004602900050003028009300074040050036703018000",
    "hard": "800000000003600000070090200050007000000045700000100030001000068008500010090000400",
}


def hash_password(pw: str) -> str:
    return bcrypt.hashpw(pw.encode(), bcrypt.gensalt()).decode()


def seed(db: Session):
    """Idempotent: does nothing if any puzzle exists."""
    if not db.scalar(select(Puzzle.id).limit(1)):
        seed_catalog(db)
    seed_showcase(db)


def seed_catalog(db: Session):
    admin = User(username="admin", email="admin@sudokugrid.local", password_hash=hash_password("admin123"), role="admin")
    db.add_all([admin, User(username="demo", email="demo@sudokugrid.local", password_hash=hash_password("demo1234"))])
    db.flush()
    rng = random.Random(42)
    for difficulty, base in BASES.items():
        solution = solve(base)
        assert solution, f"{difficulty} base puzzle has no solution"
        for n in range(1, 34):
            g, s = shuffle(base, solution, rng)
            db.add(Puzzle(title=f"{difficulty.capitalize()} #{n}", difficulty=difficulty, givens=g, solution=s, author_id=admin.id))
    db.commit()


def partly(givens: str, solution: str, n: int) -> str:
    """Givens with the first n empty cells filled correctly (an in-progress grid)."""
    out, left = list(givens), n
    for i, c in enumerate(givens):
        if c == "0" and left:
            out[i], left = solution[i], left - 1
    return "".join(out)


def seed_showcase(db: Session):
    """Demo users, attempts and comments for the Postman showcase. Idempotent on user 'alice'."""
    if db.scalar(select(User.id).where(User.username == "alice")):
        return
    users = {
        name: User(username=name, email=f"{name}@sudokugrid.local", password_hash=hash_password(pw), is_blocked=blocked)
        for name, pw, blocked in [("alice", "alice123", False), ("bob", "bob12345", False), ("carol", "carol123", True)]
    }
    db.add_all(users.values())
    admin = db.scalar(select(User).where(User.username == "admin"))
    pz = {p.title: p for p in db.scalars(select(Puzzle).where(Puzzle.title.in_(["Easy #1", "Easy #2", "Medium #1", "Hard #1"])))}
    t0 = now() - timedelta(days=3)
    # (user, puzzle, solved, elapsed seconds, cells filled if unsolved)
    plan = [
        ("alice", "Easy #1", True, 312, 0),
        ("alice", "Medium #1", True, 845, 0),
        ("alice", "Hard #1", False, 1260, 20),
        ("bob", "Easy #1", True, 290, 0),
        ("bob", "Easy #2", False, 140, 10),
    ]
    attempts = []
    for k, (u, title, solved, secs, filled) in enumerate(plan):
        p = pz[title]
        start = t0 + timedelta(hours=k * 5)
        a = Attempt(
            user=users[u], puzzle=p, elapsed_seconds=secs, is_solved=solved, started_at=start,
            current_state=p.solution if solved else partly(p.givens, p.solution, filled),
            finished_at=start + timedelta(seconds=secs) if solved else None,
        )
        attempts.append(a)
    db.add_all(attempts)
    db.add_all([
        Comment(attempt=attempts[0], user=users["alice"], text="Warm-up done, naked singles only."),
        Comment(attempt=attempts[0], user=admin, text="Nice time! Try the medium ones next."),
        Comment(attempt=attempts[1], user=users["alice"], text="Needed a hidden pair in box 5."),
        Comment(attempt=attempts[2], user=users["alice"], text="Stuck on row 7, will come back later."),
        Comment(attempt=attempts[3], user=users["bob"], text="Beat alice by 22 seconds :)"),
    ])
    db.commit()
