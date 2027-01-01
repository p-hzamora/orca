# Orca Development Environment

Setup details beyond [`CONTRIBUTING.md`](../.github/CONTRIBUTING.md).

## Prerequisites

Install Node 24 (24.16.0 or later), the pnpm version in `packageManager` in [`package.json`](../package.json), and the Bun version in [`config/.bun-version`](../config/.bun-version).

The server, its workers, and its packaged dependencies target Node 24. Older builds of `node:sqlite` truncate saved operation keys at the first NUL. If you run the server with your own Node executable, use 24.16.0 or later in the 24.x line, or 26.1.0 or newer.

The launcher (`src/main/orcad/launcher.cjs`) ships as written, without bundling, because old service commands start it with whatever Node the host has, from 18 up. It hands off to bundled Node 24 before loading server code. WSL guest programs that can run on the user's own Node, and host discovery, retain their Node 18 minimum. Keep Node 24 APIs and server imports out of these host compatibility paths.

`corepack enable` needs Corepack 0.34.5 or newer (`npm install -g corepack@latest`). On Windows it fails with `EPERM` outside an elevated shell when Node is in `C:\Program Files\nodejs`; run `npm install -g pnpm@<that version>` instead.

`pnpm install` compiles native modules such as `node-pty`, so a fresh machine also needs:

- **macOS**: Xcode Command Line Tools (`xcode-select --install`).
- **Windows**: Python 3 and Visual Studio Build Tools with the "Desktop development with C++" workload.
- **Linux**: a C++ toolchain, Python 3, Electron's libraries, and `xvfb` (used by `*.electron.test.ts` when `DISPLAY` is unset). On Ubuntu 24.04+ and Debian 13+ (older releases name the last package `libasound2`):

  ```bash
  sudo apt-get update && sudo apt-get install -y build-essential python3 xvfb libgtk-3-0 libnss3 libgbm1 libasound2t64
  ```

  On openSUSE:

  ```bash
  sudo zypper install -y gcc gcc-c++ make python3 xorg-x11-server-Xvfb xvfb-run libgtk-3-0 mozilla-nss libgbm1 libasound2
  ```

  On Arch:

  ```bash
  sudo pacman -S --needed base-devel python xorg-server-xvfb gtk3 nss mesa alsa-lib
  ```

  On openSUSE Leap 15 / SLES 15 (where default `gcc-c++` is GCC 7, too old for Node 24's C++20 requirement), also install `gcc13 gcc13-c++` (or newer) and export the matching compiler variables (for example `export CC=gcc-13 CXX=g++-13`) before running `pnpm install`, `pnpm test`, and `pnpm dev`.

Re-run `pnpm -C mobile install --frozen-lockfile` whenever `mobile/pnpm-lock.yaml` changes.

## Dev Profiles and Parallel Instances

`pnpm dev` in a linked Git worktree uses its own profile, renderer port (from 15200), and CDP port (from 9333), so worktrees run side by side. The main checkout uses the shared `orca-dev` profile. The chosen profile and ports are printed on an `ORCA_DEV_INSTANCE` line and written to `out/dev-instance.json`.

| Option                                                                  | Effect                                                     |
| ----------------------------------------------------------------------- | ---------------------------------------------------------- |
| `pnpm dev --shared-profile` or `ORCA_DEV_PROFILE=shared`                | Use the shared `orca-dev` profile                          |
| `pnpm dev --worktree-profile` or `ORCA_DEV_PROFILE=worktree`            | Use a per-worktree profile, including in the main checkout |
| `ORCA_DEV_USER_DATA_PATH=<dir>`                                         | Use an explicit profile directory                          |
| `REMOTE_DEBUGGING_PORT=<port>`, `ORCA_DEV_RENDERER_PORT=<port>`         | Pin a port                                                 |
| `pnpm dev --seed-profile[=<dir>]` or `ORCA_DEV_SEED_PROFILE=<dir or 1>` | Seed an empty profile on first launch                      |

After a worktree is removed and no process still uses its profile, a later `pnpm dev` can automatically delete that profile and its saved state. Back up any state you need before removing the worktree; the `userData` field in `ORCA_DEV_INSTANCE` or `out/dev-instance.json` gives the profile directory.

Seeding copies projects, workspaces, settings, SSH targets, and the Orca account session from another profile (default `orca-dev`, else the installed app's). Seed from `orca-dev` if you need to stay signed in: dev builds cannot decrypt secrets the installed app encrypted.

```bash
pnpm dev:seed-profile [--from=<profile dir>] [--to=<profile dir>] [--reset]
pnpm dev:fresh [--keep] [--seed-from[=<profile dir>]]   # temporary profile, removed on exit
```

## Installs and Builds

- After `pnpm build:cli`, `orca-dev` is the CLI of a dev build; `node config/scripts/development/launch/orca-dev.mjs` runs the one of this worktree without the global link. Plain `orca` reaches the installed app.
- Local installs use pnpm's global virtual store (`~/pnpm/store`) shared by all worktrees. Do not keep a `node_modules` in your home directory: it hides missing-dependency bugs. Set `ORCA_PNPM_GLOBAL_VIRTUAL_STORE=0` in your shell to opt out.
- Before a cross-architecture build (including `pnpm build:mac`, which builds x64 and arm64), run `pnpm install:release`.
- On macOS, `pnpm build` and `pnpm build:native` build universal (arm64 + x86_64) Swift helpers, which need full Xcode. If the Command Line Tools are the active developer directory, run `DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer pnpm build` or `sudo xcode-select -s /Applications/Xcode.app/Contents/Developer`.
- On Linux, `pnpm build`, `pnpm build:native`, and packaging need a running Docker daemon for the clipboard helper. For native Wayland development, run `pnpm build:native` before `pnpm dev`. See the [clipboard build guide](../native/wayland-clipboard/README.md#building-and-testing).

## Scripts You Will Use

Run these from the repository root. Scripts for the phone app are in [`mobile/README.md`](../mobile/README.md).

| Script                                       | Use it to                                                                                                                  |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `pnpm dev`                                   | Run the desktop app from source                                                                                            |
| `pnpm dev:web`                               | Serve the web client's UI                                                                                                  |
| `pnpm dev:fixtures`                          | Browse [component fixtures](./agents-md-refs/component-fixtures.md) in a browser                                           |
| `pnpm dev:chat-lab`                          | Try the native chat in any state with a [simulated agent](../tests/tools/native-chat-lab/AGENTS.md)                        |
| `pnpm fixtures:shot <id>`                    | Screenshot one fixture without starting the app                                                                            |
| `pnpm test <file> --maxWorkers=2`            | Run one test file                                                                                                          |
| `pnpm test:changed <dir> --maxWorkers=2`     | Run the tests your uncommitted changes affect                                                                              |
| `pnpm tc:node`, `pnpm tc:web`, `pnpm tc:cli` | Typecheck main and shared code, the renderer, or the CLI                                                                   |
| `pnpm check:changed`                         | Run every check your changes need, once, right before pushing                                                              |
| `pnpm check:ratchets`                        | Run the checks whose lists may only shrink ([how to prune one](../config/scripts/static-analysis/README.md#run-and-prune)) |
| `pnpm generate:rpc-params-catalog`           | Update the generated catalog after adding an RPC method or changing its schema                                             |
| `pnpm generate:bundled-skill-guides`         | Update the generated guides after editing `src/cli/skills/guides/` or `stubs/`                                             |
| `pnpm generate:skill-bundle-manifest`        | Update the skill manifest when a file in `skills/` changed                                                                 |
| `pnpm sync:localization-catalog`             | Add new desktop UI text to `en.json`                                                                                       |
| `pnpm sync:mobile-localization`              | Add new phone UI text to its `en.json`                                                                                     |
| `pnpm build:cli`                             | Build the CLI of this checkout                                                                                             |
| `pnpm build:mobile-web`                      | Build the workspace pages the desktop serves to phones                                                                     |

## Troubleshooting

- Main-process source maps are off in local builds and `pnpm dev` to save disk space and build time; set `ORCA_DEV_MAIN_SOURCEMAPS=1` (or `ORCA_MAIN_SOURCEMAPS=1` for `pnpm build`) when you need them.
- Renderer misbehaving in dev: set `ORCA_DEV_BUNDLED=0` to turn off bundled dev mode, and report it.
- Test passes alone but fails after others: add `// @orca-isolated-worker` to the file; `ORCA_VITEST_ISOLATE_EVERY_FILE=1` isolates every file to confirm a leak. Windows always isolates every file, because native addons kept across files corrupt the heap.
- Slow typechecks: where supported, `pnpm tc` keeps incremental caches in `.cache/typecheck/`; delete it to force a fresh check.

## Planner

The Planner page (Tasks header button) drives the bundled planner engine, `orca-planner`. User docs: `docs/site/content/docs/review/planner.mdx`.

- `src/shared/planner/`: IPC channel names, GUI types and ports, `cli-allow-list.ts`.
- `src/main/ipc/planner/`: handlers registered in `register-planner-handlers.ts`; CLI spawn, catalog, layouts, `[orca]` config, in-process Orca calls.
- `src/preload/api/planner/`: exposes `window.api.planner`.
- `src/renderer/src/components/planner/`: page, button, dev log, `lib/` adapters and shared pieces. Layout and import rules: [Planner frontend boundaries](#planner-frontend-boundaries).

`planner:run` accepts only a non-empty array of strings starting with an allow-listed group (`task step decision workflow step-definition instructions plan orca import`; `store` is not listed). `--store`, `--backend` and `--env-file` are refused; `import` takes only known flags and uploaded `@file:NAME` documents. Main runs the CLI with an argv array and no shell.

The board polls, and each engine call starts a Python process, so `planner-read-cache.ts` answers repeated reads from memory until a plan, task, event or project config file changes, and for a minute at most. It is off when the environment, the project config or a custom engine path can move the plans elsewhere.

### Planner store

The engine (`src/cli/planner/engine`, Python) resolves the plan store in `CliState._resolve_store` (`bootstrap.py`): option, environment, settings file, project `[storage]`, then the Orca-wide store, then the standalone default. The Orca-wide store applies only when `ORCA_PLANNER_CENTRAL=1` and `ORCA_PLANNER_HOME` are set; `plannerHomeEnv` in `src/shared/planner/planner-home.ts` sets both for every engine run started by the CLI or main. `ORCA_PLANNER_HOME` alone never switches the store, because standalone users set it for workflows. Tasks carry `project` (`ProjectRef`, compared lexically per OS); `store import` (`ImportStoreHandler`, `StoreImportPlanner`) copies another store without touching it. Project workflow layers stay in the project. User reference: the `orca-planner` guide `references/store.md`.

#### Planner page and the store

The page reads the Orca-wide store and never a project folder. `PlannerSettings.projectFolder` is legacy: nothing reads it. Pieces:

- `PlannerSettings.storeFolder` (userData `planner/settings.json`, absolute single-line path or `null`). `plannerHomeEnv` resolves the store root as `ORCA_PLANNER_STORE`, then `ORCA_PLANNER_HOME`, then `storeFolder`, then `<userData>/planner`, so GUI and terminal runs agree. With `storeFolder` it also sets `ORCA_PLANNER_WORKFLOW_HOME` to the default home, so the workflow store does not move with the plans. `PlannerInfo.storeOrigin` (`env`, `setting`, `default`) drives the read-only state of `PlannerSettingsPane.tsx` (Settings > Planner). `PlannerPage` keys the panel by `storePath` so a change reloads the plans.
- `planner:run` takes an optional `project`, passed as `--project` together with the page's own store, so tasks and plans record it and a project `[storage]` cannot hide them from the page. The spawn `cwd` is never a project folder: a project `.orca-planner/config.toml` `[storage]` would outrank the Orca-wide store.
- `planner:store-import` (`planner-store.ts`) runs `store import --from P` (preview), `--yes` (apply) and `--yes --skip-clashes`. `P` comes from the native `planner:pick-folder` dialog kept in main, never from renderer text. `store` stays out of the `planner:run` allow-list.
- `catalog(project?)`, `orca.models(project?)`, `orca.readConfig/saveConfig(.., project?)` and link-mode path checks use the task's project. `planner-bindings.ts` reads receipts from `<store root>/workspaces` and returns each `project`. The handoff prompt no longer passes `--store`; agent terminals inherit `ORCA_PLANNER_CENTRAL` and `ORCA_PLANNER_HOME`.
- Renderer: `components/settings/planner` (`PlannerSettingsPane`, `ImportStoreDialog`, `store-import.ts`), which never imports the planner; `ui/PlannerProjectBadge`. No git calls: a project is a path.
- Remote hosts: the planner runs only on the local machine, so remote repositories are not project choices and the handoff keeps its remote-disabled reason.

Check the UI pieces with fixtures (headless, no Electron window) and the shared and main logic with tests:

```bash
ORCA_FIXTURES_BROWSER=/usr/bin/chromium pnpm fixtures:shot settings/planner/PlannerSettingsPane settings/planner/ImportStoreDialog
pnpm test src/shared/planner/cli-allow-list.test.ts src/main/ipc/planner/planner-link-mode.test.ts src/renderer/src/lib/work-items/planner-handoff-prompt.test.ts --maxWorkers=2
pnpm check:import-boundaries
```

By hand, against a throwaway store (CLI from any folder, then import):

```bash
export ORCA_PLANNER_CENTRAL=1 ORCA_PLANNER_HOME=/tmp/demo-home
orca-planner plan create demo request.md --no-hitl --yes --json
orca-planner store import --from /path/to/project --json         # preview
orca-planner store import --from /path/to/project --yes --json   # apply; repeat: plans_unchanged
```

Verify from the engine folder, plus the bridge test:

```bash
uv run pytest tests/test_store_location.py tests/test_central_store_cli.py tests/test_central_dispatch.py tests/test_store_import_cli.py tests/test_store_import_planner.py tests/test_project_ref.py
pnpm test src/shared/planner/planner-home.test.ts --maxWorkers=2
```

### Planner frontend boundaries

`components/planner/` follows a light feature layout. `pnpm check:import-boundaries` (part of `pnpm check:changed`) enforces it in `config/scripts/static-analysis/process-boundaries/check-planner-boundary-imports.mjs`, resolving relative and `@/` imports alike.

| Folder                                             | Role                                                                                                              | May import                                                  |
| -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| `steps/`, `workflows/`, `board/`                   | Features, one per tab                                                                                             | Their own files and the lower layers; never another feature |
| `domain/`, `ui/`, `agents/`, `mentions/`, `lib/`   | Lower layers: the step concept, presentational pieces, agent models, the mention textarea, CLI adapters and hooks | Each other; never a feature, `panels/` or the root          |
| `panels/`, root (`PlannerPage`, `planner-tabs`, …) | Composition                                                                                                       | Anything in the planner                                     |

- Code outside the planner imports only `components/planner` (its `index.ts`: `PlannerButton`, `guardPlannerLeave`). The one exception is `app-shell/AppWorkspaceShell.tsx`, which lazy-loads `PlannerPage` by path so the page's code loads on first open.
- In `mentions/` and `workflows/`, `model/` holds logic, hooks and types; `ui/` holds components. `model/` never imports `ui/`, type imports included.
- When two features need the same thing, move it down to `domain/` (concepts) or `ui/` (presentation) rather than import across.
- Oxlint's `no-restricted-imports` could only approximate these rules: an override replaces the repo-wide options instead of merging, so each per-folder override would have to copy the global list, and its patterns match import text, so `../ui/` from `model/` (forbidden) and from a feature (allowed) look the same.

### Steps tab

`components/planner/steps/` is the Steps tab feature, mounted by `panels/StepsPanel.tsx`; `components/planner/mentions/` is the `/skill` and `@agent` textarea (catalog via `window.api.planner.catalog()`). Pure logic: `domain/step-model.ts` (step YAML parse/serialize, required skills and agents from the prompt), `steps/prune.ts`, `mentions/model/query.ts`. Mention behaviour is in hooks under `mentions/model/` (`useMentionSuggestions`, `useMentionLinks`, and `useOverlayAlignment`, `useHighlightRanges`, `useMentionHover` for the highlight copy); the step editor's is in `steps/use-step-draft.ts` and `steps/use-save-step.ts`. Saves send the YAML as `files: {'step.yaml': text}` and run `step-definition validate`, then `step-definition create|edit ID --from @file:step.yaml --yes`. No new IPC channels.

Gotchas:

- `agents/OptionSelect.tsx` ignores values that are neither the marker, the current value nor a choice. Radix Select emits an empty value while options catch up with the late-loaded model catalog, which used to clear a saved worker model and effort.
- Avoid `try/finally` in the steps dialogs; the react-compiler ratchet counts it as a bailout (baseline 0).
- Merging this plan hit a conflict in the protected copy keys; resolve it keeping both sides.
- Hidden renderers never fire `requestAnimationFrame`, so CDP screenshots hang. Verify with DOM text, and use an isolated profile (`ORCA_E2E_USER_DATA_DIR` plus `HOME`). Attaching to a running Orca's CDP port touches the real profile, and a built app launched without isolation ran pty history GC on the real profile and pruned 12 orphaned dirs.

Verify:

```bash
ORCA_BACKGROUND_LAUNCH=1 pnpm test src/renderer/src/components/planner/domain/step-model.test.ts src/renderer/src/components/planner/steps/prune.test.ts src/renderer/src/components/planner/mentions/model/query.test.ts --maxWorkers=2
```

### Workflows tab

`components/planner/workflows/` is the Workflows tab feature, mounted by `panels/WorkflowsPanel.tsx` (`WorkflowsPage` is a thin shell over `WorkflowEditor`). Canvas: `@xyflow/react` with node and edge types defined at module scope (`FlowCanvas`, `StepNode`, `SubflowNode`, `TerminalNode`, `FloatingEdge`), themed with Orca tokens in `planner/ui/flow-canvas.css` (shared with the plan graph); the background grid is drawn once by `CanvasGrid` in `planner/ui/FlowGrid.tsx` (both views render it; two `Background` layers, 20px and 100px, hidden in print) and its line colours are `--canvas-grid-minor` and `--canvas-grid-major` in `flow-canvas.css` (`color-mix` of `--border`; tune there, never inline); their data types are in `model/canvas-types.ts`. Pure logic and hooks are in `model/`, components in `ui/`. Pure logic, no React: `model*.ts` (YAML <-> graph <-> YAML), `route.ts`, `room.ts`, `layout.ts`, `subflow.ts`, `prompt-fill.ts`, `page/`, `align/snap.ts`. Editor state is in hooks (`use-history`, `use-canvas-layout`, `use-workflow-io`). The draft is the initial state of `WorkflowEditor`, keyed by the loaded workflow; there is no Effect that mirrors it. Validate sends the YAML as `files: {'<id>.yaml': text}` and runs `workflow validate @file:<id>.yaml`; save runs `workflow create|edit ... --yes`. No new IPC channels.

Editor extras live in feature folders under `workflows/`, each with an `index.ts`: `layout-store/` (saved layouts through `window.api.planner.layouts` and `saveLayout`, debounced), `group/` (`domain/` pure, `adapters/` call the CLI through `lib/planner-client.run`, `ui/`), `import/` (image reader state machine and dialog over `importImagePreview` and `importImageSave`) and `share/` (`svg.ts` renders a `Scene` taken from the canvas as drawn; `ShareMenu`). `wiring/` holds the glue hooks so `WorkflowEditor` and `FlowCanvas` only call them. `svg.ts` keeps colour literals on purpose: they are file output, not UI.

Extras gotchas:

- The GUI's `Scene` shape is kept so `svg.ts` output stays byte-identical to the GUI's for the same scene; a differential run of both `svg.ts` files on one scene of every node kind and edge tone matched. The Orca copy has no default case for unknown node kinds (unreachable by type).
- "Pinned by" in `inspector/WorkflowInfo.tsx` (`PinnedBy`) renders `show.pinned_by` (strings, no structure from the CLI). `groupPinned` dedupes the entries and splits `name (store)` on a trailing parenthesis, never on `/`, so Windows store paths group too; anything else lands in a heading-less bucket verbatim, so no entry is dropped. Above `PINNED_COLLAPSE_AFTER` (8) entries the list is a `Collapsible` (`variant="row"`) closed by default; the title is `Pinned by (N)`. Each `Badge` has the raw entry as `title`, the store heading wraps with `break-all` and has the path as `title`, and names truncate inside the badge, so a 320px panel (288px content) never scrolls sideways. The i18n key is `planner.workflows.inspector.pinnedByCount`; the old `pinnedBy` key is gone. `DeleteStepDialog` and the Steps tab are unchanged. Verify with `pnpm tc:web` and `pnpm check:import-boundaries`; proof was a component fixture with 46 entries over 4 stores (collapsed, expanded, and a 5-entry list that stays open; `scrollWidth <= clientWidth`), no committed test, it is UI behaviour.
- The Group menu is a pointer-anchored `DropdownMenu`; the selection menu trigger is not keyboard focusable yet.
- `ShareMenu` is a non-modal `Popover` anchored below the Share button (not a centred `Dialog`), with `PopoverContent` collision handling keeping it inside the window. Click the Share button to open it; a click anywhere outside (canvas included) or Escape closes it, and focus returns to the button. Rows are unchanged: PNG (2x/4x/8x, copy), SVG (save, copy), PDF. Keep spacing in an inner wrapper, not on `PopoverContent`. Verify with `pnpm tc:web`, `pnpm check:import-boundaries` and a rendered check of open, outside click, Escape and a narrow window; no unit test, it is UI behaviour.
- Import creates the draft directly (`import --diagram @file:diagram.mmd --id ID --yes`); the reader runs `import --path @file:image --dry-run`. SVG import needs no model; PNG/JPEG need an Orca worker with a vision provider.
- `PageControl` is a non-modal `Popover` whose open state is owned by `WorkflowEditor` (`pageOpen`, passed through `WorkflowsToolbar` as `open`/`onOpenChange`). Cause of the old "outside click does not close it": Radix 1.1.19 defers pointer-down-outside dismissal to the click and cancels it if a later mousedown/mouseup/click is stopped before it reaches `document`; React Flow's pan handlers (d3) stop those on the pane and nodes, so the popover stayed open. Panels and toolbar were never swallowed. Fix: `FlowCanvas` reports a press through `onPress` (its existing `onPointerDownCapture`) and the editor closes the popover. Never add a `document`/`window` listener for this. The orientation control is `ToggleGroup` (`segmented-card`, single, ignores a re-click of the active item), labels are `Label`, and padding is on `PopoverContent` (`p-3`; the primitive defaults to `p-0`). Verify with `pnpm tc:web`, `pnpm check:import-boundaries`, `oxlint`/`oxfmt` on the touched files and a rendered check (Screen, Free, A4, A3, Custom with an invalid value; click pane, node, toolbar and panel to close; pick A4 in the list to stay open; a disabled toolbar button fires no pointer events, so it cannot close it). No unit test, it is UI behaviour.
- Grouping a draft in place left the canvas stale because the editor key (`id@version`) did not change. Node ids are now part of `editorKey` in `WorkflowsPage.tsx`; keep them there.
- A saved layout is ignored unless every node id has a saved position; it loads before the first auto layout so it is never overwritten. Moving nodes is not a workflow change (no validate, no dirty flag).
- Orca dev mode ignores `ORCA_USER_DATA_PATH`; a first verification run opened the real `~/.config/orca-dev` profile. Use `ORCA_DEV_USER_DATA_PATH` with a throwaway `HOME`.

Gotchas:

- A component named `Symbol` (the legend) made React Compiler output call `Symbol.for` on the component, and the tab crashed with `V_.for is not a function`. It is now `LegendSymbol`; never shadow a global name.
- The CLI has no `--version` on `workflow show`; open a version with `workflow show ID@N`.
- Audit fixes to keep: toggle groups use the shared `ToggleGroup` (or `aria-pressed` buttons), not fake radios; the edge register effect lives in its own `RegisterLine` component with dependencies; discard confirmation is a `Dialog`, never `window.confirm`; no `react-hooks` suppressions (react-compiler ratchet baseline 0).
- `WorkflowsPage` was split from 880 to 118 lines to stay under max-lines without a disable.
- Dev mode ignores `--user-data-dir`. A verification launch with only that flag opened the real `~/.config/orca-dev` profile. Isolate with `ORCA_DEV_USER_DATA_PATH` (plus `HOME` and `XDG_*`) and a throwaway store `HOME` for `orca-planner`.

Verify:

```bash
ORCA_BACKGROUND_LAUNCH=1 pnpm test src/renderer/src/components/planner/workflows/model/model.test.ts src/renderer/src/components/planner/workflows/model/route.test.ts src/renderer/src/components/planner/workflows/model/layout.test.ts --maxWorkers=2
pnpm tc:web
pnpm check:dead-classes
```

Extras tests (group use case, SVG render round trip, layout `clean()` and save/load):

```bash
ORCA_BACKGROUND_LAUNCH=1 pnpm test src/renderer/src/components/planner/workflows/group/domain/group-use-case.test.ts src/renderer/src/components/planner/workflows/share/svg.test.ts src/renderer/src/components/planner/workflows/layout-store/layout-store.test.ts --maxWorkers=2
```

Rendered proofs for the extras (Electron on an isolated profile, CDP state): right-click on a node and on the gap inside a box-selection frame opens **Group into a new workflow**; grouping creates the workflow and a `workflow:ID@1` node in the parent and `workflow validate` passes; importing an SVG gives a 12-node draft; dragging a node and reloading keeps its position; Save SVG writes valid XML. Not exercised: copy SVG/PNG, save PNG, PDF print (blocks on the native dialog), raster import. Screenshots hang in hidden launches, so evidence is DOM and CLI output.

Rendered proofs (throwaway store, hidden renderer): `feature-tdd` expands to 23 nodes; Validate toasts "feature-tdd is valid"; Save toasts "Saved feature-tdd as version 7" and the CLI reports version 7.

### Naming

The planner uses plan > task > step. A plan holds tasks and the links between them; a task runs a workflow made of steps; `step-definition` is the reusable definition of a step (`step@V`). A single request is a plan with one task. The CLI has no fallback to the old names (program > plan > task), and neither does the GUI: no `--program`, no `programs/` folder, no old JSON keys. Store folders are `plans/` and `tasks/`; the workspace that coordinates a plan is named `plan-<id>` and its receipt is `plan-<id>.json`.

### Plan view

The Planner tab draws the shown plan as a board or a graph of its links (`board/PlanBoard.tsx`, `ui/PlanGraph.tsx`). The older links panel, with its mode controls, was removed because nothing opened it. Rules:

- The graph comes from the `links` of `plan show --json` (`from_task`, `to_task`, `outputs`, `mode`, `metadata`) through `link-view.ts`. The `mermaid` field is never parsed.
- `link-mode.ts` and `src/shared/planner/plan-link-mode.ts` read and set a link's `mode` (`after-output` or `after-task`) in an uncompiled plan file. Only that key changes: an absent key is added as text, so the rest of the file keeps its layout.
- The CLI has no command to edit a link.
- Writes go through two IPC calls, `window.api.planner.readPlanFile` and `setLinkMode` (`planner-link-mode.ts` in main). Main checks the path is inside the project folder and refuses a sealed plan. No screen calls them today.
- The graph loads lazily behind `PlanGraphBoundary`.

Verify:

```bash
ORCA_BACKGROUND_LAUNCH=1 pnpm test src/renderer/src/components/planner/domain/link-view.test.ts src/renderer/src/components/planner/plan-view/link-mode.test.ts src/main/ipc/planner/planner-link-mode.test.ts --maxWorkers=2
pnpm fixtures:shot planner/ui/PlanGraph:graph
```

A new workspace coordinates a plan: `new-workspace/composer/` (`PlannerPlanFields.tsx`, `use-planner-handoff.ts`, `PlannerHandoffSwitch.tsx`) runs `orca start PLAN_ID` and `plan bind`, and `lib/work-items/planner-handoff-prompt.ts` writes the prompt in plan/task/step words.

Seed a throwaway store with the new CLI (never the global `orca-planner`, never your real store):

```bash
uv run --project /path/to/orca-planner orca-planner --store /tmp/demo-store plan create demo request.md --no-hitl --yes --json
uv run --project /path/to/orca-planner orca-planner --store /tmp/demo-store plan show demo --json
uv run --project /path/to/orca-planner orca-planner --store /tmp/demo-store task list --json
```

### Plan list, plan delete and task edit

The board uses these CLI commands; try them on a throwaway store (`request.md` and `new.md` are any text files):

```bash
uv run --project /path/to/orca-planner orca-planner --store /tmp/demo-store plan create demo request.md --no-hitl --yes --json
uv run --project /path/to/orca-planner orca-planner --store /tmp/demo-store plan list --json
uv run --project /path/to/orca-planner orca-planner --store /tmp/demo-store task edit demo --request new.md --yes --json
uv run --project /path/to/orca-planner orca-planner --store /tmp/demo-store plan delete demo --json
uv run --project /path/to/orca-planner orca-planner --store /tmp/demo-store plan delete demo --force --json
uv run --project /path/to/orca-planner orca-planner --store /tmp/demo-store plan delete demo --force --yes --json
```

Expected, in order: `plan list` returns `{"plans":[{"plan_id","open","hitl","task_count","finished_count"}]}`; `task edit` returns `outcome` `edited` (or `unchanged`); `plan delete` on unfinished work is refused with `plan_unfinished`; with `--force` and no `--yes` it is refused with `confirmation_required` and `metadata` holding the dry-run counts (`tasks`, `links`, `evidence_files`, `pins`, `runs`, `receipt`); with `--yes` it returns `outcome` `deleted`. `plan_finished`, `plan_bound` and `plan_step_active` are the other refusals; `plan_step_active` is never bypassed. `task edit` is refused with `task_started` or `plan_sealed`.

### Planner tab (board)

`components/planner/board/` is the Planner tab feature; `panels/BoardPanel.tsx` mounts `PlannerBoardView`. Pure logic lives in `board.ts` (columns, cards, instance path grouping) and `execute.ts`; `execute-flow.ts` uses the shared ports, wired in `flows.ts`. Execute runs a whole plan (`ExecutePlan.tsx`, mounted in the plan header); there is no `.orca-planner/plans/` lookup and no `taskPlans` IPC. The plan picker lists `plan list --json` (`src/shared/planner/plan-list.ts`, `use-plans.ts`, `PlanPicker.tsx`). Delete plan (`delete-plan-flow.ts`, `use-delete-plan.ts`, `DeletePlanDialog.tsx`) runs `plan delete ID --force` without `--yes` to read the dry run from the `confirmation_required` metadata (`plan-delete.ts`), then `plan delete ID --yes`; `plan_unfinished`, `plan_finished` and `plan_bound` are shown as returned and offer a second confirmation before `--yes --force`; `plan_step_active` never offers force. Edit task (`edit-task-flow.ts`, `use-edit-task.ts`, `EditTaskDialog.tsx`) runs `task edit ID --request @file:request.md --yes` with `files: {'request.md': text}` (`task-edit.ts`), plus `--workflow`/`--param` and `--takes`/`--no-takes` when those changed (`use-task-wiring.ts`, `task-links.ts`); `--takes` replaces every link, so links that were not read or not edited send no flag. The gate is learned from the CLI refusals `task_started` and `plan_sealed` and shown verbatim; `invalid_plan` leaves Edit task enabled. Delete task (`DeleteTaskDialog.tsx`) runs `task delete ID --yes` for a task outside a plan; for a task in a plan it is disabled, because the CLI always refuses it.

`New plan` (`NewPlanForm.tsx`) runs `plan create ID --hitl|--no-hitl --yes` for an empty open plan; `New task` runs `task create ID @file:request.md --plan PLAN --workflow W@V --yes` and is disabled unless the shown plan is open.

Back/Forward retrace planner steps: `visitPlanner` records `planner-page` history entries (`store/slices/ui/planner-page-location.ts`). Pasted request images are saved by `main/ipc/planner/planner-attachments.ts` under `userData/planner-attachments` and written into the request by `shared/planner/request-images.ts`. A linked ticket's text is a marked section at the start of the request (`shared/planner/request-ticket.ts`), read by `lib/read-ticket.ts`; the task itself stores only the reference (`task create|edit --ticket`). Side columns use `ui/SidePanel.tsx`. The board polls through `useCli` from `lib/`. The board itself goes through `window.api.planner.run`.

Execute design: the GUI does not dispatch steps. `ExecuteTask` opens only the coordinator terminal (`terminal.createAgentSession`, background); the coordinator owns Run creation and dispatch, and its prompt names the worker `--model` (and `--effort`). Models missing from the Orca catalog fall back to the catalog's first model. This replaced an earlier GUI-side dispatch loop that failed with `Missing option '--run'`, since no Run exists before the coordinator starts.

Verify:

```bash
ORCA_BACKGROUND_LAUNCH=1 pnpm test src/renderer/src/components/planner/board/board.test.ts src/renderer/src/components/planner/board/execute.test.ts --maxWorkers=2
ORCA_BACKGROUND_LAUNCH=1 pnpm test src/shared/planner/cli-allow-list.test.ts src/main/ipc/planner/planner-cli.test.ts --maxWorkers=2
ORCA_BACKGROUND_LAUNCH=1 pnpm test src/shared/planner/plan-list.test.ts src/shared/planner/plan-delete.test.ts src/shared/planner/task-edit.test.ts --maxWorkers=2
pnpm tc:node && pnpm tc:web
pnpm check:dead-classes
```
