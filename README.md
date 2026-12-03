# Enterprise Data Workflow & Integration Platform

[![CI](https://github.com/daodaojiang622/enterprise-data-workflow-and-integration-platform/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/daodaojiang622/enterprise-data-workflow-and-integration-platform/actions/workflows/ci.yml)
[![Frontend coverage](https://img.shields.io/endpoint?url=https://raw.githubusercontent.com/daodaojiang622/enterprise-data-workflow-and-integration-platform/badges/frontend-coverage.json)](https://github.com/daodaojiang622/enterprise-data-workflow-and-integration-platform/actions/workflows/ci.yml)
[![Backend coverage](https://img.shields.io/endpoint?url=https://raw.githubusercontent.com/daodaojiang622/enterprise-data-workflow-and-integration-platform/badges/backend-coverage.json)](https://github.com/daodaojiang622/enterprise-data-workflow-and-integration-platform/actions/workflows/ci.yml)

Originally built as a full-stack event management tool for a healthcare non-profit (BC Cancer); anonymized and refactored into a domain-agnostic, configurable platform for general-purpose data workflow and event coordination.

The platform lets a team plan events, build recipient lists from a contact dataset, and track the tasks and approvals needed to get each event out the door.

## Features

- **Events**: create, edit and delete events with owner, date, region, category and topic.
- **List Generator**: build an event's invite list from the contact database (filtered by region and cancer type, leaving out excluded and deceased contacts), review it in a table and export it as CSV.
- **Tasks**: assign tasks to an event with due dates, an assignee, up to three approvers and comments, and mark them completed.
- **Home dashboard**: overview of events and tasks with quick navigation.
- **Profile**: a basic user profile screen.

## Tech Stack

| Layer    | Technology |
|----------|------------|
| Frontend | React 18, TypeScript, Vite 5, MUI v6 (+ date pickers), Emotion, Zustand, Axios, Day.js |
| Backend  | Node.js, Express 4, better-sqlite3, uuid |
| Database | SQLite (`server/production.db`) |
| Testing  | Vitest 3, React Testing Library, user-event, jsdom, Supertest, V8 coverage |
| Tooling  | ESLint 9, typescript-eslint |

## Project Structure

```
.
├── index.html            # Vite entry HTML
├── vite.config.ts        # Vite + Vitest config
├── .env.example          # VITE_API_URL
├── src/
│   ├── main.tsx          # React entry point
│   ├── App.tsx           # Root component, renders ControlPanel
│   ├── http.ts           # Axios instance; base URL from VITE_API_URL
│   ├── store.ts          # Zustand store: events, tasks and list generation (all API calls)
│   ├── Screens/          # Tab screens: Home, Event, ListGenerator, Task, Profile, UserLogin
│   ├── Components/       # EventForm, TaskForm (with validation), list items
│   ├── Types/            # Shared front-end types
│   ├── Utils/            # Styles, option lists, error messages
│   ├── test/             # Test setup, mocked http, fixtures and UI helpers
│   └── **/*.test.ts(x)   # Tests, next to the code they cover
├── server/
│   ├── server.ts         # createApp() factory with the REST routes; listens on 3500 when run directly
│   ├── sqlite.ts         # SQLiteContainer: schema, data access and list generation
│   ├── types.ts          # Task / Event / Donor / List types
│   ├── tests/            # Supertest integration tests (in-memory SQLite)
│   ├── dist/             # Compiled JS that `npm start` runs
│   ├── production.db     # SQLite database file
│   └── SERVER.md         # Server notes and sample payloads
└── resources/            # Favicon assets
```

## Getting Started

### Prerequisites

- Node.js 20+
- npm

The root `package.json` pins Node 20 through the `node` package, so npm scripts in both the root and `server/` run on that version. The native `better-sqlite3` module is built for it, so use `npm start` / `npm test` rather than calling `node` directly.

### 1. Start the backend

```bash
cd server
npm install
npm run build    # compile server/*.ts into server/dist
npm start        # runs node dist/server.js on http://localhost:3500 (set PORT to change)
```

The server uses `server/production.db`, which is created if it does not exist.

### 2. Start the frontend

From the project root:

```bash
npm install
npm run dev      # Vite dev server, default http://localhost:5173
```

The frontend calls the API at `VITE_API_URL`, defaulting to `http://localhost:3500`. To point it elsewhere, copy [.env.example](.env.example) to `.env` and edit it.

### Available scripts

Root (frontend):

| Script                  | Description |
|-------------------------|-------------|
| `npm run dev`           | Start the Vite dev server |
| `npm run build`         | Type-check (`tsc -b`) and build for production |
| `npm run preview`       | Preview the production build |
| `npm run lint`          | Run ESLint (frontend and server) |
| `npm test`              | Run the frontend tests once |
| `npm run test:watch`    | Run the frontend tests in watch mode |
| `npm run test:coverage` | Run the frontend tests with a coverage report |

`server/`:

| Script                  | Description |
|-------------------------|-------------|
| `npm run build`         | Compile TypeScript into `dist/` |
| `npm start`             | Start the API server |
| `npm test`              | Run the API integration tests |
| `npm run test:coverage` | Run the API tests with a coverage report |

## API Reference

Base URL: `http://localhost:3500`

### Events

| Method | Path | Description |
|--------|------|-------------|
| GET    | `/events` | List all events |
| GET    | `/events/names-ids` | Event ids and titles (for dropdowns) |
| GET    | `/events/titles-status` | Event titles with list-generation status |
| GET    | `/events/:id` | Get one event |
| GET    | `/events/:eventId/list` | Get the contacts in an event's generated list (404 for an unknown event) |
| POST   | `/events` | Create an event; returns `{ id }` (400 without a title) |
| PUT    | `/events/:id` | Update the fields sent; `hasGeneratedList` and `listId` can't be changed here |
| DELETE | `/events/:id` | Delete an event |

### Tasks

| Method | Path | Description |
|--------|------|-------------|
| GET    | `/tasks` | List all tasks |
| GET    | `/tasks/names-status` | Task names with completion status |
| GET    | `/tasks/:id` | Get one task |
| POST   | `/tasks` | Create a task; returns `{ id }`. `name` and `event` (an existing event id) are required |
| PUT    | `/tasks/:id` | Update the fields sent, e.g. `{ "isCompleted": true }` |
| DELETE | `/tasks/:id` | Delete a task |

### Lists

| Method | Path | Description |
|--------|------|-------------|
| GET    | `/lists` | List all contact lists |
| GET    | `/lists/:id` | Get one list's details |
| POST   | `/lists` | Import contacts: `{ listId, donorData: { headers: [...], data: [[...], ...] } }`. Columns are matched by header name |
| POST   | `/lists/generate/:eventId` | Generate an event's invite list (see below) |

A full sample payload for `POST /lists` is in [server/SERVER.md](server/SERVER.md).

#### List generation

`POST /lists/generate/:eventId` selects contacts from the `donors` table:

- **Region**: `donors.city` must match one of `regions` from the request body, or the event's region when the body has none (case-insensitive). With neither, every region matches.
- **Cancer type** (optional): `donors.cancer_type` must match one of `cancerTypes`.
- **Limit** (optional): at most `limit` contacts, largest `total_donations` first.
- Contacts marked `exclude = yes` or `deceased = yes` are always left out.

The body is optional, e.g. `{ "regions": ["Vancouver"], "cancerTypes": ["Lung Cancer"], "limit": 100 }`. Invalid values are ignored.

In one transaction, it creates a `lists` row, links the matched contacts in `listDonor`, sets the event's `hasGeneratedList` and `listId`, and removes the event's previous generated list. It responds `201` with `{ list, eventId, criteria, count, donors }`, or `404` for an unknown event.

## Data Model

SQLite tables created on startup by `SQLiteContainer`:

- **events**: `id`, `title`, `date`, `owner`, `typeOfCancer`, `description`, `region`, `particularTopic`, `hasGeneratedList`, `listId`
- **tasks**: `id`, `taskName`, `event`, `dueDate`, `description`, `comment`, `approver1-3`, `assigner`, `assignee`, `isCompleted`, ...
- **lists**: `listId`, `generateDate`, `eventName`, `description`
- **donors**: contact records (relationship managers, giving history, address, communication preferences, ...)
- **listDonor**: many-to-many join between `lists` and `donors` (cascade delete)

Foreign keys are enforced: deleting an event also deletes its tasks.

Some column names (`typeOfCancer`, `donors`) still come from the original healthcare domain.

## Testing

Both test suites use [Vitest](https://vitest.dev/).

### Frontend (`src/`)

Uses React Testing Library and user-event in jsdom. Tests drive the screens the way a user would (typing, picking options, clicking buttons) and check what appears on screen. Axios is mocked globally in [src/test/setup.ts](src/test/setup.ts), so no test talks to a real server. Each test describes its fake backend with `fakeApi()` from [src/test/fixtures.ts](src/test/fixtures.ts).

They cover the store, event create/edit/delete with form validation and API errors, the task lifecycle including completion toggling, list generation with filters, empty and error states and CSV export, and navigation between tabs. `npm run test:coverage` fails below 85% line coverage.

### Backend (`server/`)

Uses Supertest against `createApp(new SQLiteContainer(':memory:'))`. Each test gets a fresh in-memory database, so tests never touch `production.db`. They cover every route, including 400/404 cases, list generation filtering, `listDonor` linkage and transaction rollback.

```bash
npm test                       # frontend
npm run test:coverage
cd server && npm test          # backend
cd server && npm run test:coverage
```

Coverage reports are written to `coverage/` and `server/coverage/` (both git-ignored).

## Known Limitations / Roadmap

- There is no authentication. `UserLogin` and `Profile` keep a username in session storage only.
- Contacts can only be imported through `POST /lists`; there is no import screen yet.
- Task approvals (`isApprovedByApprover1-3`) are stored and shown, but there is no UI for approving yet.
