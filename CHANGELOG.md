# Changelog

## Stage 4 — calisthenics engine
- Added transactional migration v4 for calisthenics catalog metadata, prerequisites, six skill pathways, user progression, skill sessions, attempt history, and skill personal records.
- Added an offline curated movement catalog, searchable movement filters, exercise detail pages, and bodyweight movements in the shared workout exercise catalog.
- Added Planche, Front Lever, Back Lever, Handstand, L-Sit, and Muscle-up progression pathways with configurable targets, assistance ceilings, and distinct-day requirements. Completing a level requires readiness plus explicit user confirmation.
- Added persistent skill session logging for timed holds, repetitions, assistance, and notes; skill sessions connect to standard workout history and tracking. Dashboard includes weekly consistency, recent attempts, personal records, and progression trend charts.
- Added SQLite integration coverage for catalog search, progression prerequisites/readiness, hold and repetition logging, personal records, progression completion, and persistence.

## Stage 3 — workout engine
- Added SQLite migration v3 for structured templates, ordered template exercises, resumable sessions, session exercises, completed sets, personal records, exercise instructions, and display preference; prior workout records are kept in legacy tables.
- Added an offline 28-movement reference library, search/filter and exercise details, template create/edit/reorder/duplicate, active set logging with pause/resume, rest countdown and vibration, session history, progression comparison, and maximum-weight/reps records.
- Added local Manrope fonts and persisted system/light/dark appearance settings.
- Added real-SQLite tests for catalog search, template edits/duplicates, timer countdown/state, set persistence, pause/resume, PR/progression records, history, and reopening an active workout after app restart.

## Stage 2 — nutrition and hydration
- Added migration v2 with food metadata, local date keys, nutrition snapshots, water target, and indexed `water_logs` without replacing existing records.
- Added an offline seed catalog, custom-food management, gram-based calculator, meal logging/editing/deletion, manual targets, water tracking, date history, and weekly analytics.
- Added SQLite repositories and integration tests for food/log/target/water operations, snapshots, and persistence.
- Validation: TypeScript, lint, 18 Jest tests, Expo config/package checks, Android bundle export, and Metro startup pass; physical device verification remains outstanding.

## Stage 1 — foundation
- Started the FORGE Expo Router project with Android application ID `app.forge.fit`.
- Added a premium dark/neon-green theme, reusable UI primitives, a sample dashboard, and six tab destinations.
- Added SQLite initialization and schema migration version 1 for the planned fitness, nutrition, recovery, and achievement entities.
- Validation: TypeScript, Expo lint, migration tests including real SQLite schema initialization, Expo package compatibility, resolved Expo configuration, Android bundle export, and Metro startup pass. Physical device testing remains unverified in this workspace.
