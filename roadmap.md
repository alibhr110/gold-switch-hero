# Roadmap

- [x] Apply reachable Docker image selection to initial startup, database restore, SSL utilities and every Compose service; 11 registry tests passed

- [x] Add automatic reachable Node base-image selection for VPS builds blocked by Docker Hub 403; fallback, override and total-failure tests passed

- [x] Add visible rejection action for pending manual requests in each bot's order table, with progress and error states
- [x] Add per-bot manual/automatic mode switch with confirmation before enabling automatic orders
- [x] Restrict initial liquidation to explicitly allocated seed assets and remaining allocated quantity in generation, atomic enqueueing and runner delivery; reproduced five failures and passed 28 tests after correction
- [ ] Diagnose missing initial base-fund purchase for user's pair bot — local startup tests pass; waiting on VPS runner mode, live settings and migration status

- [x] Embed compact transparent logo in login and shared header to remove image-path dependency; browser confirmed embedded image loads

- [x] Refine existing butterfly logo, remove square background, bundle it for VPS, and verify login logo and favicon loading

- [x] Make VPS dependency installation use public npm URLs without changing locked versions; clean Bun 1.2.23 install fetched 492 packages and 3 registry tests passed
- [x] Implement independent base-fund entry and rotation with reservation and snapshot reconciliation
- [x] Apply supplied logo to login, shared header, and favicon
- [x] Test startup rules and verify logo rendering
- [x] Bot orders: 10s portfolio-based partial-fill loop (cancel remainder, re-order at new price until complete)
- [x] Keep actual order volume; cancel on invalid snapshots and require valid post-cancellation quantities before replacement
- [x] Initial liquidation: sell only explicitly allocated assets to cash before buying base fund
- [ ] Install database changes and new bot on user's VPS — requires user execution of selfhost update guide
- [ ] Verify authenticated real-account flow — Cloud database unavailable; VPS access is not available

- [x] Add shared account dropdown at top-left on authenticated pages
- [x] Add shared navigation menu at top-right on authenticated pages
- [x] Reduce backtest page to VPS setup only
- [x] Verify desktop and mobile layouts
