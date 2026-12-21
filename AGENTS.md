# Repository guide

These instructions apply throughout the repository. This platform lets users publish opinions with an optional location. PostgreSQL with PostGIS is the application database. MongoDB tooling supports legacy imports.

## Development Workflow

- Present a concise implementation plan before every enhancement or refactoring.
- Outline affected files, proposed changes and potential risks.
- Break complex enhancements into small, testable steps.
- Prioritize simplicity, readability and maintainability.
- Wait for explicit approval before implementing or deviating significantly from the approved plan.

## Project structure

- Keep React and TypeScript feature code under `client/src/features/<feature>/`. Use the feature's `api.ts` for request and response types and calls through the shared client in `client/src/services/api.ts`. Use TanStack Query for server state. Keep navigation in `client/src/routes/` and shared layouts in `client/src/layouts/`.
- Mount Express routers in `server/src/app.ts`. Under `server/src/`, keep endpoint paths and middleware ordering in `routes/`. Controllers in `controllers/` validate HTTP input with the feature's Zod schema from `validators/`, call the service, and map results and expected failures to the documented HTTP status and response shape.
- Keep business rules and transaction boundaries in `services/`. A feature service may query the database directly using the pool from `server/src/config/database.ts`. Reuse existing persistence code. Introduce a model or persistence helper when multiple operations share queries or row mapping.
- Keep numbered SQL migrations in `server/migrations/`, database tooling in `server/scripts/`, and backend tests in `server/tests/`.
- Prefer familiar, widely used JavaScript and TypeScript patterns.

## Naming and scope

- Use PascalCase for components, types and classes. Use camelCase for functions, variables and JSON fields. Name operations with verbs, such as `createOpinion`, and use named parameter objects when argument order would be ambiguous.
- Follow neighboring files for filenames, including `<feature>.service.ts`, `<feature>.controller.ts`, `<feature>.validator.ts`, `<feature>.routes.ts`, and PascalCase React component files. Preserve the casing of existing imports.
- Use plural snake_case table names, snake_case columns, descriptive foreign keys such as `author_id`, and index names that identify their table and purpose.
- Keep changes within the requested feature. Preserve existing API shapes, status codes, optional fields and cursor behavior unless the task explicitly changes them. Reuse established utilities before introducing dependencies or shared abstractions.

## CSS guidelines

- Reuse existing components, CSS variables and spacing conventions. Keep selectors simple.
- Build accessible, responsive layouts with Flexbox or Grid, standard units such as `rem`, `px` and `%`, and media queries.
- Use advanced CSS or add a styling dependency only when it solves a specific layout problem.

## Authentication and data handling

- Apply `requireAuth` to protected routes. Derive the acting user's ID from the verified session. Enforce resource-level permissions on the server for reads and writes.
- Parameterize SQL values. Use database constraints for invariants and one checked-out client for every statement in a transaction. Roll back on failure and release the client in a finally block.
- For feeds, apply access and visibility filters in SQL before pagination. Preserve the descending `(created_at, id)` ordering and matching cursor predicate. Cover equal timestamps and page boundaries when changing feed behavior.
- Keep internal SQL errors, tokens, passwords and connection strings out of client responses and logs.

## Database migrations

- Add a new numbered SQL file and register its version in `server/scripts/migrate.ts`. Treat applied migrations as immutable. Check `opin_migrations` when local application status is uncertain. If a migration has reached a shared or deployed database, or its deployment history is unknown, make the change in a new numbered migration. The runner executes pending migrations in one transaction under an advisory lock.
- Match foreign keys to their referenced type and collation. User and opinion IDs are 24-character lowercase hexadecimal text with C collation. Room and location IDs are UUIDs. Use `timestamptz(3)` for timestamps and set `updated_at` explicitly on changes.
- Check migrations against existing rows, older application writes, the legacy import path and integration fixtures that apply migrations explicitly. Choose indexes and deletion behavior for the actual queries and lifecycle. Review large-table locking before deployment.

## HTTP responses
- Set the HTTP status code explicitly on every controller response, including 200 OK

## Commands and verification

Run development commands from the repository root. Use the package directory indicated for checks.

| Directory | Command | Purpose |
| --- | --- | --- |
| root | `npm run dev` | Start client and server together |
| root | `npm run client` or `npm run server` | Start one development process |
| client | `npm run lint` | Run ESLint |
| client | `npm run build` | Type-check and build the Vite client |
| server | `npx --no-install tsc --noEmit` | Type-check the backend |
| server | `npx --no-install tsx --test tests/*.test.ts` | Run the Node test suite |
| server | `npm run db:migrate` | Apply pending migrations to the configured database |

Run relevant checks after implementation. Use a disposable PostgreSQL/PostGIS instance for migration and integration tests. Some tests skip without database configuration. Report passed, skipped, failed or blocked checks accurately, along with changed files, important decisions and unresolved issues.

## Runtime configuration

- Supply `DATABASE_URL`, `JWT_SECRET` and `FRONTEND_URL` through the runtime environment. `PORT` defaults to 5000. Set `NODE_ENV` appropriately for authentication cookie behavior.
- For database-backed tests, point `DATABASE_URL` at a test database. Tests using `LOCATION_TEST_ADMIN_URL` create and drop temporary databases and need a dedicated test account with the corresponding privileges.
- The shared client currently uses a hard-coded local API URL. Check that implementation when changing deployment configuration.
- Keep credentials in local environment settings or the deployment secret store. Document variable names and non-secret examples only.
