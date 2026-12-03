import os
from contextlib import asynccontextmanager
from typing import Annotated

from fastapi import APIRouter, Depends, FastAPI, HTTPException, Query, Request, Response
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from . import schemas as s
from .auth import Admin, Me, issue_tokens, require_self_or_admin, take_refresh, verify_password
from .db import Attempt, Base, Comment, Puzzle, User, engine, get_db, now
from .seed import hash_password, seed
from .sudoku import conflicts, keeps_givens


@asynccontextmanager
async def lifespan(_):
    # ponytail: create_all instead of migrations, add Alembic once the schema starts changing
    Base.metadata.create_all(engine)
    if os.environ.get("ENV", "").upper() == "DEV":  # demo users and puzzles only in development
        with Session(engine) as db:
            seed(db)
    yield


app = FastAPI(title="SudokuGrid API", version="2.0", lifespan=lifespan)
api = APIRouter(prefix="/api")
DB = Annotated[Session, Depends(get_db)]


@app.exception_handler(RequestValidationError)
async def validation_error(_: Request, exc: RequestValidationError):
    # malformed JSON is a bad request; well-formed JSON with bad values is unprocessable
    code = 400 if any(e["type"] == "json_invalid" for e in exc.errors()) else 422
    return JSONResponse(
        status_code=code, content={"detail": jsonable_encoder(exc.errors())}
    )


def found(obj, name):
    if obj is None:
        raise HTTPException(404, f"{name} not found")
    return obj


def commit(db: Session):
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            409,
            "Conflicts with an existing resource (e.g. duplicate username or email)",
        )


def get_attempt(db: Session, puzzle_id: int, attempt_id: int, me: User) -> Attempt:
    found(db.get(Puzzle, puzzle_id), "Puzzle")
    a = db.get(Attempt, attempt_id)
    if a is None or a.puzzle_id != puzzle_id:
        raise HTTPException(404, "Attempt not found")
    require_self_or_admin(me, a.user_id)
    return a


def get_comment(
    db: Session, puzzle_id: int, attempt_id: int, comment_id: int, me: User
) -> Comment:
    get_attempt(db, puzzle_id, attempt_id, me)
    c = db.get(Comment, comment_id)
    if c is None or c.attempt_id != attempt_id:
        raise HTTPException(404, "Comment not found")
    return c


# ---------------- auth ----------------
@api.post("/auth/login", response_model=s.Token, tags=["auth"])
def login(body: s.LoginIn, db: DB):
    u = db.scalar(select(User).where(User.username == body.username))
    if u is None or not verify_password(body.password, u.password_hash):
        raise HTTPException(
            401, "Invalid username or password", headers={"WWW-Authenticate": "Bearer"}
        )
    if u.is_blocked:
        raise HTTPException(403, "User is blocked")
    tokens = issue_tokens(db, u)
    commit(db)
    return tokens


@api.post("/auth/refresh", response_model=s.Token, tags=["auth"])
def refresh(body: s.RefreshIn, db: DB):
    """Swap a refresh token for a new pair; the old refresh token stops working."""
    tokens = issue_tokens(db, take_refresh(db, body.refresh_token))
    commit(db)
    return tokens


@api.post("/auth/logout", status_code=204, tags=["auth"])
def logout(body: s.RefreshIn, db: DB):
    """Revoke the refresh token. The access token still works until it expires (max 15 min)."""
    take_refresh(db, body.refresh_token)
    commit(db)
    return Response(status_code=204)


@api.get("/auth/me", response_model=s.UserOut, tags=["auth"])
def me(me: Me):
    return me


# ---------------- users ----------------
@api.get("/users", response_model=list[s.UserOut], tags=["users"])
def list_users(db: DB, _: Admin):
    return db.scalars(select(User).order_by(User.id)).all()


@api.post("/users", response_model=s.UserOut, status_code=201, tags=["users"])
def create_user(body: s.UserCreate, db: DB):
    u = User(
        username=body.username,
        email=body.email.lower(),
        password_hash=hash_password(body.password),
    )
    db.add(u)
    commit(db)
    return u


@api.get("/users/{user_id}", response_model=s.UserOut, tags=["users"])
def get_user(user_id: int, db: DB, me: Me):
    require_self_or_admin(me, user_id)
    return found(db.get(User, user_id), "User")


@api.patch("/users/{user_id}", response_model=s.UserOut, tags=["users"])
def update_user(user_id: int, body: s.UserUpdate, db: DB, me: Me):
    require_self_or_admin(me, user_id)
    u = found(db.get(User, user_id), "User")
    data = body.model_dump(exclude_unset=True)
    if me.role != "admin" and data.keys() & {"role", "is_blocked"}:
        raise HTTPException(403, "Only admins can change role or block users")
    if "password" in data:
        u.password_hash = hash_password(data.pop("password"))
    if "email" in data:
        data["email"] = data["email"].lower()
    for k, v in data.items():
        setattr(u, k, v)
    commit(db)
    return u


@api.delete("/users/{user_id}", status_code=204, tags=["users"])
def delete_user(user_id: int, db: DB, me: Me):
    require_self_or_admin(me, user_id)
    db.delete(found(db.get(User, user_id), "User"))
    commit(db)
    return Response(status_code=204)


@api.get("/users/{user_id}/profile", response_model=s.Profile, tags=["users"])
def profile(user_id: int, db: DB, me: Me):
    require_self_or_admin(me, user_id)
    u = found(db.get(User, user_id), "User")
    attempts = db.scalars(
        select(Attempt)
        .where(Attempt.user_id == user_id)
        .order_by(Attempt.started_at.desc())
    ).all()
    solved = [a for a in attempts if a.is_solved]
    best = {
        difficulty: seconds
        for difficulty, seconds in db.execute(
            select(Puzzle.difficulty, func.min(Attempt.elapsed_seconds))
            .join(Attempt.puzzle)
            .where(Attempt.user_id == user_id, Attempt.is_solved)
            .group_by(Puzzle.difficulty)
        )
    }
    return {
        "user": u,
        "stats": {
            "attempts": len(attempts),
            "solved": len(solved),
            "best_seconds": {d: best.get(d) for d in ("easy", "medium", "hard")},
        },
        "solved_puzzles": list({a.puzzle_id: a.puzzle for a in solved}.values()),
        "attempts": attempts,
    }


# ---------------- puzzles ----------------
@api.get("/puzzles", response_model=s.PuzzlePage, tags=["puzzles"])
def list_puzzles(
    db: DB,
    page: int = Query(1, ge=1),
    size: int = Query(20, ge=1, le=100),
    difficulty: s.Difficulty | None = None,
    title: str | None = Query(None, max_length=100),
):
    q = select(Puzzle)
    if difficulty:
        q = q.where(Puzzle.difficulty == difficulty)
    if title:
        q = q.where(Puzzle.title.ilike(f"%{title}%"))
    total = db.scalar(select(func.count()).select_from(q.subquery()))
    items = db.scalars(
        q.order_by(Puzzle.id).offset((page - 1) * size).limit(size)
    ).all()
    return {"items": items, "total": total, "page": page, "size": size}


@api.post("/puzzles", response_model=s.PuzzleOut, status_code=201, tags=["puzzles"])
def create_puzzle(body: s.PuzzleCreate, db: DB, me: Admin):
    p = Puzzle(**body.model_dump(), author_id=me.id)
    db.add(p)
    commit(db)
    return p


@api.get("/puzzles/{puzzle_id}", response_model=s.PuzzleOut, tags=["puzzles"])
def get_puzzle(puzzle_id: int, db: DB):
    return found(db.get(Puzzle, puzzle_id), "Puzzle")


@api.patch("/puzzles/{puzzle_id}", response_model=s.PuzzleOut, tags=["puzzles"])
def update_puzzle(puzzle_id: int, body: s.PuzzleUpdate, db: DB, _: Admin):
    p = found(db.get(Puzzle, puzzle_id), "Puzzle")
    for k, v in body.model_dump(exclude_unset=True).items():
        setattr(p, k, v)
    commit(db)
    return p


@api.delete("/puzzles/{puzzle_id}", status_code=204, tags=["puzzles"])
def delete_puzzle(puzzle_id: int, db: DB, _: Admin):
    db.delete(found(db.get(Puzzle, puzzle_id), "Puzzle"))
    commit(db)
    return Response(status_code=204)


@api.post("/puzzles/{puzzle_id}/check", response_model=s.CheckOut, tags=["puzzles"])
def check_puzzle(puzzle_id: int, body: s.CheckIn, db: DB):
    """Stateless check for guests: which filled cells are wrong."""
    p = found(db.get(Puzzle, puzzle_id), "Puzzle")
    if not keeps_givens(p.givens, body.grid):
        raise HTTPException(422, "Grid changes given cells")
    wrong = [
        i
        for i, (c, sol) in enumerate(zip(body.grid, p.solution))
        if c != "0" and c != sol
    ]
    return {
        "solved": body.grid == p.solution,
        "complete": "0" not in body.grid,
        "wrong_cells": wrong,
    }


# ---------------- attempts ----------------
@api.get(
    "/puzzles/{puzzle_id}/attempts",
    response_model=list[s.AttemptOut],
    tags=["attempts"],
)
def list_attempts(puzzle_id: int, db: DB, me: Me):
    """Admins see every attempt, members only their own."""
    found(db.get(Puzzle, puzzle_id), "Puzzle")
    q = select(Attempt).where(Attempt.puzzle_id == puzzle_id)
    if me.role != "admin":
        q = q.where(Attempt.user_id == me.id)
    return db.scalars(q.order_by(Attempt.id)).all()


@api.post(
    "/puzzles/{puzzle_id}/attempts",
    response_model=s.AttemptOut,
    status_code=201,
    tags=["attempts"],
)
def create_attempt(puzzle_id: int, db: DB, me: Me):
    p = found(db.get(Puzzle, puzzle_id), "Puzzle")
    a = Attempt(puzzle_id=p.id, user_id=me.id, current_state=p.givens)
    db.add(a)
    commit(db)
    return a


@api.get(
    "/puzzles/{puzzle_id}/attempts/{attempt_id}",
    response_model=s.AttemptOut,
    tags=["attempts"],
)
def read_attempt(puzzle_id: int, attempt_id: int, db: DB, me: Me):
    return get_attempt(db, puzzle_id, attempt_id, me)


@api.patch(
    "/puzzles/{puzzle_id}/attempts/{attempt_id}",
    response_model=s.AttemptOut,
    tags=["attempts"],
)
def update_attempt(
    puzzle_id: int, attempt_id: int, body: s.AttemptUpdate, db: DB, me: Me
):
    """Save progress."""
    a = get_attempt(db, puzzle_id, attempt_id, me)
    if a.is_solved:
        raise HTTPException(409, "Attempt already solved")
    if body.current_state is not None and not keeps_givens(
        a.puzzle.givens, body.current_state
    ):
        raise HTTPException(422, "current_state changes given cells")
    for k, v in body.model_dump(exclude_unset=True, exclude_none=True).items():
        setattr(a, k, v)
    commit(db)
    return a


@api.delete(
    "/puzzles/{puzzle_id}/attempts/{attempt_id}", status_code=204, tags=["attempts"]
)
def delete_attempt(puzzle_id: int, attempt_id: int, db: DB, me: Me):
    db.delete(get_attempt(db, puzzle_id, attempt_id, me))
    commit(db)
    return Response(status_code=204)


@api.post(
    "/puzzles/{puzzle_id}/attempts/{attempt_id}/submit",
    response_model=s.AttemptOut,
    tags=["attempts"],
)
def submit_attempt(puzzle_id: int, attempt_id: int, db: DB, me: Me):
    """Verify saved state against the stored solution; marks the attempt solved on success."""
    a = get_attempt(db, puzzle_id, attempt_id, me)
    if a.is_solved:
        raise HTTPException(409, "Attempt already solved")
    if a.current_state != a.puzzle.solution:
        bad = (
            "incomplete"
            if "0" in a.current_state
            else f"{len(conflicts(a.current_state))} conflicting cells"
        )
        raise HTTPException(422, f"Solution incorrect ({bad})")
    a.is_solved, a.finished_at = True, now()
    commit(db)
    return a


# ---------------- comments ----------------
C = "/puzzles/{puzzle_id}/attempts/{attempt_id}/comments"


@api.get(C, response_model=list[s.CommentOut], tags=["comments"])
def list_comments(puzzle_id: int, attempt_id: int, db: DB, me: Me):
    get_attempt(db, puzzle_id, attempt_id, me)
    return db.scalars(
        select(Comment).where(Comment.attempt_id == attempt_id).order_by(Comment.id)
    ).all()


@api.post(C, response_model=s.CommentOut, status_code=201, tags=["comments"])
def create_comment(
    puzzle_id: int, attempt_id: int, body: s.CommentCreate, db: DB, me: Me
):
    get_attempt(db, puzzle_id, attempt_id, me)
    c = Comment(attempt_id=attempt_id, user_id=me.id, text=body.text)
    db.add(c)
    commit(db)
    return c


@api.get(C + "/{comment_id}", response_model=s.CommentOut, tags=["comments"])
def read_comment(puzzle_id: int, attempt_id: int, comment_id: int, db: DB, me: Me):
    return get_comment(db, puzzle_id, attempt_id, comment_id, me)


@api.patch(C + "/{comment_id}", response_model=s.CommentOut, tags=["comments"])
def update_comment(
    puzzle_id: int,
    attempt_id: int,
    comment_id: int,
    body: s.CommentUpdate,
    db: DB,
    me: Me,
):
    c = get_comment(db, puzzle_id, attempt_id, comment_id, me)
    require_self_or_admin(me, c.user_id)
    c.text = body.text
    commit(db)
    return c


@api.delete(C + "/{comment_id}", status_code=204, tags=["comments"])
def delete_comment(puzzle_id: int, attempt_id: int, comment_id: int, db: DB, me: Me):
    c = get_comment(db, puzzle_id, attempt_id, comment_id, me)
    require_self_or_admin(me, c.user_id)
    db.delete(c)
    commit(db)
    return Response(status_code=204)


app.include_router(api)
