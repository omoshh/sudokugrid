# SudokuGrid API

FastAPI + SQLAlchemy + PostgreSQL 16, run with Docker Compose.

## Run

    docker compose up --build

- API: http://localhost:8000/api
- Interactive docs (Swagger UI): http://localhost:8000/docs, OpenAPI spec: http://localhost:8000/openapi.json
- `app/` is mounted into the container with `--reload`, so code edits apply without rebuilding.
- On first start, tables are created and 99 puzzles (33 per difficulty) plus users
  `admin` / `admin123` (admin) and `demo` / `demo1234` (member) are seeded.
- Reset DB: `docker compose down -v`.

## Authentication & authorisation

JWT (HS256) bearer tokens. Log in with `POST /api/auth/login` and a JSON body
`{"username": "...", "password": "..."}`. Send the returned `access_token` in each request as
`Authorization: Bearer <token>`. In Swagger UI, click **Authorize** and paste the token.

- Login returns two tokens:
  - `access_token`: a JWT sent with each request. It expires after `JWT_TTL_MINUTES` (default 15).
  - `refresh_token`: a random string, valid for `JWT_REFRESH_TTL_DAYS` (default 7).
    Send it to `POST /api/auth/refresh` as `{"refresh_token": "..."}` to get a new pair.
    Each refresh token works only once. The server stores only its SHA-256 hash.
- `POST /api/auth/logout` with `{"refresh_token": "..."}` revokes the refresh token (204).
  The access token stays valid until it expires, at most 15 minutes.
- Access tokens are signed with `JWT_SECRET`.
  Set a strong `JWT_SECRET` in production (compose default: `change-me-in-production`).
- The role and block state are read from the DB on each request. A role change or a block
  takes effect at once. A deleted user's token stops working.

| Access | Endpoints |
|---|---|
| Public | `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `POST /users`, `GET /puzzles`, `GET /puzzles/{pid}`, `POST /puzzles/{pid}/check` |
| Any logged-in user | `GET /auth/me`, start attempts (owner = caller), comment on own attempts |
| Owner or admin | `GET/PATCH/DELETE /users/{id}`, `/users/{id}/profile`, attempts and their comments; edit/delete a comment = its author or admin |
| Admin only | `GET /users`, create/edit/delete puzzles, change `role` / `is_blocked` |

`GET /puzzles/{pid}/attempts` returns all attempts for an admin, and only the caller's own attempts for a member.
`user_id` and `author_id` are no longer in request bodies. They come from the token.

## Endpoints

| Method | Path | Description |
|---|---|---|
| POST | /auth/login | Get an access + refresh token |
| POST | /auth/refresh | Swap a refresh token for a new pair |
| POST | /auth/logout | Revoke a refresh token |
| GET | /auth/me | Current user |
| GET | /users | List users |
| POST | /users | Register user |
| GET / PATCH / DELETE | /users/{id} | Read / edit (incl. role, block) / remove user |
| GET | /users/{id}/profile | Combined: user + statistics + solved puzzles + attempts |
| GET | /puzzles?page&size&difficulty&title | Paginated, filtered catalog |
| POST | /puzzles | Create puzzle (givens + solution validated) |
| GET / PATCH / DELETE | /puzzles/{pid} | Read / edit / remove puzzle |
| POST | /puzzles/{pid}/check | Stateless check of a grid (guest play) |
| GET / POST | /puzzles/{pid}/attempts | List / start attempt |
| GET / PATCH / DELETE | /puzzles/{pid}/attempts/{aid} | Read / save progress / remove attempt |
| POST | /puzzles/{pid}/attempts/{aid}/submit | Verify against stored solution |
| GET / POST | /puzzles/{pid}/attempts/{aid}/comments | List / add comment |
| GET / PATCH / DELETE | /puzzles/{pid}/attempts/{aid}/comments/{cid} | Read / edit / delete comment |

Grids are 81-char strings, row-major, `0` = empty. The puzzle solution is never returned.

Status codes: 200 OK, 201 Created, 204 No Content, 400 malformed JSON,
401 missing/invalid/expired token or wrong login, 403 not allowed (wrong role, not owner, blocked user), 404 not found
(also when a child is requested under the wrong parent), 409 conflict (duplicate username/email,
attempt already solved), 422 validation error.

## Frontend

React app (Vite) in `frontend/`. It is a client of this API: start the API first.

    docker compose up            # API on http://localhost:8000
    cd frontend
    npm install
    npm run dev                  # http://localhost:5173

