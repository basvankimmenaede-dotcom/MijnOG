# Boxscore setup (preview)

1. Verify the target is the **MijnOG** Supabase project (never SHAKENSTYLE). Review and run database/boxscore_setup.sql in its SQL Editor. This creates three independent tables and one rate-limit function. No existing data is changed.
2. Open /boxscore on the feature/boxscore-connection-test preview after logging in as an existing MijnOG administrator.
3. Load the schedule, choose 2026, confirm authorized source use, import 1 or 3 games. Verify persisted counts after reloading. Then select Neptunus and continue.
4. Import runs only while the browser is open. Stop/resume is safe at the completed-game boundary. Data is saved as one game row with raw JSON and deduplicated player metadata. No scheduled jobs yet. No cross-season identity merges yet.
5. The 2026 schedule includes different competition phases; the phase filter retains the source labels, not inferred opponent class. Pitch codes are uncalibrated. No estimates of speed or location from zero values.
6. For ChatGPT analysis, connect the correct MijnOG Supabase project with appropriate access; do not expose service keys or publish the database. The administrator-only server route checks the existing profiles.role on every request.
