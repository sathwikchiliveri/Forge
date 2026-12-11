# FORGE project specification

## Vision
FORGE — BUILD YOUR STRENGTH. MASTER YOUR BODY. An Android-first personal fitness, nutrition, and calisthenics app for muscle gain, strength, and body mastery.

## Stage 1 scope and status
Complete: Expo Router navigation, six destination screens, dark/neon design primitives, a sample-only home dashboard, and the local SQLite foundation.

## Stage 2 scope and status
Complete: offline food catalog and custom food management, gram-based nutrition calculations, meal logging with historical snapshots, manually configured daily targets, water entries, local-date history, and weekly analytics. AI recognition, barcode scanning, and remote integrations are not included.

Food estimates reference the [ICMR-NIN Indian Food Composition Tables 2017](https://www.nin.res.in/ebooks/IFCT2017_16122024.pdf) and [USDA FoodData Central](https://fdc.nal.usda.gov/). Composite Indian dishes and generic entries are marked approximate because recipes, preparation, brands, and portions vary. Each seeded food stores its source label.

## Technology
Expo SDK 58, React Native 0.88, React 19, TypeScript strict mode, Expo Router, Expo SQLite, npm. Android ID: `app.forge.fit`; iOS bundle ID: `app.forge.fit`.

## Planned features
See `ROADMAP.md`. All stages after Stage 2 are pending and require explicit user approval before implementation.
