# Backend (Spring Boot)

## What it does
- JWT auth (`/api/auth/login`, `/api/auth/register`)
- Registration gated by backend access code (`app.registration.access-code`)
- Per-user file storage on disk (`app.storage.root`)
- Postgres schema managed by Flyway (`src/main/resources/db/migration/`)

## Configuration
Primary config: `src/main/resources/application.properties`.

Optional overrides via env vars:
- `APP_DB_URL`, `APP_DB_USERNAME`, `APP_DB_PASSWORD`
- DB auto-create: `APP_DB_AUTO_CREATE` (default `true`)
- Admin DB: `APP_DB_ADMIN_DB` (default `postgres`)
- Optional admin creds: `APP_DB_ADMIN_USERNAME`, `APP_DB_ADMIN_PASSWORD`

## API
- `GET /api/health`
- `GET /api/me` -> `{ id, username }`
- `POST /api/auth/register` `{ username, password, accessCode }` -> `{ token }`
- `POST /api/auth/login` `{ username, password }` -> `{ token }`
- `GET /api/files` -> list
- `POST /api/files` (multipart field `file`) -> metadata
- `GET /api/files/{id}/download`
- `GET /api/files/{id}/content` (inline; for preview)
- `DELETE /api/files/{id}`

Swagger UI (when running): `/swagger-ui.html`
