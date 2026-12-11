# FORGE architecture

Expo Router owns navigation in `app/`; screens compose shared presentation components and later feature services. `src/theme.ts` defines the shared palette and layout tokens. `src/database` owns SQLite startup, schema migrations, and repository foundations. UI routes must not contain database queries.

SQLite migrations are numbered and run in order within transactions. `PRAGMA user_version` records the applied schema version; foreign key enforcement is enabled during initialization. Stage 2 migration v2 adds food category/preparation/serving/source metadata, gram quantities, food-name and nutrient snapshots to food logs, local calendar dates, a water target, and indexed `water_logs`. Existing rows are retained; legacy food logs are marked as lacking a complete nutrition snapshot instead of being assigned fabricated totals.

`src/features/nutrition/repositories` owns food, target, meal-log, and water queries. `services/calculations.ts` handles deterministic per-100g scaling and validation. `services/analytics.ts` computes weekly averages over logged days only. The local profile is created on-device without default calorie or macro targets. Built-in foods are seeded idempotently at startup; user-created foods are flagged separately and foreign keys protect foods referenced by historical logs.

The home dashboard continues to use explicitly labeled illustrative values. Nutrition does not use those samples: its records are loaded from local SQLite. No account, API, or external service is connected.
