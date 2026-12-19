# Repository guide

These instructions apply throughout the repository. This platform lets users publish opinions with an optional location. PostgreSQL with PostGIS is the application database. MongoDB tooling supports legacy imports.

## Project structure

- Keep React and TypeScript feature code under `client/src/features/<feature>/`. Use the feature's `api.ts` for request and response types and calls through the shared client in `client/src/services/api.ts`. Use TanStack Query for server state. Keep navigation in `client/src/routes/` and shared layouts in `client/src/layouts/`.
- Mount Express routers in `server/src/app.ts`. Keep endpoint paths and middleware ordering in `routes/`, HTTP parsing and response mapping in `controllers/`, Zod schemas in `validators/`, and business rules and transaction boundaries in `services/` under `server/src/`.
- Follow the existing model or persistence service for SQL and row mapping. Use the pool from `server/src/config/database.ts`. Keep numbered SQL migrations in `server/migrations/`, database tooling in `server/scripts/`, and backend tests in `server/tests/`.

## Naming and scope

- Use PascalCase for components, types and classes. Use camelCase for functions, variables and JSON fields. Name operations with verbs, such as `createOpinion`, and use named parameter objects when argument order would be ambiguous.
- Follow neighboring files for filenames, including `<feature>.service.ts`, `<feature>.controller.ts`, `<feature>.validator.ts`, `<feature>.routes.ts`, and PascalCase React component files. Preserve the casing of existing imports.
- Use plural snake_case table names, snake_case columns, descriptive foreign keys such as `author_id`, and index names that identify their table and purpose.
- Keep changes within the requested feature. Preserve existing API shapes, status codes, optional fields and cursor behavior unless the task explicitly changes them. Reuse established utilities before introducing dependencies or shared abstractions.

## CSS Guidelines

- Prefer conventional, widely used CSS patterns with a focus on readability, simplicity and maintainability.
- Use Flexbox, Grid, standard sizing properties, consistent spacing and media queries for responsive layouts.
- Prefer `rem`, `px` and `%` units where appropriate.
- Avoid unnecessary use of `clamp()`, `min()`, `max()`, complex `calc()`, dynamic viewport units, advanced selectors and complex nesting.
- Reuse existing CSS variables, components and styling conventions.
- Avoid excessive specificity, `!important`, unnecessary positioning and visual effects.
- Ensure responsive layouts, accessibility and consistent styling.
- Use advanced CSS features only when they provide a clear benefit over simpler alternatives.
- Do not overengineer styling or introduce new styling dependencies without justification.

## Authentication and data handling

- Apply `requireAuth` to protected routes. Derive the acting user's ID from the verified session. Validate untrusted input at the HTTP boundary and enforce resource-level permissions on the server for reads and writes.
- Parameterize SQL values. Use database constraints for invariants and one checked-out client for every statement in a transaction. Roll back on failure and release the client in a finally block.
- For feeds, apply access and visibility filters in SQL before pagination. Preserve the descending `(created_at, id)` ordering and matching cursor predicate. Cover equal timestamps and page boundaries when changing feed behavior.
- Map expected failures to the endpoint's documented HTTP status and error shape. Keep internal SQL errors, tokens, passwords and connection strings out of client responses and logs.

## Database migrations

- Add a new numbered SQL file and register its version in `server/scripts/migrate.ts`. Treat applied migrations as immutable. The runner executes pending migrations in one transaction under an advisory lock.
- Match foreign keys to their referenced type and collation. User and opinion IDs are 24-character lowercase hexadecimal text with C collation. Location IDs are UUIDs. Use `timestamptz(3)` for timestamps and set `updated_at` explicitly on changes.
- Check migrations against existing rows, older application writes, the legacy import path and integration fixtures that apply migrations explicitly. Choose indexes and deletion behavior for the actual queries and lifecycle. Review large-table locking before deployment.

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
