# Source Guide (Component, UI & Chart Invariants)

Use Vue 3 Composition API with `<script setup lang="ts">` and follow `@antfu/eslint-config` (single quotes, no semicolons, top-level regex constants, sorted imports).

## Core Structure

- `App.vue`: owns the layout shell and calls `initApp()` / `destroyInitManager()`. `KeepAlive` caches `HomeView` only.
- `router/index.ts`: hash routes `/` (`HomeView`), `/server/:id` (`InstanceDetail`), and `/:pathMatch(.*)*` -> `/` catch-all.
- `stores/app.ts` / `stores/nodes.ts`: UI preferences and normalized node state.
- `utils/api.ts` / `utils/init.ts` / `utils/rpc.ts`: HTTP adaptation, lifecycle/WS sync, and normalized types.
- `components/ui/`: local reka-ui wrappers; prefer these + Tailwind v4 utilities.

## Non-Negotiable UI, CSS & Chart Invariants

These rules capture recurring defect classes in this theme — check every one when modifying views or components:

### 1. Local Icon Registry (`src/utils/icons.ts`)

- Every `<Icon icon="..." />` used anywhere in `src/` **must** exist in `LOCAL_ICON_COLLECTIONS` in `src/utils/icons.ts`.
- Never rely on runtime fetches from `api.iconify.design`. When adding or renaming an icon, add its SVG path data to `src/utils/icons.ts` in the same change.

### 2. Fixed `z-index` Layering Scale

Never invent ad-hoc values like `z-[9999]`. Stick to the established hierarchy:

- `-z-1`: `Background.vue` (inside `#app`'s `relative z-0` stacking context, above CFSM `body::after`).
- `z-1` / `z-2`: page sections, offline overlays, map counters.
- `z-9`: `NodeGeneralCards` grid overlapping visual globe/map on mobile.
- `z-10`: sticky `Header` (`<header>`) and `Spinner` overlay.
- `z-20`: `LoadingCover`, `BackTop`, non-teleported `DataTooltip`, `NodeGeneralCards` finance popover.
- `z-30`: `VisitorInfoCard` floating bottom bar.
- `z-50`: `DialogOverlay`, `DialogContent`, `ThemeSettingsPanel`, `DropdownMenuContent`.
- `z-[60]`: teleported `DataTooltip` (`placement="cursor"`), ensuring tooltips inside dialogs render above `DialogContent`.
- `z-[65]`: `Turnstile` verification overlay (`pointer-events-auto`, above open dialogs/settings panel).
- `z-[70]`: teleported `Toaster` (`Sonner.vue`, with `pointer-events: auto` on toasts; dialogs ignore `[data-sonner-toaster]` and `[data-turnstile-overlay]` in `interactOutside`).

### 3. `DataTooltip` Clipping & Contrast Rules

- Only `placement="cursor"` teleports to `body` and clamps inside the viewport. **Never** place wide `placement="left|top|bottom|right"` tooltips inside `overflow-hidden` / `overflow-y-auto` ancestors (e.g. `DialogContent`, `NodeList`, narrow multi-column grids).
- `.node-card` must **not** set `overflow: hidden` so card tooltips are not clipped.
- `DataTooltip` uses an inverted surface (`bg-foreground/80 text-background`). Secondary labels inside `#content` **must** use `text-background/70`, **never** `text-muted-foreground` (which drops below 2:1 contrast in dark mode).
- In `Header`, right-aligned action tooltips use `placement="bottom"` with `right-0 left-auto translate-x-0` so they neither cover adjacent icons nor clip off the right viewport edge.

### 4. `TransitionGroup` & CSS Containing Blocks

- Whenever a `<TransitionGroup>` uses `position: absolute` in its `-leave-active` rule (e.g. `VisitorInfoCard`, `useNodeListTransition`), the transition container **must** explicitly have `relative` (do not rely on conditional `transform` classes that disappear as soon as state toggles).
- Respect both `appStore.disablePageAnimation` and `prefers-reduced-motion: reduce` for animations, globe auto-rotation, ECharts transitions, and smooth scrolling.

### 5. Wallpaper Readability & Light/Dark Contrast

- CFSM native desktop wallpaper lives on `body` and mobile (`<=767px`) wallpaper lives on `body::after`; `appStore.injectedBodyBackground` checks both. Light mode has **no** global dark veil over native wallpaper.
- Floating/overlay chrome (`VisitorInfoCard`, finance popover, loading/empty cards, `InstanceDetail` title bar) should keep translucent `bg-background/*` + `backdrop-blur` surfaces balanced with the `50%` glass cards (`Header` scrolled uses light `bg-background/25 border-border/20 backdrop-blur-xl` to preserve the airy glass feel).
- Keep `Header` scroll detection (`scrollY > 1` in `Provider.vue`) decoupled from `BackTop` visibility (`320px`). Keep `BackTop` and `VisitorInfoCard` aware of mobile overlap and `env(safe-area-inset-bottom)`.
- All semantic colored text (`text-emerald-600`, `text-green-600`, `text-blue-600`, `text-red-600`, `text-yellow-600`, `text-rose-600`) **must** pair a `dark:*-400` class (especially `blue-600` on dark cards).

### 6. Responsive Layout & Overflow Boundaries

- Test all `NodeGeneralCards` modes (`earth`, `earth-stop`, `maps`, `cards`) across `375px`, `768px`, `1024px`, and `1280px`. In `cards` mode (`grid-cols-2 sm:grid-cols-3 lg:grid-cols-6`), keep numeric values truncated and ensure the 3rd-slot finance popover aligns to the viewport edge at every column count (`left-0` in 2-col, `right-0` in 3-col, centered in 5/6-col).
- `InstanceDetail` multi-column info grids must collapse to `grid-cols-1` on narrow mobile screens so long strings (`kernel_version`, CPU/GPU names) do not shatter into cramped columns.
- `DialogTitle` must reserve right padding (`pr-8`) to clear the absolute `DialogClose` button.
- Numeric readouts must use `tabular-nums`; formatted byte sizes across all views and charts must pass `appStore.byteDecimals`.
- Small inline Tabler icons next to `10px–14px` numeric/uppercase/CJK text or button labels must use the shared `.inline-icon` utility class from `src/styles/main.css` (`1.12em × 1.12em`, `vertical-align: -0.21em`, placed inside the text/truncate container with no extra newline space and no fixed `width`/`height`/`size-*` override) rather than `flex items-center` or ad-hoc `align-[-0.xxem]` offsets, so the icon scales proportionally with the font size and anchors cleanly to each OS font's real baseline (do not use `text-box-trim` with `.truncate` / `overflow-hidden`, which clips CJK strokes).

### 7. Charts (`LoadChart.vue` & `PingChart.vue`)

- Always use real timestamp X-axes (`type: 'time'`); never resample into artificial equal-interval buckets.
- Insert a midpoint `null` break whenever consecutive samples exceed `max(expectedStepMs * 2.5, 5 min)` with `connectNulls: false` so offline outages break the curve in **both** `LoadChart` and `PingChart`.
- Handle single-point histories in **both** charts (`showSymbol: true` when 1 valid point, `xAxis.min/max ±60s`).
- Tooltip formatters must return `''` when hovering a synthetic gap-break `null` point; `PingChart` tooltips must include packet loss `%` when `loss > 0` and distinguish explicit `超时`.
- Pass `:update-options="{ replaceMerge: ['series'] }"` whenever a chart's series array can dynamically add/remove series (e.g., `PingChart` tasks, `LoadChart` conditional Swap).
- Throttle high-frequency (1s WSS) `LoadChart` point appends (`5s`) while keeping card headers live, so ECharts does not redraw 6 canvases/sec or jitter hover tooltips.
- Hide Swap header/series when `swap_total <= 0` (and no historical swap > 0), and bottom-align chart card contents (`h-full` + `content-class="mt-auto"`) so grid rows stay level.

### 8. Offline Nodes & Accessibility

- Blurred offline metric containers in **both** `NodeCard` and `NodeListRow` must set `:inert="!node.online || undefined"` and `:aria-hidden="node.online ? undefined : 'true'"`.
- Resource-column sorting (`cpu`, `mem`, `disk`, `traffic`, `rate`) in `NodeList` must keep offline nodes behind online nodes so stale pre-outage numbers never rank above live servers.
- Unlimited traffic (`traffic_limit <= 0`) renders muted `∞` instead of `0.0%`.
- In `NodeList`, hide the `tags` column when no visible node has tags, and cap multi-tag wrapping (`max-h-12 overflow-hidden`) inside fixed-height `h-16` rows.

## Pre-Delivery Review Checklist (for AI Agents)

1. Run `lint`, `type-check`, and `build` — zero errors or warnings.
2. Verify any added/changed `<Icon>` name is registered in `src/utils/icons.ts`.
3. Check `dist/` contains only `index.html` and `assets/`.
4. Sanity-check changed components across: light + dark mode, custom wallpaper on + off, `cards` + `earth`/`maps` mode, mobile (`375px`) + tablet (`768px`) + desktop (`1280px`), online + offline nodes, and unlimited/empty optional fields (`swap_total: 0`, `traffic_limit: 0`, empty `tags`, empty `price`/`expired_at`).
