# contract: rename-gui React and bridge contract (task `code.design`, step `react-design@1`)

Status: sealed on commit. Changes only by reopening `code.design`. Nothing here is implemented. `WG-n` cites sections of `web_guidance.md` (same folder). Naming: program becomes plan, plan becomes task, task becomes step; `step@V` definitions keep their name (now "step definition"). Code style: explicit types, named exports, `import type`, no `any`, one-line why-comments only (AGENTS.md), tokens and shadcn primitives from `STYLEGUIDE.md`, store access only through `useAppStoreKey`/`useAppStoreEntry`/`useAppStoreFields` and `appStoreActions`.

Verified facts that bind the contract (real CLI `uv run --project .../orca-planner orca-planner --store <tmp>`, rename-map.md, plan DTO source):
- `plan show PLAN --json` result: `{id, hitl, order: string[], links: LinkDto[], tasks: Record<taskId, TaskView>, ready: string[], blocked: Record<"TASK:STEP", string[]>, done: boolean, open: boolean, outcome, mermaid: string}`.
- `LinkDto` = `{from_task, to_task, outputs: string[], mode: 'after-output'|'after-task', metadata: Record<string, unknown>}` (`line` never in stored view).
- Sealed marker: `open === false` (compiled plan). `plan create` returns `open: true`; `plan compile` of a file yields `open: false`. Observed `open: true` on a created plan; `open: false` for compile taken from `Plan.open` default and the entity docstring ("A compiled plan is sealed"). A compile with real links could not be run here (no producer/consumer workflow in a clean store); T2 and T10 must confirm `open === false` after a real compile.
- Plan file (YAML, `links:` entries use `from`/`to`; `tasks:` map; `diagram:` refused).
- Receipt `<project>/.orca-planner/workspaces/plan-<id>.json`: `{plan_id, worktree, ...}`, no `kind`.

## 0. Final write set per task (differs from decomposition)

- T0 contract (shared+preload): `src/shared/planner/planner-types.ts`, `planner-channels.ts`, `cli-allow-list.ts`, `cli-allow-list.test.ts`, `planner-guards.ts`, `planner-ports.ts` if it names the old words, new `src/shared/planner/plan-link-mode.ts`, `src/preload/api/planner/**`, `src/preload/api-types.ts`, `i18n-key-map.json` (written under `docs/planner-rename-gui/`).
- T1 main bridge: `src/main/ipc/planner/planner-{cli,config,layouts,bindings,catalog,dispatch,orca}.ts`, `planner-cli.test.ts`. Not `register-planner-handlers.ts`.
- T2 link mode: `planner-link-mode.ts`, `planner-link-mode.test.ts`, and the whole of `register-planner-handlers.ts` (differs: T2 also renames the `programBindings` handler to `planBindings` there, so T1 never touches it; T2 imports `readPlanBindings` from T1's `planner-bindings.ts` by the name fixed in 2.4).
- T3 renderer core: as decomposed, plus `components/planner/lib/plan-bindings.ts`, `plan-delete-guard.ts`, `plan-handoff.ts` (renamed from `program-*`), `ui/PlannerPlanBadge.tsx`, `components/planner/index.ts`.
- T4 board: `components/planner/board/**` (including `PlannerBoardView.tsx`, `PlanHeader.tsx`; T8 edits them again later), `panels/**`.
- T5 workflows: `components/planner/workflows/**`.
- T6 plan view: `components/planner/plan-view/**` (new), fixtures file.
- T7 composer and handoff (expanded): `components/new-workspace/composer/{PlannerPlanFields.tsx,use-planner-handoff.ts,PlannerHandoffSwitch.tsx,NewWorkspaceComposerFooter.tsx,NewWorkspaceComposerModal.tsx,new-workspace-composer-card-props.ts}`, `lib/work-items/planner-handoff-prompt.ts`, `hooks/composer-state/submission/{quick-startup-plan,quick-creation-request,quick-creation-execution}.ts`, `components/sidebar/workspace-actions/deletion/{delete-worktree-dialog-force-delete,worktree-delete-execution}.ts`, `components/sidebar/workspace-card/template/card-identity-parts.tsx`.
- T9 locales: `i18n/locales/*.json` (11 files).
- T8 integration: mount only in `board/PlannerBoardView.tsx` and `board/PlanHeader.tsx` plus leftover grep hits.

Rule: T3 renames the public export names first on the shared contract below; T7 consumes them only through `@/components/planner`.

## 1. Shared contract (src/shared/planner/, owner T0)

### 1.1 `plan-link-mode.ts` (new)
```ts
export type LinkMode = 'after-output' | 'after-task'
export const LINK_MODES: readonly LinkMode[]            // ['after-output','after-task'], default first
export type PlanLink = {
  readonly fromTask: string; readonly toTask: string
  readonly outputs: readonly string[]; readonly mode: LinkMode
  readonly metadata: Readonly<Record<string, unknown>>
}
export type SetLinkModeRequest = {
  readonly planFile: string        // absolute path inside the project folder
  readonly from: string; readonly to: string; readonly mode: LinkMode
}
export type SetLinkModeError =
  | 'plan_sealed' | 'outside_project' | 'link_not_found' | 'invalid_file' | 'unreadable' | 'write_failed'
export type SetLinkModeReply =
  | { readonly ok: true; readonly changed: boolean }       // changed=false when mode was already set
  | { readonly ok: false; readonly error: SetLinkModeError; readonly message: string }
export type ReadPlanFileReply =
  | { readonly ok: true; readonly planId: string; readonly taskIds: readonly string[]; readonly links: readonly PlanLink[]; readonly sealed: boolean }
  | { readonly ok: false; readonly error: SetLinkModeError; readonly message: string }
```
Why: the file (key `from`/`to`) and CLI JSON (`from_task`/`to_task`) differ; `PlanLink` is the one renderer shape, mapped at the boundary (see 4.2).

### 1.2 `planner-types.ts` renames (types, fields)
Old `Program` view -> `Plan`; old `Plan` -> `Task`; old `Task` -> `Step`; JSON keys as rename-map. Concretely exported: `Plan` (id, hitl, order, links: `PlanLinkJson[]`, tasks: `Record<string, Task>`, ready, blocked, done, open, mermaid), `Task` (old Plan, `steps` replaces `tasks`), `Step` (old Task; `spec` replaces `definition`, `stepDefinition` key `step_definition`), `PlanLinkJson` = wire type `{from_task,to_task,outputs,mode,metadata}`, `Gate` (`step_definition`), `StepRef` form `TASK:STEP`, `CliError` unchanged. Fields `plan_id`->`task_id`, `program_id`->`plan_id` as in rename-map. No old key is read anywhere.

### 1.3 `planner-channels.ts`
`PLANNER_CHANNELS`: `programBindings` -> `planBindings: 'planner:plan-bindings'`; add `readPlanFile: 'planner:read-plan-file'`, `setLinkMode: 'planner:set-link-mode'`. `ProgramBinding` -> `PlanBinding = { plan: string; worktree: string }`. `PlannerApiShape`: `planBindings(): Promise<PlanBinding[]>`, `readPlanFile(planFile: string): Promise<ReadPlanFileReply>`, `setLinkMode(req: SetLinkModeRequest): Promise<SetLinkModeReply>`.

### 1.4 `cli-allow-list.ts`
`COMMANDS` = `plan, task, decision, workflow, step, step-definition, instructions, orca, import` (remove `program`). The test file keeps its security cases with the new words and adds one: `['program', 'list']` refused as unknown group (hardcoded expectation).

### 1.5 Preload (`src/preload/api/planner/planner-bridge.ts`, `planner-api.ts`)
`planBindings: () => ipcRenderer.invoke(C.planBindings)`, `readPlanFile: (f) => ipcRenderer.invoke(C.readPlanFile, f)`, `setLinkMode: (r) => ipcRenderer.invoke(C.setLinkMode, r)`. Remote hosts: these go through the same main-side bridge as `run`; main resolves the project folder from planner settings, never from the renderer (deviation-free; spec 7).

## 2. Main process (src/main/ipc/planner/, owners T1/T2)

2.1 `planner-cli.ts`: command table and flag builders use the new names (`plan create|show|compile|bind`, `task list|events|delete|seal|create --plan`, `step put|split|brief|claim|complete|fail|retry`, `step-definition create|edit|delete|prune|latest|show|list|validate|brief`, `orca start PLAN_ID`, `instructions PLAN_ID`). No `--program`. Cross-platform: spawn only through the existing process wrapper.
2.2 `planner-config.ts`, `planner-layouts.ts`, `planner-catalog.ts`, `planner-dispatch.ts`, `planner-orca.ts`: same words; layouts keyed by workflow/step-definition ids unchanged.
2.3 Store folders read by main: `tasks/`, `plans/`; receipts `plan-<id>.json`; workspace name `plan-<id>`.
2.4 `planner-bindings.ts`: `export async function readPlanBindings(projectFolder: string | null): Promise<PlanBinding[]>`; `RECEIPT = /^plan-.+\.json$/`; accepts receipt `{plan_id: string, worktree: string}`; no `kind` check.
2.5 `planner-link-mode.ts` (T2):
```ts
export async function readPlanFile(planFile: string, projectFolder: string | null): Promise<ReadPlanFileReply>
export async function setLinkMode(req: SetLinkModeRequest, projectFolder: string | null): Promise<SetLinkModeReply>
export function registerPlannerLinkModeHandler(deps: { getProjectFolder: () => string | null }): void  // ipcMain.handle for C.readPlanFile and C.setLinkMode
```
Behavior (binding, from coordinator section 7): path resolved with `fs.realpath` and must be inside `projectFolder` (use `path.relative` check, works on Windows and POSIX; refuse `outside_project`); `sealed` when the plan store already holds a plan with the file's `id` and `open === false` (read `<project>/.orca-planner/plans/<id>/plan.json`), refused `plan_sealed`; parse with `yaml` `parseDocument`, find the `links:` item with equal `from` and `to`, set only its `mode` scalar, write back `String(doc)`; the file must be byte-identical except that one value (comments, key order, quoting preserved; if `String(doc)` would alter other bytes the write is refused `write_failed`); atomic write (temp file + rename in the same folder). A file without `links:`, a `diagram:` key, or invalid YAML is `invalid_file`. Not git-dependent (folder workspaces). Remote hosts: runs in the main process that owns the project folder.
2.6 `register-planner-handlers.ts` (T2): registers `planBindings` (calls `readPlanBindings`) plus the link-mode handler.

## 3. Renderer public exports (`components/planner/index.ts`, owner T3)

```ts
export { PlannerButton } from './PlannerButton'
export { guardPlannerLeave } from './lib/unsaved-changes'
export { PlannerPlanBadge } from './ui/PlannerPlanBadge'
export { isPlanId, planIdFrom, withPlannerPlan } from './lib/plan-handoff'
export { isPlannerPlanWorkspace, refusePlannerPlanDelete } from './lib/plan-delete-guard'
export { PlannerIcon } from './ui/PlannerIcon'
```
Plan view is internal to the planner feature and mounted by the board; not exported.

### 3.1 `lib/planner-client.ts` (T3)
Existing `run`, `CliFailure`, `toCliError`, image-import helpers unchanged in signature. Added typed wrappers (each file-local rule: the only place argv words appear):
```ts
export function showPlan(planId: string): Promise<Plan>                 // run(['plan','show',planId,'--json'] without --json: run adds it)
export function listTasks(): Promise<TaskSummary[]>                      // ['task','list']
export function readPlanFile(planFile: string): Promise<ReadPlanFileReply>   // window.api.planner.readPlanFile
export function setLinkMode(req: SetLinkModeRequest): Promise<SetLinkModeReply>
```
Cites WG-15 (one `plan show` call returns tasks, steps, links), WG-13 (no new browser API).

### 3.2 `lib/plan-bindings.ts` (T3)
`readPlanBindings(): readonly PlanBinding[]`, `refreshPlanBindings(): Promise<void>`, `useBoundPlan(worktreeId: string): string | null` (module cache + `useSyncExternalStore`, as today). Cites WG-1.
### 3.3 `lib/plan-handoff.ts` (T3)
`isPlanId(value: string): boolean`; `planIdFrom(text: string): string`; `preparePlannerPlan(handoff: PlannerHandoff): Promise<void>` runs `plan create ID --hitl|--no-hitl --yes`; `bindPlannerPlan(handoff: PlannerHandoff, worktreeId: string): Promise<void>` runs `plan bind ID --workspace WT --yes`; `withPlannerPlan(handoff, onCreated)` as `withPlannerProgram` today. `PlannerHandoff = { projectFolder: string; planId: string; hitl: boolean }` (in T7's `planner-handoff-prompt.ts`; T3 imports the type).
### 3.4 `lib/plan-delete-guard.ts` (T3)
`isPlannerPlanWorkspace(worktreeIds: readonly string[]): boolean`; `refusePlannerPlanDelete(worktreeIds: readonly string[]): Promise<boolean>`; running = `plan show` has `order.length > 0 && done !== true`. Toast keys renamed (`planner.deleteGuard.*`: "still running plan X"; body: "Finish or delete its tasks on the Planner board").
### 3.5 `ui/PlannerPlanBadge.tsx` (T3)
`PlannerPlanBadge(props: { readonly planId: string }): React.JSX.Element`; role: rendered text inside the existing card; its accessible name is the visible text "Plan {id}" (no separate aria-label). Cites WG-3.

### 3.6 Board, domain, workflows (T4, T5, T3)
Pure renames, same signatures with new words: `board.ts` (`Plan`->`Task` types, `Task`->`Step`), `domain/step-model.ts` (step definition model keeps its name), `lib/execute-models.ts`, file/component renames: `DeletePlan`->`DeleteTask`, `EditPlan`->`EditTask`, `ExecutePlan`->`ExecuteTask`, `NewPlanForm`->`NewTaskForm`, `PlanHeader` stays the header of the (new) plan, `PlanPicker` picks a plan, `TaskBody/TaskCard/TaskDrawer` -> `StepBody/StepCard/StepDrawer`, `use-task-actions` -> `use-step-actions`. Rule: rename leaf-first; no two renames chained on one identifier. Exact old->new for every symbol is produced by T3/T4/T5 from the rename-map; contract fixes only these public and cross-feature names. T9 key map: `docs/planner-rename-gui/i18n-key-map.json` produced by T0 (old key -> new key, one simultaneous substitution).

## 4. Plan view (components/planner/plan-view/, owner T6)

Public export of the folder `plan-view/index.ts`: `PlanView`, `buildLinkView`, `setLinkModeInText`. Imported only by `board/PlanHeader.tsx` or `PlannerBoardView.tsx` (T8).

### 4.1 `plan-view/link-view.ts` (pure)
```ts
export type LinkViewNode = { readonly id: string; readonly rank: number; readonly order: number; readonly x: number; readonly y: number }
export type LinkViewEdge = { readonly id: string; readonly from: string; readonly to: string; readonly outputs: readonly string[]; readonly mode: LinkMode; readonly metadata: Readonly<Record<string, unknown>> }
export type LinkView = { readonly nodes: readonly LinkViewNode[]; readonly edges: readonly LinkViewEdge[] }
export function planLinksFromJson(links: readonly PlanLinkJson[]): PlanLink[]      // from_task/to_task -> fromTask/toTask
export function buildLinkView(input: { readonly taskIds: readonly string[]; readonly links: readonly PlanLink[] }): LinkView
```
Rules: nodes = every task id (so an unlinked task still shows); rank = longest path from sources; stable `order` by input order; `edge.id = "<from>-><to>"`; the CLI field `mermaid` is never an input (test passes a deliberately wrong mermaid string and expects the same view). Cites WG-9 (data, not drawing).

### 4.2 `plan-view/link-mode.ts` (pure)
`export function setLinkModeInText(text: string, from: string, to: string, mode: LinkMode): { ok: true; text: string } | { ok: false; error: 'link_not_found' | 'invalid_file' }` using `yaml` `parseDocument`; result differs from `text` only in the one `mode` scalar (byte-identical otherwise, per coordinator, overriding test 3a object equality). `planner-link-mode.ts` (T2) imports this? No: main cannot import renderer code. Therefore the pure function lives in `src/shared/planner/plan-link-mode.ts` (T0 declares the signature, T2 implements it, T6 re-exports it for tests via a relative shared import). Deviation-free; resolves an ambiguity of decomposition (T6 writes `link-mode.ts`, T2 the adapter). T0 write set therefore includes the implementation file; `plan-view/link-mode.ts` is just `export { setLinkModeInText, readLinksFromText } from '../../../../../shared/planner/plan-link-mode'`. Also exported there: `readLinksFromText(text: string): { ok: true; planId: string; taskIds: string[]; links: PlanLink[] } | { ok: false; error: 'invalid_file' }`.

### 4.3 Hooks (`plan-view/use-plan-view.ts`)
```ts
export type PlanViewSource =
  | { readonly kind: 'sealed'; readonly planId: string }
  | { readonly kind: 'file'; readonly planFile: string }
export type PlanViewState =
  | { readonly status: 'loading' }
  | { readonly status: 'error'; readonly error: CliError | { code: SetLinkModeError; message: string } }
  | { readonly status: 'empty' }                                    // plan with no tasks (open plan)
  | { readonly status: 'ready'; readonly plan: PlanViewData }
export type PlanViewData = {
  readonly planId: string; readonly sealed: boolean
  readonly tasks: readonly { readonly id: string; readonly steps: readonly { readonly id: string; readonly status: StepStatus }[] }[]
  readonly view: LinkView; readonly links: readonly PlanLink[]
  readonly planFile: string | null                                   // set only for kind 'file'
}
export function usePlanView(source: PlanViewSource): { readonly state: PlanViewState; reload(): Promise<void> }
```
State owner: the hook owns `state`; a request counter ignores stale replies (WG-15). Sealed source: `showPlan(planId)` -> `open === false` means sealed. File source: `readPlanFile`; `sealed` from the reply. Effects: one fetch on source change, cleanup via ignore flag.
```ts
export type ModeEdit = { readonly pending: boolean; readonly error: string | null }
export function useLinkModeEdit(args: { readonly planFile: string | null; readonly sealed: boolean; readonly onChanged: () => Promise<void> }): { readonly edit: ModeEdit; setMode(from: string, to: string, mode: LinkMode): Promise<void> }
```
Owns `pending` and `error`; no optimistic update: UI shows the file's value after `onChanged` reload (WG-8). `setMode` is a no-op when `sealed` or `planFile === null`.

### 4.4 Components (`plan-view/`)
- `PlanView.tsx`: `PlanView(props: { readonly source: PlanViewSource }): React.JSX.Element`. Renders a `<section aria-labelledby>` with an `<h3>` "Plan {id}" (heading level from the board's existing hierarchy; no `<main>`), then one of: loading (WG-6: `aria-busy`, persistent `role="status"` "Loading plan"), error (`role="alert"` with message and CLI `next_steps`, "Try again" button calls `reload`), empty ("This plan has no tasks yet"), ready (`PlanGraph` + `PlanLinksTable` + `PlanTaskList`). Layout with container queries (WG-11). Lazy: `PlanGraph` loaded with `React.lazy` + `Suspense` fallback skeleton (WG-15).
- `PlanGraph.tsx`: `PlanGraph(props: { readonly view: LinkView }): React.JSX.Element`. Visual only: `@xyflow/react` read-only (`nodesDraggable={false} nodesConnectable={false} elementsSelectable={false} nodesFocusable={false} edgesFocusable={false}`), wrapper `aria-hidden="true"`, no focusable child (WG-9). Edge label shows the mode text. Role/name: none (decorative duplicate of the table).
- `PlanLinksTable.tsx`: `PlanLinksTable(props: { readonly links: readonly PlanLink[]; readonly editable: boolean; readonly pending: boolean; readonly error: string | null; readonly sealedReason: string | null; onModeChange(from: string, to: string, mode: LinkMode): void }): React.JSX.Element`. `<table>` with `<caption>` "Links between tasks"; `th scope="col"`: From, To, Outputs, Mode (WG-10). Mode cell holds `LinkModeControl`. A `role="status"` region below announces "Mode of link {from} to {to} set to {mode}" after a successful write and `role="alert"` on failure (WG-7, WG-8).
- `LinkModeControl.tsx`: `LinkModeControl(props: { readonly from: string; readonly to: string; readonly mode: LinkMode; readonly disabled: boolean; readonly describedBy: string | null; onChange(mode: LinkMode): void }): React.JSX.Element`. shadcn `RadioGroup` in a `fieldset` with a visually hidden-but-exposed `legend` "Mode of link {from} to {to}" (unique name per row, WG-3); two radios "After output" / "After task"; `disabled` when sealed or pending; sealed reason is visible text "Plan is sealed" with the id passed in `describedBy` (WG-5). Keyboard: native radio arrows; focus stays on the radio after change (WG-12).
- `PlanTaskList.tsx`: `PlanTaskList(props: { readonly tasks: PlanViewData['tasks'] }): React.JSX.Element`: `<ul>` of tasks, each with a nested `<ul>` of steps showing `StepStatusBadge` (existing status styling from `domain/StepBits.tsx`; text, not color only). Cites WG-2.
- Fixture: `plan-view/PlanView.fixture.tsx` exports the ready, sealed, loading, error and empty states for `pnpm fixtures:shot`.
Text keys: `planner.planView.*` (title, loading, empty, error, retry, linksCaption, from, to, outputs, mode, modeAfterOutput, modeAfterTask, modeLegend, sealedReason, modeSaved, modeFailed). Every key goes through `useTranslate` with a default.

### 4.5 Mount (T8)
`PlanHeader` shows `PlanView` for the selected plan with `source = { kind: 'sealed', planId }` when the plan is compiled; for an uncompiled plan file the board offers "Open plan file" using the app's existing file chooser bridge (T8 locates it; if none exists in preload the file path is typed into a text field `Plan file path` with a label and validated by main; deviation note below).

## 5. Composer and handoff (T7)

- `PlannerPlanFields.tsx`: `PlannerPlanFields(props: { readonly control: PlannerHandoffControl }): React.JSX.Element` (renamed from `PlannerProgramFields`). Fields: Plan ID (`<input>` with visible `<label>`, `aria-invalid` + `aria-describedby` for `idProblem`, problem shown only after blur, WG-8), "Wait for approval" (checkbox, one binary option, WG-4), request `<textarea>` with label. Names: "Plan ID", "Ask me before each decision", "Request".
- `use-planner-handoff.ts`: `usePlannerHandoff(agent: TuiAgent | null, target: HandoffTarget): { control: PlannerHandoffControl | undefined; option: PlannerHandoff | undefined }`. `PlannerHandoffControl.program` -> `plan` (`id`, `idProblem`, `onIdChange`, `folder`, `hitl`, `onHitlChange`, `request`). State owners: `checked`, `typedId`, `hitl` stay local `useState`; `repoPath` via `useAppStoreKey`.
- `PlannerHandoffSwitch.tsx`: `PlannerHandoffSwitch(props: { readonly control: PlannerHandoffControl }): React.JSX.Element`: native switch semantics via existing shadcn `Switch` (role `switch`), name "Plan with Planner"; `disabledReason` as visible text linked by `aria-describedby` (WG-5).
- `planner-handoff-prompt.ts`: `PlannerHandoff = { projectFolder: string; planId: string; hitl: boolean }`; `buildPlannerHandoffPrompt(task: string, handoff: PlannerHandoff): string` text: "You coordinate plan {id} ... Turn the task below into the plan's first task with `task create --plan {id} ...` (or `plan compile`) ... drive it with `instructions {id}` ... Later requests become new tasks of the same plan." Contains no `program`; `coordinator_prompt@2` marker is referenced only if the prompt cites it. `resolveComposerAgentPrompt` unchanged signature.
- Workspace name: the CLI creates `plan-<id>`; the composer default name stays what it is (not `program-...`).
- Sidebar delete flow calls `isPlannerPlanWorkspace`/`refusePlannerPlanDelete`; card identity renders `PlannerPlanBadge` with `useBoundPlan`.

## 6. i18n (T9 and every renderer task)
`docs/planner-rename-gui/i18n-key-map.json` (T0): `{ "<old key>": "<new key>" }`; renaming is one simultaneous substitution of words in keys and values: Program->Plan, Plan->Task, Task->Step; existing "step" (definition) text keeps meaning "step definition" where it names the template (user-visible "Step" for the template becomes "Step definition"). All 11 locales keep identical key sets. Call sites keep default English text in code equal to `en.json`.

## 7. Error and loading states the UI shows (summary)
- Plan view: loading (WG-6), error with `role="alert"`, message, `next_steps`, retry (WG-7), empty open plan, ready.
- Mode write: pending (control disabled, `aria-busy`), success `role="status"`, failure `role="alert"` with the mapped message per `SetLinkModeError` (`plan_sealed`: "Plan is sealed, so its links cannot change"; `outside_project`: "The plan file is outside the project folder"; `link_not_found`; `invalid_file`; `unreadable`; `write_failed`).
- CLI missing (`info().available === false`): existing `InstallEmptyState` unchanged.
- Delete guard and bind failures: existing toasts, renamed words.

## 8. Citation index (contract item -> web_guidance)
PlanView sections and states: WG-6, WG-7, WG-2, WG-11, WG-15. PlanGraph: WG-9, WG-15, WG-11. PlanLinksTable: WG-10, WG-2, WG-3, WG-11. LinkModeControl: WG-4, WG-3, WG-5, WG-12, WG-8. PlanTaskList: WG-2. Hooks `usePlanView`, `useLinkModeEdit`: WG-1, WG-8, WG-13, WG-15. Composer fields/switch: WG-4, WG-8, WG-5, WG-3. Client wrappers, preload, main adapter: WG-13, WG-15. Plan view mount: WG-14. Text: WG-17. Plan-view performance: WG-16.

## 9. Deviations (spec or repo forces a choice the guidance discourages)
- D-1: spec 3 suggests a Tooltip for "plan is sealed"; guidance prefers visible text because disabled controls give no hover/focus (WG-5). Contract uses visible text; no tooltip. Not a deviation from guidance; recorded as a deviation from the spec's example.
- D-2: `@xyflow/react` (an SVG/DOM canvas) is used for the graph although guidance prefers native semantics; the canvas is decorative and `aria-hidden`, the table carries the accessible content (WG-9).
- D-3: shadcn/Radix `RadioGroup` instead of native `<input type="radio">` (repo rule: shadcn primitives); Radix exposes the same roles (WG-4).
- D-4: no URL routing for the plan view (WG-14): modern-web-guidance has no guide for in-app tab state; follows existing code.
- D-5: the plan-file source of an uncompiled plan has no existing renderer file picker; if none exists in preload, T8 uses a labelled text field for the path (WG-8), validated by main. Reason: spec forbids new CLI commands and the renderer has no file port. Open point for the coordinator.
- D-6: pure link-mode text function lives in `src/shared/planner/` rather than `plan-view/` so main and renderer share one implementation; decomposition assigned it to T6 and T2 separately.
- D-7: sealed marker `open === false` was confirmed from the CLI source and `plan create` output, not from a real compiled plan with links (no producer/consumer workflow in a clean store); T2 and T10 confirm against a real compile before sealing the adapter.

## 10. Open items for the coordinator
- D-5 (file picker) and D-7 (marker) above.
- `decision`, `workflow`, `diagram`, `step-definition` CLI argv builders in main are renamed mechanically; no new commands.
