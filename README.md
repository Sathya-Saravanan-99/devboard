# DevBoard

A personal portfolio project by **Sathya S** — a small team task-management app
built to demonstrate a full-stack TypeScript workflow end to end. This is a
personal/learning project, not client or production work.

**Stack:** Node.js · TypeScript · Express · REST API · Vue 3 · SQLite ·
JWT auth · Zod validation · Vitest + Supertest · Docker

## What it does

- Register / log in with hashed passwords (bcrypt) and JWT bearer tokens
- Create projects; each user only ever sees their own data (ownership is
  enforced in every query, and covered by tests)
- Kanban-style board in Vue: tasks in To do / In progress / Done columns,
  move tasks between columns, add and delete tasks
- Task filtering (project, status, search), pagination, and a
  counts-by-status summary endpoint
- Input validation with Zod, consistent JSON error responses, Helmet + CORS
- OpenAPI 3 spec in [`openapi.yaml`](./openapi.yaml)

## Architecture

```
apps/
  api/   Express + TypeScript REST API
    src/
      routes/      auth, projects, tasks
      middleware/  JWT auth guard
      lib/db.ts    data layer — all SQL lives here, behind repository
                   functions (users / projects / tasks)
      seed.ts      demo data
    tests/         Vitest + Supertest integration tests (in-memory DB)
  web/   Vue 3 + Vite single-page app (talks to the API via /api proxy)
openapi.yaml       API specification
Dockerfile         API image (multi-stage)
docker-compose.yml API + persistent SQLite volume
```

SQLite (via Node's built-in `node:sqlite`, Node 22+) keeps the project
runnable anywhere with zero setup — no database server and no native build
step. Because all SQL is isolated in `apps/api/src/lib/db.ts`, moving to
MySQL/PostgreSQL or an ORM such as Prisma only means reimplementing that one
module; routes and tests stay unchanged.

## Run it locally

Requires Node.js 22+.

```bash
npm install

# Terminal 1 — API on http://localhost:4000
cd apps/api
JWT_SECRET="a-long-random-string" npm run db:seed   # demo user + sample board
JWT_SECRET="a-long-random-string" npm run dev

# Terminal 2 — web app on http://localhost:5173
npm run dev:web
```

Open http://localhost:5173 and log in with the seeded demo account
(prefilled in the form):

- Email: `demo@devboard.local`
- Password: `demo-password`

Environment variables (see `.env.example`): `JWT_SECRET` (required),
`DATABASE_PATH` (default `devboard.db`), `PORT` (default `4000`),
`CORS_ORIGIN` (default `http://localhost:5173`).

## Tests and build

```bash
npm test        # API integration tests (Vitest + Supertest, in-memory SQLite)
npm run build   # type-check + build API (tsc) and web (vue-tsc + Vite)
```

## Live demo deployment

The production image is a single service: the API also serves the built
Vue app, so one URL is both the demo site and the API. `render.yaml` is a
Render Blueprint (free tier) — connect the repo in Render and it deploys
with a generated `JWT_SECRET`; the demo account is re-seeded on boot.

## Docker

```bash
JWT_SECRET="a-long-random-string" docker compose up --build
curl http://localhost:4000/health
```

The SQLite file persists in the `devboard-data` volume.

## API summary

| Method | Route | Notes |
| --- | --- | --- |
| GET | `/health` | Health check |
| POST | `/api/auth/register` | Returns user + JWT |
| POST | `/api/auth/login` | Returns user + JWT |
| GET | `/api/auth/me` | Current user (Bearer token) |
| GET/POST | `/api/projects` | List (with task counts) / create |
| GET/PATCH/DELETE | `/api/projects/:id` | Own projects only |
| GET/POST | `/api/tasks` | Filters: `projectId`, `status`, `search`; pagination |
| GET | `/api/tasks/stats/summary` | Task counts by status |
| PATCH/DELETE | `/api/tasks/:id` | Own tasks only |

Full request/response details: [`openapi.yaml`](./openapi.yaml).

## Ideas for next steps

- Refresh tokens and password reset
- Project sharing / team members with roles
- Drag-and-drop on the board, due-date reminders
