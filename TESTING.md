# Testing and validation

## Commands
- `npm run typecheck` — strict TypeScript validation.
- `npm run lint` — Expo ESLint validation.
- `npm test` — automated tests.
- `npx expo config --type public` — resolved Expo configuration.
- `npx expo start` — start Metro; use Expo Go or a development build on Android.

## Stage 2 validation status
TypeScript, Expo lint, all 18 Jest tests in 3 suites, Expo config/package compatibility checks, Android bundle export, and Metro startup pass. Tests exercise real SQLite migration from v1, idempotent local profile/catalog initialization, food search/custom CRUD/protected deletion, meal create/edit/move/delete and nutrition/name snapshots, manual targets, water CRUD, calculation precision and validation, local-date history, missing-day averages, target consistency, and close/reopen persistence. Physical Android interaction with Expo SQLite remains unverified.

## Stage 3 validation status
Strict typecheck and Expo lint pass. All 24 Jest tests in 4 suites pass, covering Stage 2 nutrition behavior, v1-to-v3 and v2-to-v3 migrations with preserved nutrition/workout rows, exercise search and filters, routine create/edit/duplicate/order, set and rep persistence, pause/resume, rest countdown state, workout completion/history, progression/records, and file-backed active-session restoration. Expo package compatibility check, public config resolution, Metro startup, and Android bundle export pass. Physical Android interaction and haptic behavior remain unverified.

## Stage 4 validation status
Strict TypeScript and Expo lint pass. All 31 Jest tests in 5 suites pass, including v1/v2 migration upgrades, preserved nutrition and workout rows, Stage 2 nutrition, Stage 3 workout behavior, calisthenics catalog search, ordered skill paths, prerequisite/readiness checks over separate training dates, hold/repetition and assistance records, explicit progression completion, workout integration, and file-backed SQLite close/reopen persistence. Android bundle export succeeds. Physical Android interaction and visual review remain unverified.
