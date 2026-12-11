# Changelog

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
