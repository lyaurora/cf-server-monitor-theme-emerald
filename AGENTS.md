# Repository Guide (AI Maintenance Spec)

This repository (`lyaurora/cf-server-monitor-theme-emerald`) is a maintained fork of `Tokinx/cf-server-monitor-theme-emerald`: a Vue 3 + Vite + Tailwind CSS v4 + reka-ui static theme for **CF Server Monitor (CFSM)**.

## Commands & Validation

```bash
bun install
bun run dev
bun run lint        # check only; use `bun run lint:fix` only when formatting fixes are intended
bun run type-check  # vue-tsc --build
bun run build       # runs type-check + vite build in parallel
bun run preview
```

- Use Bun for dependency management (if `bun` is absent in a shell environment, `./node_modules/.bin/eslint .`, `./node_modules/.bin/vue-tsc --build`, and `./node_modules/.bin/vite build` run the exact same checks).
- Validation before completion is **ESLint + `vue-tsc` + production `vite build`**; there is no unit test suite yet.
- Do not run `git commit` or `git push` unless explicitly instructed by the user.
- Release flow: `main` holds source; pushing a version bump in `package.json` triggers `.github/workflows/deploy-build-branch.yml`, which builds `dist/`, appends a commit to the `build` branch, and tags that build commit as `build-v<version>` for CFSM Theme Proxy consumption.

## Fork-Specific Features to Preserve

- **Home Overview (`NodeGeneralCards.vue`)**: supports 5 `earthViewMode` values — `earth` (Cobe rotating globe), `earth-stop` (static globe), `maps` (ECharts world map), `cards` (summary cards only), and `hide`. Includes finance summary & live exchange-rate popover.
- **Node Card (`NodeCard.vue`)**: Glassmorphism-style 3-column × 2-row middle metrics block, TCP/UDP connection row, and 3 configurable ping lines (`NodePingRow.vue`) with latest RTT, 2-hour weighted average loss, and 20-bar history (driven by `/api/servers` `ping`/`loss` windows and `latency_window`). Logged-in admins can click a line name to swap/switch lines and persist via `POST /api/theme_options` (`theme_options.pingLinesByNode`).
- **Node List (`NodeList.vue` / `NodeListRow.vue`)**: sortable table mirroring card line selection via `NodePingListCell.vue`; adapts visible columns to `showTraffic`, `showThreeNetDetails`, and whether any visible node has custom tags.
- **Visitor Info Card (`VisitorInfoCard.vue`)**: floating bottom pill with 30-min `sessionStorage` GeoIP cache, click-outside & `Esc` collapse, and globe arc integration.
- **Local Iconify Bundle (`src/utils/icons.ts`)**: pre-registers all fixed theme icons at startup (`registerLocalIcons()`) so first paint makes zero requests to `api.iconify.design`.
- **Native + Custom Background**: CFSM native wallpaper (desktop `body` + mobile `body::after`) takes precedence over theme custom image/video backgrounds (`appStore.injectedBodyBackground`).

## Architecture Boundaries

- `src/utils/api.ts`: sole CFSM HTTP, auth/Turnstile header, `theme_options` persistence, field-adaptation, and in-flight history deduplication boundary. Currently targets one same-origin backend.
- `src/utils/init.ts`: owns startup order, Turnstile challenge flow, route-aware REST refresh, WebSocket lifecycle, reconnect backoff, `frontend_ws_timeout_minutes`, and background 2-minute disconnect.
- `src/utils/rpc.ts`: normalized frontend data types (`Client`, `NodeStatus`, `StatusRecord`, `PingRecord`, `PingWindowPoint`). Never leak CF wire types into views/components.
- `src/stores/app.ts`: UI preferences, theme/view resolution, native background detection, and serialized admin `pingLinesByNode` writes.
- `src/stores/nodes.ts`: normalized node store, 60s `earthNodes` snapshot, 5-min online checker, `pingHistoryByUuid`, and `resyncVersion`.
- `src/components/ui/`: local reka-ui / shadcn-vue primitives.
- `src/styles/main.css`: Tailwind v4 tokens (`--background`, `--bg-primary`, etc.) and utility classes.
- `src/router/index.ts`: hash-based routes (`/`, `/server/:id`, and catch-all redirect to `/`).

## CFSM Protocol & Quota Invariants (Must Not Violate)

1. **Build Artifact Contract**: `dist/` must contain **only** `index.html` and `assets/`. Do not bundle flags, OS icons, or root files. Flags (`/flags/<code>.svg`), OS icons (`/os-icons/<filename>`), and `favicon.ico` are served by CFSM via `getApiAssetUrl()` (note: `src/utils/publicAsset.ts` is kept for subpath asset safety, not for CFSM static icons).
2. **No Admin UI**: admin entry always links to `${origin}/admin#/admin` (`buildAdminUrl()`). Never implement login or call `/admin/api` (`save_settings`, etc.); theme config writes only use `POST /api/theme_options`.
3. **D1 / Worker Quota Rules**:
   - Never add `setInterval` REST polling for `/api/config`, `/api/servers`, or `/api/server`.
   - Home uses `GET /api/servers` + `wss /api/ws?subscribe=all` (followed by `{ type: 'subscribe', scope: 'all', ids }`); detail uses `GET /api/server?id=<id>` + `wss /api/ws?subscribe=<id>`.
   - Home card ping bars **must** only consume `/api/servers` `servers[].ping` / `servers[].loss` and live WS updates. Never call `/api/history/all` per node on the home page. When `sysConfig.show_three_net_details === false`, hide home latency/loss bars.
   - `LoadChart` and `PingChart` share in-flight `GET /api/history/all?id=<id>&hours=<h>` requests via `pendingHistory` in `src/utils/api.ts`; refresh history only on range/UUID change or `nodesStore.resyncVersion`.
   - Respect `document.visibilitychange` (disconnect WS after background grace, resync on return), exponential reconnect backoff with max attempt cap, and `frontend_ws_timeout_minutes` (never silently reconnect after timeout).
4. **Data Semantics**:
   - **3-state Ping/Loss**: `false`/absent = unconfigured/unsampled (do not render); `null` or `loss === 100` = explicit timeout (keep line visible, show `超时` / red bar); `0` = valid measurement (including `0%` loss, must render).
   - **Incremental WS `batchUpdate`**: read `sample.data ?? sample.payload ?? sample.metrics`; carry over omitted report-level fields via `LIVE_STATUS_FIELDS` and `mergeServerPingSample`.
   - **Online Threshold**: `Date.now() - last_updated < 300_000` (5 min), refreshed only while foreground & WS `OPEN`.
   - **Billing & Traffic**: `price` `"0"` / `"0.00"` / `"-1"` = free (`price_configured: true`); empty string = unset (`price_configured: false`). `auto_renewal`, `is_hidden`, `ip_v4`, `ip_v6` arrive as `'0'|'1'` strings. `traffic_limit <= 0` means unlimited (render `∞`, never `0.0%`). `net_*_monthly` is monthly quota usage; `net_rx`/`net_tx` is cumulative traffic.
   - **URL Security**: validate all user/theme-supplied URLs (`icpUrl`, `policeUrl`, background URLs, Markdown links/images) against control characters, backslashes, and unsafe schemes (`javascript:`, etc.).
5. **Auth & Turnstile Matrix**: behavior must be driven by `/api/config` (`is_public`, `authorization`, `turnstile_enabled`, `turnstile_site_key`) and work across all 4 combinations (`public/private` × `Turnstile off/on`).
   - Private + unauthenticated redirects to `/admin#/admin` before prompting Turnstile.
   - `401` checks token identity before clearing `localStorage.jwt_token` (prevents cross-tab wipe).
   - `403` shares a single-flight `refreshTurnstileSession()` so one-time tokens are not consumed twice.
   - `409 databaseUpgradeRequired`, `400`, and WS close `1008` are terminal (no retry loop).
   - Startup failures prior to route setup must set `nodesStore.pageError` (`upgrade` / `forbidden` / `network`) so views never fall through to misleading empty states.
6. **CSP Awareness**: CFSM default `connect-src` allows `'self'`, Turnstile, `raw.githubusercontent.com`, `api.github.com`, Iconify, Frankfurter/open.er-api, and the 5 GeoIP endpoints in `VisitorInfoCard.vue`. Do not introduce new third-party runtime hosts without checking CFSM `src/utils/csp.js`.

## Constraints

- Preserve Cobe Earth, ECharts World Map, `cards`, and `hide` modes. Do not introduce Naive UI, UnoCSS, SCSS, or browser-history routing.
- Keep CFSM API and WebSocket calls out of views and presentation components.
- Production builds must remain pure static assets deployable from `dist/`.
- See `src/AGENTS.md` for component, CSS layering, tooltip, chart, contrast, and review checklist rules.
