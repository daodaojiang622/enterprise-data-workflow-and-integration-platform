# Enterprise Data Workflow & Integration Platform

Originally built as a full-stack event management tool for a healthcare non-profit (BC Cancer); anonymized and refactored into a domain-agnostic, configurable platform for general-purpose data workflow and event coordination.

The platform lets a team plan events, build recipient lists from a contact dataset, and track the tasks and approvals needed to get each event out the door.

## Features

- **Events**: create, edit and delete events with owner, date, region, category and topic.
- **List Generator**: attach a contact list to an event and review the selected records in a table.
- **Tasks**: assign tasks to an event with due dates, an assigner/assignee, up to three approvers, comments and completion status.
- **Home dashboard**: overview of events and tasks with quick navigation.
- **Profile**: a basic user profile screen.

## Tech Stack

| Layer    | Technology |
|----------|------------|
| Frontend | React 18, TypeScript, Vite 5, MUI v6 (+ date pickers), Emotion, React Router v6, Zustand, Axios, Day.js |
| Backend  | Node.js, Express 4, better-sqlite3, uuid |
| Database | SQLite (`server/production.db`) |
| Tooling  | ESLint 9, typescript-eslint, Jest + ts-jest (configured, see [Testing](#testing)) |

## Project Structure

```
.
├── index.html            # Vite entry HTML
├── vite.config.ts        # Vite config (React plugin)
├── src/
│   ├── main.tsx          # React entry point
│   ├── App.tsx           # Root component, renders ControlPanel
│   ├── http.ts           # Axios instance; prefixes requests with http://localhost:3500
│   ├── store.ts          # Zustand store for events
│   ├── Screens/          # Tab screens: Home, Event, ListGenerator, Task, Profile, ...
│   ├── Components/       # Forms and list items (EventForm, TaskForm, ...)
│   ├── Types/            # Shared front-end types
│   └── Utils/Style.tsx   # Shared styles
├── server/
│   ├── server.ts         # Express app and REST routes (port 3500)
│   ├── sqlite.ts         # SQLiteContainer: schema creation and data access
│   ├── types.ts          # Task / Event / Donor / List types
│   ├── dist/             # Compiled JS that `npm start` runs
│   ├── production.db     # SQLite database file
│   └── SERVER.md         # Server notes and sample payloads
└── resources/            # Favicon assets
```

## Getting Started

### Prerequisites

- Node.js 20+
- npm

### 1. Start the backend

```bash
cd server
npm install
npx tsc          # compile server/*.ts into server/dist
npm start        # runs node dist/server.js on http://localhost:3500
```

> **Note:** the server runs as native ESM, so the compiled `dist/server.js` must import `./sqlite.js` (with the `.js` extension). The source `server.ts` imports `./sqlite`, so after recompiling you need to fix that import line in `dist/server.js` (see [server/SERVER.md](server/SERVER.md)).

### 2. Start the frontend

From the project root:

```bash
npm install
npm run dev      # Vite dev server, default http://localhost:5173
```

The frontend expects the API at `http://localhost:3500` (hard-coded in [src/http.ts](src/http.ts)).

### Available scripts (root)

| Script            | Description |
|-------------------|-------------|
| `npm run dev`     | Start the Vite dev server |
| `npm run build`   | Type-check (`tsc -b`) and build for production |
| `npm run preview` | Preview the production build |
| `npm run lint`    | Run ESLint |

## API Reference

Base URL: `http://localhost:3500`

### Events

| Method | Path | Description |
|--------|------|-------------|
| GET    | `/events` | List all events |
| GET    | `/events/names-ids` | Event ids and titles (for dropdowns) |
| GET    | `/events/titles-status` | Event titles with list-generation status |
| GET    | `/events/:id` | Get one event |
| GET    | `/events/:eventId/list` | Get the list attached to an event |
| POST   | `/events` | Create an event |
| PUT    | `/events/:id` | Update an event |
| DELETE | `/events/:id` | Delete an event |

### Tasks

| Method | Path | Description |
|--------|------|-------------|
| GET    | `/tasks` | List all tasks |
| GET    | `/tasks/names-status` | Task names with completion status |
| GET    | `/tasks/:id` | Get one task |
| POST   | `/tasks` | Create a task |
| PUT    | `/tasks/:id` | Update a task |
| DELETE | `/tasks/:id` | Delete a task |

### Lists

| Method | Path | Description |
|--------|------|-------------|
| GET    | `/lists` | List all contact lists |
| GET    | `/lists/:id` | Get one list with its records |
| POST   | `/lists` | Import a list: `{ listId, donorData: { headers: [...], data: [[...], ...] } }` |
| POST   | `/lists/generate/:eventId` | Mark an event as having a generated list |

A full sample payload for `POST /lists` is in [server/SERVER.md](server/SERVER.md).

## Data Model

SQLite tables created on startup by `SQLiteContainer`:

- **events**: `id`, `title`, `date`, `owner`, `typeOfCancer`, `description`, `region`, `particularTopic`, `hasGeneratedList`, `listId`
- **tasks**: `id`, `taskName`, `event`, `dueDate`, `description`, `comment`, `approver1-3`, `assigner`, `assignee`, `isCompleted`, ...
- **lists**: `listId`, `generateDate`, `eventName`, `description`
- **donors**: contact records (relationship managers, giving history, address, communication preferences, ...)
- **listDonor**: many-to-many join between `lists` and `donors` (cascade delete)

Some column names (`typeOfCancer`, `donors`) still come from the original healthcare domain.

## Testing

Jest and ts-jest are installed and [jest.config.cjs](jest.config.cjs) exists, but the test setup is not finished yet:

- There is no `test` script in `package.json`.
- The config references `identity-obj-proxy`, which is not installed.
- `testEnvironment` is `node`, so it cannot render React components.
- There are no test files in the repository yet.

## Known Limitations / Roadmap

- `POST /lists/generate/:eventId` only sets the event's `hasGeneratedList` flag. It does not yet filter contacts by event criteria.
- The API base URL is hard-coded. It should move to a Vite env variable (`VITE_API_URL`).
- There is no authentication. `UserLogin` and `Profile` are UI-only.
- The server build requires manually fixing the `.js` import extension.
- Planned: set up a test suite (likely Vitest + React Testing Library for the frontend, supertest for the API).
