# Mijn OG — UI v4 migration
Scope: responsive shell, shared design tokens and controls, activity rows, Home, Agenda, Coach navigation, team list, lineup draft workspace, shared settings dialog and a first scouting alignment pass. No database or statistical changes.
## Ownership
- app/styles/tokens.css: brand and geometry
- components.css: common controls, cards, activity rows, lists and tables
- layout.css: app shell and responsive navigation
- pages.css: page-specific layouts
- dialogs.css: modal geometry
- legacy.css: existing feature-specific styles; remove remaining duplicate selectors when migrating each feature.
## Acceptance checks before production
- 320, 375, 390, 430, 768, 1024, 1280, 1440, 1920 px; Safari iOS and Chromium.
- Login as player, coach, admin. Confirm role-gated navigation and data visibility.
- Home: invitations, next activity, team messages; stats and club highlights stay hidden.
- Agenda/Coach: event cards, cancelled state, save absence, reopen event; compare counts to existing data.
- Coach: all nine former actions reachable from Planning, Wedstrijd, Ontwikkeling or Teambeheer.
- Create/edit activity: checkbox, date/time, competition, validation, repeat, guests, save and reopen.
- Team: roster, profile, avatar edits, keyboard access; profile permission checks.
- Lineups: create, edit, duplicate, compare, copy to a game, export PDF.
- Scouting: all eight tabs, filters and chart proportions; compare stats and exported A4 to baseline.
- Shared modal: Escape, Tab, focus restore, nested dialogs, scroll at 320px.
- Player preview stays read-only and does not bypass permissions.
- Swing Analyzer: select player, camera/upload, result and PDF without change to calculation.
## Known follow-up
Complex feature dialogs and print exports still use legacy structure. They need a dedicated pass and authenticated browser regression testing before a production release.

## Second pass
- Player profile tabs, compact lineup editor with a desktop field/order workspace, persistent save actions, draft without linked game.
- Settings dialog focus, additional activity/team/admin/analysis dialog focus support, keyboard labels and zoom.
- Close guards for activity creation, lineups, and attendance; other complex editors still need explicit dirty-state migration.
- Session-scoped coach team, agenda filters and Stats season selection.
- Desktop club administration navigation; existing role gates remain in place.
- Numeric scouting leaderboard alignment; maps and print algorithms preserved.
- All existing Node tests plus UI regression checks run before next build.
