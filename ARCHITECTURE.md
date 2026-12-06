# FORGE architecture

Expo Router owns navigation in `app/`; screens compose shared presentation components and later feature services. `src/theme.ts` defines the shared palette and layout tokens. `src/database` owns SQLite startup, schema migrations, and repository foundations. UI routes must not contain database queries.

SQLite migrations are numbered and run in order within transactions. `PRAGMA user_version` records the applied schema version; foreign key enforcement is enabled during initialization. Tables use stable text IDs, timestamps, relational constraints, and indexes for common profile/date and parent lookups.

The Stage 1 dashboard uses explicitly labeled sample values. No account, API, external service, or business logic is connected.
