# web_guidance: Orca GUI plan_id, plan list, plan delete, task edit

Source: `modern-web-guidance` skill, skill-version `2026_12_03-43a3eefc`, run with `pnpx modern-web-guidance@latest`.
Loaded FIRST in the session, before any code or input was read.
Runtime is Electron (Chromium, current): Baseline "Newly available" features are usable, but the renderer is React + Radix/shadcn, so guidance is applied through the repo primitives (see Deviations in `contract.md`).

## Queries run (search, then one `retrieve` of the ids listed)

1. `confirmation modal dialog` -> dialog, declarative-dialog-popover-control, platform-controls-dismiss-dialog, light-dismiss-a-dialog, prevent-page-scroll-under-modal-dialog, html, accessibility
2. `alert dialog destructive confirm` -> dialog, html, accessibility (same set)
3. `dropdown menu picker` -> menu, animated-select-picker, viewport-aware-dropdowns, select-menu-interaction
4. `form textarea validation` -> forms, accessibility, validate-input-after-interaction, ime-safe-enter-submit, accessible-error-announcement
5. `disabled button with reason` -> accessibility, html, toolbar, custom-button-actions
6. `live region status messages` -> accessibility, persistent-toast-notifications, skeleton, accessible-error-announcement
7. `async loading error states` -> skeleton, spinner, performance, accessible-error-announcement
8. `focus management dialog` -> dialog, accessibility, html
9. `responsive layout toolbar` -> css-layout, toolbar, responsive-design, form-factor-adaptation
10. `polling data refresh` -> performance, efficient-background-processing, privacy, security

Retrieved guides: dialog, menu, forms, accessibility, html, css-layout, performance, toolbar, spinner, skeleton, ime-safe-enter-submit, accessible-error-announcement, platform-controls-dismiss-dialog, light-dismiss-a-dialog, prevent-page-scroll-under-modal-dialog, persistent-toast-notifications.
Not covered by any guide (no search hit, nothing retrieved): React state, Effects, data fetching and typed IPC adapters (React/TS concerns, covered by react-practices / feature-architecture / typescript-syntax in `contract.md`).

Guide ids are cited as `[id]` in `contract.md`. Section ids below are `WG-n`.

## WG-1 Modal dialogs (Delete plan confirm, Edit task) [dialog, platform-controls-dismiss-dialog, prevent-page-scroll-under-modal-dialog, light-dismiss-a-dialog]

- Recommended: native `<dialog>` opened with `showModal()` or `command="show-modal"`; the browser gives inert page, focus containment, top layer, `::backdrop`, Esc/back dismissal and focus return to the invoker. `aria-labelledby` on the dialog, heading inside, `<form method="dialog">` buttons, read `returnValue` on `close`.
- Destructive confirmation: put `autofocus` on the SAFE action (Cancel / Keep); do not write code to return focus on close; do not let the confirm move controls under the pointer (reserve message space with `visibility`, keep the destructive button where existing buttons do not move) so a second click cannot confirm the second step by accident. When a close is refused, show a visible message referenced by `aria-describedby` from the focused control.
- `closedby`: `closerequest` (Esc only, modal default) for these dialogs; click-outside must not dismiss a destructive confirmation mid-request.
- Scroll: `dialog:modal { overscroll-behavior: contain }` and `dialog::backdrop { overflow: hidden; overscroll-behavior: contain }`.
- Avoid: `role="dialog"`/`aria-modal` on a native dialog, hand-written focus trap, `inert` toggling, Esc handler, `show()` or the `open` attribute for a modal, `overflow:hidden`/`position:fixed` on body to lock scroll, `div` overlays.
- Support: `<dialog>` Baseline widely available (2022-03-14). Invoker Commands Baseline newly available (2025-12-12). `closedby` is progressive enhancement.
- Codebase departs: the repo has no native `<dialog>` use for the planner; `components/ui/dialog.tsx` is the Radix-based shadcn `Dialog` (portal, focus scope, Esc, return focus built in) and AGENTS.md requires shadcn primitives. There is no `AlertDialog` primitive. See deviation D1 in `contract.md`.

## WG-2 Forms and the request textarea (Edit task) [forms, validate-input-after-interaction, accessible-error-announcement, ime-safe-enter-submit]

- Recommended: real `<form>` with `onSubmit`, a `<label>` tied to the `<textarea>` (`htmlFor`/`id` via `useId`), submit button `type="submit"`, other buttons `type="button"`; `required` for non-empty; validate on submit or blur, never per keystroke; `aria-describedby` links the field to its error; announce async submission results via `role="status"`/`aria-live` (errors from the CLI via `role="alert"`).
- Error state: set `aria-invalid="false"` until the field is actually invalid, then `true` plus `aria-describedby` to the message.
- Enter handling: if Enter ever submits, check `KeyboardEvent.isComposing` first. Chosen design: Enter inserts a newline (request is multi-line), no Enter-to-submit, so no IME hazard; the repo `Textarea` primitive already wraps `ImeTextarea`.
- Avoid: `div contenteditable` as input, placeholder as label, validation on every keystroke, `aria-live` on every keystroke, `onClick` submit on a non-form button.
- Support: all Baseline widely available (`:user-invalid` newly available, not needed).
- Codebase: `NewTaskForm.tsx` is the in-repo precedent; the new dialog reuses the `Textarea`/`Label`/`Button` primitives.

## WG-3 Disabled controls that must explain themselves (Edit task, Delete task, Execute) [accessibility, toolbar, html]

- Recommended: when the reason matters, use `aria-disabled="true"` (control stays focusable and reachable by arrow keys), block activation in JS (ignore click and Enter/Space), and link the reason with `aria-describedby` to visible text. Use native `disabled` only when the control may be skipped.
- Icon-only buttons need a name (`aria-label` + `title`). Tooltips are not the only carrier of the reason.
- Avoid: `disabled` + title tooltip as the only explanation, `tabindex` hacks, `pointer-events: none` as the disable mechanism, reason only in colour.
- Support: baseline widely available.
- Codebase: `menu-item-blocked-reason.tsx` exists for menu items; `PlannerButton` disables with a reason text; `TaskHeader` currently shows a static paragraph. Reuse the visible-reason-text pattern (a `<p id>` under the actions).

## WG-4 Pickers and menus (PlanPicker, TaskPicker) [menu, viewport-aware-dropdowns, accessibility]

- Recommended: a button that opens a menu of options with `aria-haspopup`, arrow-key navigation, Esc close, focus back to the trigger; for a one-of-many choice the guide prefers a native `<select>` unless rich content is needed; rich rows (plan id + counts) justify a menu. Popovers positioned with anchor positioning where it is Baseline; flip at viewport edges.
- Avoid: `div` menus without roles, hover-only opening, `role="menu"` for navigation, scroll-jank lists without max height.
- Support: `popover` newly available (2025-01-27); anchor `position-area` newly available (2026-01-13).
- Codebase: `TaskPicker` uses the shadcn `DropdownMenu` + `DropdownMenuRadioGroup`; keep that (Radix handles roles, typeahead, collision flip). No departure beyond D1.

## WG-5 Loading, empty and error states [skeleton, spinner, accessibility, persistent-toast-notifications]

- Recommended: loading placeholder keeps layout (`aria-busy="true"` on the container, one visually hidden `role="status"` message, clear it when done); spinner respects `prefers-reduced-motion`; errors that block use `role="alert"`; non-blocking confirmations (deleted, saved) as a toast (`aria-live`), not a focus-stealing dialog.
- Avoid: per-item `aria-live` spam, spinners with no text alternative, layout shift when data lands, error text only coloured.
- Codebase: `LoadingSpinner.tsx`, Sonner `toast` (`lib/toasts.ts`) and `PlannerPanelEmpty` exist; reuse them. Polled reads must not flash the spinner after the first load (the `useCli` `quiet` flag already does this).

## WG-6 Data fetching, polling and refresh [performance, efficient-background-processing]

- Recommended: do work only while visible (pause polling off-screen/hidden), serialize overlapping reads, update state in one batch, avoid long main-thread work, keep request count low.
- Avoid: fixed `setInterval` that never pauses, polling every list on every tick, refetching on each render.
- Codebase: `useCli` already uses `installWindowVisibilityInterval` and a ticket guard for overlapping reads (conforms). Today `use-board.ts` also fires a `taskPlans` IPC per task-count change (to be removed). New `plan list` poll should share the 5 s list cadence and not add a poll per dialog.

## WG-7 HTML semantics and structure [html, accessibility, toolbar]

- Recommended: headings in order, landmark/`role="group"` with `aria-label` for the action cluster (the header already uses `role="group"` + `aria-label`), `<button>` for actions, `<dl>`/`<ul>` for the dry-run counts (term/value pairs), `<progress>` for progress, no redundant ARIA, visible text for reasons, no positive `tabindex`.
- Avoid: `div` or `a` as buttons, `<br>` spacing, `aria-label` that contradicts visible text.
- Codebase: `TaskHeader.tsx` conforms (semantic `<progress>`, `role="group"`).

## WG-8 CSS layout and styling [css-layout, responsive-design, form-factor-adaptation]

- Recommended: flex/grid with `gap`, container queries for component-level adaptation, intrinsic sizing (`min-w-0`, `truncate`), `scrollbar-gutter`, dynamic viewport units; touch targets stay usable; respect text scale (rem units).
- Avoid: fixed pixel widths, JS-driven layout, `position: fixed` hacks.
- Codebase: Tailwind tokens from `main.css` (STYLEGUIDE); the toolbar and header already use `flex-wrap`. Dialog body for counts uses a two-column grid (`grid-cols-[auto_1fr]`), request textarea uses `field-sizing` only if Baseline (newly available); the repo `Textarea` already handles sizing, so do not add it.

## WG-9 Browser APIs

- None new. No clipboard, storage, `window.open`, history/routing, fetch or Web Workers. All I/O goes through the typed preload `window.api.planner.run` (IPC, not `fetch`); the request file is an in-memory string passed as `files`, not a File API object. Recorded so later tasks do not add any.

## WG-10 Routing and navigation

- None. The planner is a page inside the Electron app (`PlannerPage`); plan selection is component state, not URL state, and no `history` API is used. Guidance [stack-drill-down] (history in sync) does not apply: the picker is a menu, not nested navigation.

## WG-11 Performance and loading [performance, skeleton]

- Recommended: lazy-load only heavy, rarely used UI; keep dialogs unmounted until opened (Radix portals mount on open) so the board render cost does not grow; avoid layout shift (reserve message space); no new dependencies.
- Avoid: `content-visibility` on small views, eager mounting of dialog bodies in the header on every poll.
- Codebase: `TaskHeader` re-renders on each 3 s `task show` poll; new header actions must be cheap (no effect per render). `React.lazy` for the two dialogs is optional and recorded as not needed (small).

## Where the codebase departs from the guidance (summary)

1. No native `<dialog>`; Radix `Dialog` primitive (WG-1), required by AGENTS.md.
2. `TaskHeader` explains the missing capability with a static paragraph, not tied to a control through `aria-describedby` (WG-3).
3. `use-board.ts` runs an Effect fetch with its own `live` flag (`taskPlans`), duplicating what `useCli` does (WG-6). Removed by this work.
4. Everything else (poll gating, `role="group"`, `<progress>`, tokens) conforms.
