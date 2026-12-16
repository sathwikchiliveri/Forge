# FORGE project specification

## Vision
FORGE — BUILD YOUR STRENGTH. MASTER YOUR BODY. An Android-first personal fitness, nutrition, and calisthenics app for muscle gain, strength, and body mastery.

## Stage 1 scope and status
Complete: Expo Router navigation, six destination screens, dark/neon design primitives, a sample-only home dashboard, and the local SQLite foundation.

## Stage 2 scope and status
Complete: offline food catalog and custom food management, gram-based nutrition calculations, meal logging with historical snapshots, manually configured daily targets, water entries, local-date history, and weekly analytics. AI recognition, barcode scanning, and remote integrations are not included.

Food estimates reference the [ICMR-NIN Indian Food Composition Tables 2017](https://www.nin.res.in/ebooks/IFCT2017_16122024.pdf) and [USDA FoodData Central](https://fdc.nal.usda.gov/). Composite Indian dishes and generic entries are marked approximate because recipes, preparation, brands, and portions vary. Each seeded food stores its source label.

## Stage 3 scope and status
Complete: offline exercise library with muscle/equipment search and instructions; editable, duplicable workout templates; persisted active sessions and set logging; pause/resume and configurable rest timer; completed session history; per-exercise progression comparisons and personal records. Workout schema migration v3 preserves the former Stage 1 workout tables under legacy names. Manrope is bundled locally. Appearance can follow system, light, or dark mode.

## Stage 4 scope and status
Complete: curated calisthenics movement catalog with search, movement type, difficulty, muscles, instructions, equipment, training mode, and prerequisites; six ordered skill pathways (planche, front lever, back lever, handstand, L-sit, and muscle-up); configurable readiness targets, assistance limits, and qualifying training days; persisted skill sessions, attempts, history, and personal records; a recent-performance chart and weekly training frequency. Skill practice links to existing workout sessions and exercises remain available to workout templates. Progression advances only after readiness criteria pass and the user confirms completion.

## Technology
Expo SDK 58, React Native 0.88, React 19, TypeScript strict mode, Expo Router, Expo SQLite, npm. Android ID: `app.forge.fit`; iOS bundle ID: `app.forge.fit`.

## Planned features
See `ROADMAP.md`. Stages after Stage 4 require explicit user approval before implementation.
