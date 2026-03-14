# Project Cloud (personal)

Two projects:
- `backend/`: Java (Maven) Spring Boot APIs + PostgreSQL + local file storage
- `frontend/`: React app that uses the backend APIs

## Local dev (quick start)

Prereqs: Java 21 + Maven (backend), Node.js 20+ (frontend), Docker (optional for Postgres).

1) Backend (uses `backend/src/main/resources/application.properties`):

```powershell
cd backend
mvn spring-boot:run
```

2) Frontend:

```powershell
cd frontend
$env:VITE_API_BASE_URL="http://localhost:8080"
npm install
npm run dev
```

## Notes
- Registration requires `APP_REGISTRATION_ACCESS_CODE` (configured only in the backend).
- DB schema is managed by Flyway migrations in `backend/src/main/resources/db/migration/`.
