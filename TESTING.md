# Testing and validation

## Commands
- `npm run typecheck` — strict TypeScript validation.
- `npm run lint` — Expo ESLint validation.
- `npm test` — automated tests.
- `npx expo config --type public` — resolved Expo configuration.
- `npx expo start` — start Metro; use Expo Go or a development build on Android.

## Stage 1 validation status
TypeScript, Expo lint, Jest migration tests against both an in-memory adapter and Node's SQLite engine, Expo's package compatibility check, resolved app configuration, Android bundle export, and Metro startup pass. The Metro server reached `http://localhost:8099`. Physical Android hardware remains unverified.
