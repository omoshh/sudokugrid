import os
from datetime import datetime, timezone

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    ForeignKey,
    String,
    Text,
    create_engine,
)
from sqlalchemy.orm import DeclarativeBase, Mapped, Session, mapped_column, relationship

engine = create_engine(os.environ.get("DATABASE_URL", "sqlite:///./dev.db"))


def now():
    return datetime.now(timezone.utc)


def get_db():
    with Session(engine) as db:
        yield db


class Base(DeclarativeBase):
    type_annotation_map = {datetime: DateTime(timezone=True)}


class User(Base):
    __tablename__ = "users"
    id: Mapped[int] = mapped_column(primary_key=True)
    username: Mapped[str] = mapped_column(String(32), unique=True)
    email: Mapped[str] = mapped_column(String(254), unique=True)
    password_hash: Mapped[str] = mapped_column(String(60))
    role: Mapped[str] = mapped_column(String(10), default="member")
    is_blocked: Mapped[bool] = mapped_column(default=False)
    created_at: Mapped[datetime] = mapped_column(default=now)

    attempts: Mapped[list["Attempt"]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )
    comments: Mapped[list["Comment"]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )
    refresh_tokens: Mapped[list["RefreshToken"]] = relationship(
        cascade="all, delete-orphan"
    )
    __table_args__ = (CheckConstraint("role IN ('member', 'admin')"),)


class Puzzle(Base):
    __tablename__ = "puzzles"
    id: Mapped[int] = mapped_column(primary_key=True)
    title: Mapped[str] = mapped_column(String(100))
    difficulty: Mapped[str] = mapped_column(String(10), index=True)
    givens: Mapped[str] = mapped_column(String(81))
    solution: Mapped[str] = mapped_column(String(81))
    author_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL")
    )
    created_at: Mapped[datetime] = mapped_column(default=now)

    attempts: Mapped[list["Attempt"]] = relationship(
        back_populates="puzzle", cascade="all, delete-orphan"
    )
    __table_args__ = (CheckConstraint("difficulty IN ('easy', 'medium', 'hard')"),)


class Attempt(Base):
    __tablename__ = "attempts"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    puzzle_id: Mapped[int] = mapped_column(
        ForeignKey("puzzles.id", ondelete="CASCADE"), index=True
    )
    current_state: Mapped[str] = mapped_column(String(81))
    started_at: Mapped[datetime] = mapped_column(default=now)
    finished_at: Mapped[datetime | None]
    elapsed_seconds: Mapped[int] = mapped_column(default=0)
    is_solved: Mapped[bool] = mapped_column(default=False)

    user: Mapped[User] = relationship(back_populates="attempts")
    puzzle: Mapped[Puzzle] = relationship(back_populates="attempts")
    comments: Mapped[list["Comment"]] = relationship(
        back_populates="attempt", cascade="all, delete-orphan"
    )


class Comment(Base):
    __tablename__ = "comments"
    id: Mapped[int] = mapped_column(primary_key=True)
    attempt_id: Mapped[int] = mapped_column(
        ForeignKey("attempts.id", ondelete="CASCADE"), index=True
    )
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    text: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(default=now)
    updated_at: Mapped[datetime] = mapped_column(default=now, onupdate=now)

    attempt: Mapped[Attempt] = relationship(back_populates="comments")
    user: Mapped[User] = relationship(back_populates="comments")


class RefreshToken(Base):
    """Only the SHA-256 of the token is stored, so a DB leak gives no usable tokens."""

    __tablename__ = "refresh_tokens"
    token_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    expires_at: Mapped[datetime]
