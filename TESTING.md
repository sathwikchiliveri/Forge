# Testing and validation

## Commands
- `npm run typecheck` — strict TypeScript validation.
- `npm run lint` — Expo ESLint validation.
- `npm test` — automated tests.
- `npx expo config --type public` — resolved Expo configuration.
- `npx expo start` — start Metro; use Expo Go or a development build on Android.

## Stage 2 validation status
TypeScript, Expo lint, all 18 Jest tests in 3 suites, Expo config/package compatibility checks, Android bundle export, and Metro startup pass. Tests exercise real SQLite migration from v1, idempotent local profile/catalog initialization, food search/custom CRUD/protected deletion, meal create/edit/move/delete and nutrition/name snapshots, manual targets, water CRUD, calculation precision and validation, local-date history, missing-day averages, target consistency, and close/reopen persistence. Physical Android interaction with Expo SQLite remains unverified.
