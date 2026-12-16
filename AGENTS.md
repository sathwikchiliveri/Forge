# FORGE project instructions

## Product vision
FORGE is an Android-first personal fitness, nutrition, and calisthenics app focused on muscle gain and strength. Stage 1 established the app foundation. The home dashboard's sample overview remains illustrative; nutrition screens use persisted SQLite records only.

## Stack and folders
- Expo SDK 58, React Native 0.88, React 19, strict TypeScript, Expo Router, npm, and Expo SQLite.
- `app/`: file-based routes and route layouts only.
- `src/components/`: shared UI; `src/features/`: domain feature code; `src/database/`: migrations, repositories, and schema; `src/services/`, `hooks/`, `constants/`, `theme/`, `types/`, `utils/`: reusable support code.
- `assets/`: app fonts, images, and icons. `tests/`: automated tests.
- Keep database statements out of route components. Route screens use repositories or feature services.

## Coding standards
- Keep modules small, names descriptive, and components reusable. Prefer platform APIs and Expo-supported packages.
- TypeScript strict mode is required. Avoid `any`, unsafe casts, blanket lint disables, and swallowed errors.
- Handle database failures at the database/service boundary and surface a useful error state.
- Keep the dark FORGE palette consistent; maintain readable contrast, large touch targets, safe-area-aware layouts, and restrained motion.

## Data, privacy, and security
- Store local app data in SQLite through `src/database`; use versioned, transactional migrations, foreign keys, indexes, and timestamps.
- Do not put secrets or API keys in the app. Do not claim integrations exist when they do not.
- Collect only necessary data. Keep illustrative content visibly labeled as sample content.

## Testing and validation
- Before completion, run `npm run typecheck`, `npm run lint`, `npm test`, `npx expo config --type public`, and verify app startup/navigation and SQLite migrations where tooling permits.
- Add tests for migrations and repository behavior as those are implemented. Do not disable checks to get a green result.

## Ten-stage roadmap
1. Project foundation, design system, navigation, dashboard sample, and SQLite foundation (complete).
2. Nutrition logging, targets, hydration, history, and analytics (complete).
3. Workout engine, exercise catalog, routines, sessions, rest timer, history, and strength records (complete).
4. Calisthenics exercise library, skill progressions, tracker, and workout integration (complete).
5. Progress dashboards and body metrics (pending).
6. Recovery and sleep tracking (pending).
7. Achievements and consistency (pending).
8. Coaching experiences and integrations (pending).
9. Accessibility, offline hardening, and data export (pending).
10. Release preparation and store delivery (pending).

Do not implement Stage 5 or later until the user gives explicit approval. A roadmap entry is not authorization.
