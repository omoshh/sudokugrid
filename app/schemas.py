from datetime import datetime
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator

from .sudoku import is_valid_solution, keeps_givens

Grid = Annotated[str, StringConstraints(pattern=r"^[0-9]{81}$")]
Difficulty = Literal["easy", "medium", "hard"]
Role = Literal["member", "admin"]
Username = Annotated[str, StringConstraints(strip_whitespace=True, pattern=r"^[A-Za-z0-9_]{3,32}$")]
Email = Annotated[str, StringConstraints(strip_whitespace=True, max_length=254, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")]
Password = Annotated[str, Field(min_length=8, max_length=72)]
Title = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
Text = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=2000)]


class Out(BaseModel):
    model_config = ConfigDict(from_attributes=True)


# --- auth ---
class LoginIn(BaseModel):
    username: str
    password: str


class Token(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str


class RefreshIn(BaseModel):
    refresh_token: str


# --- users ---
class UserCreate(BaseModel):
    username: Username
    email: Email
    password: Password


class UserUpdate(BaseModel):
    username: Username | None = None
    email: Email | None = None
    password: Password | None = None
    role: Role | None = None
    is_blocked: bool | None = None


class UserOut(Out):
    id: int
    username: str
    email: str
    role: Role
    is_blocked: bool
    created_at: datetime


# --- puzzles ---
def _check_pair(givens, solution):
    if not is_valid_solution(solution):
        raise ValueError("solution is not a valid completed sudoku")
    if not keeps_givens(givens, solution):
        raise ValueError("givens do not match solution")


class PuzzleCreate(BaseModel):
    title: Title
    difficulty: Difficulty
    givens: Grid
    solution: Grid

    @model_validator(mode="after")
    def pair(self):
        _check_pair(self.givens, self.solution)
        return self


class PuzzleUpdate(BaseModel):
    title: Title | None = None
    difficulty: Difficulty | None = None
    givens: Grid | None = None
    solution: Grid | None = None

    @model_validator(mode="after")
    def pair(self):
        if (self.givens is None) != (self.solution is None):
            raise ValueError("givens and solution must be updated together")
        if self.givens:
            _check_pair(self.givens, self.solution)
        return self


class PuzzleOut(Out):
    """Solution is never exposed."""
    id: int
    title: str
    difficulty: Difficulty
    givens: str
    author_id: int | None
    created_at: datetime


class PuzzlePage(BaseModel):
    items: list[PuzzleOut]
    total: int
    page: int
    size: int


class CheckIn(BaseModel):
    grid: Grid


class CheckOut(BaseModel):
    solved: bool
    complete: bool
    wrong_cells: list[int]


# --- attempts ---
class AttemptUpdate(BaseModel):
    current_state: Grid | None = None
    elapsed_seconds: int | None = Field(None, ge=0)


class AttemptOut(Out):
    id: int
    user_id: int
    puzzle_id: int
    current_state: str
    started_at: datetime
    finished_at: datetime | None
    elapsed_seconds: int
    is_solved: bool


# --- comments ---
class CommentCreate(BaseModel):
    text: Text


class CommentUpdate(BaseModel):
    text: Text


class CommentOut(Out):
    id: int
    attempt_id: int
    user_id: int
    text: str
    created_at: datetime
    updated_at: datetime


# --- profile (combined resource) ---
class Stats(BaseModel):
    attempts: int
    solved: int
    best_seconds: dict[Difficulty, int | None]


class Profile(BaseModel):
    user: UserOut
    stats: Stats
    solved_puzzles: list[PuzzleOut]
    attempts: list[AttemptOut]
