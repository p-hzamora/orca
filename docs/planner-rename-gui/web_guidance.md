# web_guidance: rename-gui (plan `rename-gui`, task `code.design`)

Researched once here; later tasks follow these sections and do not search again. Source for every section: `modern-web-guidance` (npx `modern-web-guidance@latest`), guide id in brackets. Citation form in the contract: `WG-<n>`.

## Queries run (modern-web-guidance loaded first, before any code was read)

`search`: "accessible select control", "disabled button tooltip reason", "loading status announcement", "error message live region", "accessible svg diagram", "responsive container layout", "keyboard focus visible", "data table semantics", "toggle button group", "lazy load component", "form control pending state", "interactive graph keyboard navigation".

`retrieve`: accessibility, html, forms, tooltip, skeleton, progress, spatial-navigation, responsive-design, css-layout, performance, accessible-error-announcement, single-line-overflow, defer-rendering-heavy-content, conditional-async-dependencies, responsive-table, form-factor-adaptation, natural-interactions.

Note: the installed CLI rejects `--skill-version`; queries ran without it. Browser support policy: Orca is an Electron app (current Chromium). Baseline "Widely available" features need no fallback; the guides' fallbacks apply to newer features only, and Electron's Chromium covers them. No new web API is adopted by this plan, so no fallback code is planned.

## WG-1 React components, Hooks, state, Effects (react-practices skill; web guidance defers to it)
- Recommended: pure render, one owner per state value, Effects only for external sync (IPC fetch) with cleanup/ignore flag, derived values computed in render or `useMemo` never stored.
- Avoid: mirroring props in state, Effects that derive state, suppressed hook lint.
- Support: n/a (React 19 in repo). Source: react-practices skill.
- Codebase departure: none found in the planner folders; `program-bindings.ts` already uses `useSyncExternalStore` for a module cache (kept, renamed).

## WG-2 HTML semantics and landmarks [accessibility, html]
- Recommended: native elements over ARIA (`<button>`, `<table>`, `<fieldset>`/`<legend>`, `<ul>`); real headings without skipped levels; one `<main>` per page (the app shell owns it, the plan view adds none); do not label plain `<section>`.
- Avoid: `div role="button"`, redundant roles (`ul role=list`), fake headings, layout tables, `title` as the only name, `placeholder` as label, `aria-label` on role-less `div`/`span`.
- Support: Baseline widely available.
- Codebase departure: none checked beyond planner files read; shadcn primitives (Radix) render ARIA roles themselves and are accepted.

## WG-3 Accessible names, descriptions, state [accessibility]
- Recommended: unique accessible name per control with a different effect in one view (name includes the link, e.g. "Mode of link api to ui"); extra explanation via `aria-describedby`; no state words in labels that `aria-*` already exposes.
- Avoid: identical names on every mode control; error text packed in the label.
- Support: Baseline widely available.

## WG-4 Choosing the control for link mode [forms]
- Recommended: 2 to 5 exclusive options are visible radio buttons in a `fieldset` with a `legend`; `<select>` only for 6+ options.
- Avoid: a `<select>`/dropdown for the two modes `after-output` | `after-task`.
- Support: Baseline widely available. Radix `RadioGroup` (shadcn) exposes `role="radiogroup"` and `role="radio"`, equivalent to native radios; accepted.
- Codebase departure: spec section 3 named "Select/Toggle"; guidance wins (it says "e.g.").

## WG-5 Disabled control with a reason [tooltip, accessibility]
- Recommended: the reason is visible text, linked with `aria-describedby`; hint-only content must be something the user can afford to miss; a tooltip must be dismissible, hoverable and persistent (WCAG 1.4.13).
- Avoid: `title` for the reason; a reason shown only on hover of a disabled element (disabled elements get no hover or focus events).
- Support: native `interestfor`/`popover="hint"` is not Baseline widely available; not used.
- Codebase departure: spec suggested shadcn Tooltip; replaced by visible helper text (deviation D-1).

## WG-6 Loading states [skeleton, progress, accessibility]
- Recommended: `aria-busy="true"` on the loading container; one persistent `role="status"` element whose text is set by script; skeleton placeholders hidden from AT; reserve space to avoid layout shift.
- Avoid: spinner-only loading with no announcement; removing the container so the status is not announced.
- Support: `shape()`/`@function` skeleton techniques are newly available; use plain tone blocks sized in `lh`/`rem` (guide's fallback), which the repo's existing skeleton primitive may already provide: reuse it.

## WG-7 Error and empty states [accessible-error-announcement, forms]
- Recommended: announce AJAX/IPC results with `role="status"` (success) or `role="alert"` (failure the user must act on), set after the action, not on mount; errors state the cause and the next step.
- Avoid: toast-only errors for inline failures; announcing on first render.
- Support: Baseline widely available.

## WG-8 Forms and writes [forms]
- Recommended: a changed control commits on user action; the form/control shows pending state (`disabled` + `aria-busy`) and announces the result via `role="status"`; prevent default navigation on submit; IME-safe Enter (`isComposing`) in text inputs.
- Avoid: optimistic UI that hides a failed file write; validating before interaction.
- Support: Baseline widely available. The mode control has no text field, so only pending/result applies.
- Codebase departure: the new-workspace composer fields already follow this; kept.

## WG-9 Graph / diagram accessibility [accessibility, spatial-navigation]
- Recommended: any custom arrow-key navigation needs a composite role (grid, listbox, tree) with roving tabindex; otherwise expose the same data as native semantics. Provide a text alternative for a diagram.
- Avoid: an interactive canvas as the only way to read or edit links; `aria-hidden` on focusable content; arrow-key hijack without composite role.
- Support: n/a.
- Choice: the canvas is a non-focusable visual (`aria-hidden`, no focusable children, no drag); the links table (WG-10) is the accessible, keyboard-operable source of truth. No spatial navigation is implemented (deviation-free: guidance permits native semantics).
- Codebase departure: workflows canvas (`@xyflow/react`) makes nodes focusable; not reused for the plan view.

## WG-10 Tabular data [html, accessibility, responsive-table]
- Recommended: links are tabular (from, to, outputs, mode): `<table>` with `<caption>`, `<th scope="col">`; keep it readable at small widths (horizontal scroll container with `tabindex="0"`, a name, or reflow via container query).
- Avoid: tables for layout; spanned/nested rows.
- Support: container queries Baseline widely available (2023).

## WG-11 CSS layout and styling [css-layout, responsive-design, form-factor-adaptation, single-line-overflow]
- Recommended: grid/flex with logical properties; container queries for the panel width (the plan view lives in a resizable pane, so viewport queries are wrong); `min-inline-size: 0` plus `text-overflow: ellipsis` on single-line labels with the full text available (accessible name or title-independent text); no `100vw`; do not use `order`/`flex-direction: *-reverse` on interactive content.
- Avoid: fixed pixel widths for nodes, `overflow: hidden` to clip when `auto` suffices.
- Support: Baseline widely available.
- Repo rule on top: tokens and primitives from `main.css` and `components/ui`; no new colors, sizes, shadows (STYLEGUIDE.md).

## WG-12 Focus management and visibility [html, natural-interactions]
- Recommended: natural DOM order; visible focus ring; after a control is removed or disabled, move focus to the trigger or a logical neighbor; no positive `tabindex`; `inert` for whole inactive regions.
- Avoid: `focus()` on show/hover.
- Support: `inert` Baseline widely available.
- Applies: after a mode write the radio keeps focus (the group re-renders in place); sealed plan disables the group but the fieldset keeps its description reachable.

## WG-13 Browser APIs (IPC, files, clipboard, time)
- Recommended: no new browser API. Reads and writes go through `window.api.planner` (Electron preload); abort with `AbortSignal` where the client supports it, otherwise an ignore flag; format any date with `Intl.DateTimeFormat`/`Intl.RelativeTimeFormat` (via the repo i18n helpers), never hand-rolled strings.
- Avoid: `localStorage` for plan data; polling with `setInterval` for a view that can refresh on demand or on the existing board refresh.
- Support: Chromium in Electron.

## WG-14 Routing and navigation
- Recommended: the planner already navigates by in-app tab state (`planner-tabs.tsx`), not URLs; the plan view is a section of the board, not a route. No router is added.
- Avoid: adding a URL router for one panel.
- Source: modern-web-guidance has no routing guide for this case (searches returned none); decision follows the codebase. Recorded as "no guide, follows existing code".

## WG-15 Data fetching [conditional-async-dependencies, performance]
- Recommended: one fetch per plan id, results kept as derived data, errors surfaced as typed `CliError` states, stale responses ignored; load the heavy graph canvas lazily (`React.lazy`) so the board does not pay for it before a plan view opens; `@xyflow/react` is already in the bundle for workflows, so the saving is code-split only.
- Avoid: fetching inside render; chaining fetches in Effects when one CLI call (`plan show --json`) returns tasks, steps and links.
- Support: dynamic `import()` Baseline widely available.

## WG-16 Performance and loading [performance, defer-rendering-heavy-content]
- Recommended: plans are small (tens of tasks); no virtualization, no `content-visibility`. Keep INP low: mode write is one IPC call, UI updates once on the reply. Break long tasks only if layout of the graph is measured above 50 ms.
- Avoid: `content-visibility: auto` on small views; layout work in render without `useMemo`.
- Support: n/a.

## WG-17 Internationalization of text [codebase rule, html]
- Recommended: every label goes through `translate`/`useTranslate` with a key and a default; pluralization and dates through `Intl`; locale files keep key parity (11 locales).
- Avoid: concatenated sentences; hard-coded labels.
- Source: repo i18n convention plus WG-13.

## Where the codebase departs from the guidance (observed)
- `planner-client.ts` `run` uses no `AbortSignal`; accepted, fetch hooks use an ignore flag.
- `board` and workflows use focusable canvas nodes (xyflow); not reused for the plan view (WG-9).
- Old copy and symbols use "plan/program" words; handled by the rename, not by guidance.
