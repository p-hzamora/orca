# contract: Orca GUI plan_id, plan list, plan delete, task edit

Sealed by code.design. Nothing here is implemented. It changes only by reopening this step.
Citations `WG-n` point to `web-guidance.md` in this folder. `P` = `src/renderer/src/components/planner`, `S` = `src/shared/planner`.
Rules applied: react-practices (derive state, no Effect for derivable data, effects only to sync with the outside, accessible forms), feature-architecture (feature-owned UI/state/adapters, one public export file, dependency direction ui -> hooks -> flows -> shared), typescript-syntax (explicit types, `type` aliases, `unknown` at boundaries, no `any`, no non-null `!`).

## 0. Final write set per task (differs from the decomposition)

- T1 as decomposed. Reuses `isRecord`/`isStringList` from `S/planner-guards.ts` (no edit). `S/cli-allow-list.ts` unchanged (the group check already allows `plan` and `task`; `--store/--backend/--env-file` stay forbidden). `task edit @file:` is validated by the same generic `@file:` rule as `task create` (prove by test).
- T2 as decomposed.
- T3 as decomposed, plus `P/board/flows.ts` keeps `execute({ id, planId, ... })` with `planId: string` (non-null; the caller guards).
- T4 adds `P/board/use-board.ts` to its write set (the selected plan lives there; T4 runs after T3, so no collision). New: `P/board/use-plans.ts`, `P/board/PlanPicker.tsx`. Edits: `TaskPicker.tsx`, `PlannerBoardView.tsx`, `BoardToolbar.tsx`.
- T5 adds `P/board/use-delete-plan.ts` and `P/board/delete-plan-view.tsx` to its write set.
- T6 adds `P/board/use-edit-task.ts` (submit phase), `P/board/use-edit-gate.ts` and `P/board/edit-task-view.tsx` to its write set.
- T5 and T6 both need `P/board/flows.ts` bindings (`previewDeletePlan`, `deletePlan`, `editTask`): give the `flows.ts` edit to T7 (it already merges after T5/T6), and let T5/T6 receive `run` through a default parameter `ports = { run }` so they do not touch it.
- T7 adds `P/board/TaskActions.tsx` (new) and edits `TaskHeader.tsx`, `PlannerBoardView.tsx`, `P/board/flows.ts`, `src/renderer/src/i18n/locales/en.json`. If the repo requires other locale catalogs in sync, T7 syncs them too: verify with `ls src/renderer/src/i18n/locales` before coding (decomposition says en.json only; unconfirmed).
- T8 writes nothing in the repo. Outputs of this step live in `design/gui-followup/` (not `docs/`, which is gitignored).

## 1. Feature folders and public exports

- Feature stays `P` (`components/planner`). New UI/hooks/flows go under `P/board/`; pure parsers under `S`. No new feature folder.
- Public export file `P/index.ts` is unchanged: no new component is used outside `P`. Do not export the dialogs.
- Dependency direction: `P/board/*.tsx` -> `P/board/use-*.ts` -> `P/board/*-flow.ts` (take a `Run` port) -> `S/*` (pure, imports nothing from `P` or Electron) and `P/lib/planner-client.ts` (adapter).
- Composition root: `P/board/flows.ts` only.

## 2. Shared types and parsers (T1), files under `S`

`S/planner-types.ts` (edit):
```ts
type Task = { /* existing */ plan_id: string | null }
type TaskSummary = { /* existing */ plan_id: string | null }
```

`S/plan-list.ts` (new):
```ts
export type PlanSummary = {
  plan_id: string
  open: boolean
  hitl: boolean
  task_count: number
  finished_count: number
}
/** `{ plans: [...] }` from `plan list --json`; null when the shape is wrong. */
export function parsePlanList(value: unknown): PlanSummary[] | null
```

`S/plan-delete.ts` (new):
```ts
export type PlanDeleteCounts = {
  planId: string
  tasks: number
  links: number
  evidenceFiles: number
  pins: number
  runs: number
  receipt: boolean
}
export type PlanDeleteRefusal =
  | { kind: 'forceable'; code: 'plan_unfinished' | 'plan_finished' | 'plan_bound'; message: string }
  | { kind: 'blocked'; code: 'plan_step_active'; message: string }
  | { kind: 'unknown'; code: 'unknown_plan'; message: string }
  | { kind: 'other'; code: string; message: string }
/** `confirmation_required` error metadata (the dry run) as counts; null if another error or malformed. */
export function parsePlanDeletePreview(error: CliError): PlanDeleteCounts | null
/** Success result `{ outcome: 'deleted', ...counts }`; null when malformed. */
export function parsePlanDeleteResult(value: unknown): PlanDeleteCounts | null
export function classifyPlanDeleteRefusal(error: CliError): PlanDeleteRefusal
```
`plan_unfinished` metadata carries `tasks: string[]` (ids) while the dry run carries `tasks: number`; the preview parser accepts a number only. Messages are `error.message` verbatim.

`S/task-edit.ts` (new):
```ts
export type TaskEditResult = {
  id: string
  planId: string | null
  outcome: 'edited' | 'unchanged'
  workflow: string | null
}
export type TaskEditRefusal =
  | { kind: 'started'; message: string }                      // task_started
  | { kind: 'sealed'; message: string }                       // plan_sealed
  | { kind: 'invalid'; message: string; errors: string[] }    // invalid_plan, metadata.errors
  | { kind: 'other'; code: string; message: string }
export function parseTaskEditResult(value: unknown): TaskEditResult | null
export function classifyTaskEditRefusal(error: CliError): TaskEditRefusal
```

Tests (only these, per brief and AGENTS.md): extend `S/cli-allow-list.test.ts`; new `S/plan-list.test.ts`, `S/plan-delete.test.ts`, `S/task-edit.test.ts`. Expectations hardcoded from real CLI output on a temp store (`--store` explicit tmp dir). No test of UI, flows or hooks.

## 3. State ownership (react-practices: one owner, derive the rest)

- `use-board.ts` (`useBoard`) owns the polled queries `list`, `plans`, `task`, `events`, `instructions` and two `useState` values: `pickedPlan`, `pickedTask`. Derived with no state or Effect: `selectedPlanId`, `tasksInPlan`, `hasOrphans`, `selectedId`, `planId = task.data?.plan_id ?? null`. The `taskPlans` Effect and `planLooked` are deleted [WG-6].
- `DeletePlanDialog` owns its phase (reducer in `use-delete-plan.ts`); the parent owns `open` and the target plan id.
- `EditTaskDialog` owns the draft text (`useState`, initialised from `task.request`; reset by `key={task.id}` on open, not by an Effect) and the submit phase (`use-edit-task.ts`).
- `use-edit-gate.ts` owns the last probe or refusal for the shown task, keyed by `task.id` plus a started-signature.
- The app store (`useAppStoreKey`) is not touched, so `src/renderer/src/store/AGENTS.md` does not apply; if coding finds a store read in a touched component, use `useAppStoreKey`/`useAppStoreFields`.

## 4. Components, props, accessible role/name, files

All text through `useTranslate()` (keys in section 7). Named exports, function declarations, explicit `React.JSX.Element` return type.

### 4.1 `P/board/PlanPicker.tsx` [WG-4, WG-7, WG-8]
```ts
export function PlanPicker(props: {
  plans: readonly PlanSummary[]
  selectedPlanId: string | null   // null = the "No plan" group of orphan tasks
  hasOrphans: boolean
  onSelect: (planId: string | null) => void
}): React.JSX.Element
```
Role/name: trigger `button` named "Plans" (`aria-label`), showing the plan id (mono, `truncate`, `max-w-48`) or "No plan". Rows are `menuitemradio` in a `DropdownMenuRadioGroup`: plan id, `finished_count/task_count`, `Badge` "open" or "sealed". With no plans and no orphans the trigger is `aria-disabled` and a visible "No plans" text carries the reason. Built from `components/ui/dropdown-menu`, `button`, `badge`; same pattern as `TaskPicker`.

### 4.2 `P/board/TaskPicker.tsx` (edit) [WG-4]
Props unchanged (`tasks`, `selectedId`, `onSelect`); the caller passes only `tasksInPlan`.

### 4.3 `P/board/BoardToolbar.tsx`, `PlannerBoardView.tsx` (edit) [WG-7, WG-8]
Toolbar gets a `planPicker: React.ReactNode` slot rendered before the task picker, no logic. `PlannerBoardView` passes `board.plans`, `board.selectedPlanId`, `board.selectPlan` and mounts `TaskActions` into `TaskHeader`.

### 4.4 `P/board/DeletePlanDialog.tsx`, `P/board/delete-plan-view.tsx` [WG-1, WG-2, WG-5, WG-7]
```ts
// DeletePlanDialog.tsx
export function DeletePlanDialog(props: {
  planId: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onDeleted: (counts: PlanDeleteCounts) => void   // parent refetches plan + task lists and toasts
}): React.JSX.Element

// delete-plan-view.tsx: presentational, props only, used by the fixture
export type DeletePlanView =
  | { phase: 'loading' }
  | { phase: 'confirm'; counts: PlanDeleteCounts; forced: boolean }
  | { phase: 'refused'; refusal: PlanDeleteRefusal }   // message shown verbatim
  | { phase: 'deleting'; forced: boolean }
  | { phase: 'failed'; error: CliError }
export function DeletePlanBody(props: {
  planId: string
  view: DeletePlanView
  onConfirm: () => void
  onForce: () => void      // second step: runs the forced dry run
  onCancel: () => void
}): React.JSX.Element
```
Built on shadcn `Dialog`, `DialogContent`, `DialogHeader`, `DialogTitle`, `DialogDescription`, `DialogFooter` and `Button` variant `destructive` [D1]. Role/name: `role="dialog"` (Radix) named "Delete plan {planId}". Counts in a `<dl>`: tasks, evidence files, pins, runs; links and receipt as secondary rows. Cancel has `autofocus`; the destructive button sits where it does not move between steps; the message area has reserved height, `role="alert"` for refusals and failures, `role="status"` for loading and deleting [WG-1, WG-5]. The forced confirm is a second explicit step: heading "Delete anyway?", the refusal message kept visible, button "Delete plan and its work". `plan_step_active` and `unknown_plan` render no force button.

### 4.5 `P/board/EditTaskDialog.tsx`, `P/board/edit-task-view.tsx` [WG-1, WG-2, WG-5]
```ts
export function EditTaskDialog(props: {
  task: Pick<Task, 'id' | 'request' | 'plan_id'>
  open: boolean
  onOpenChange: (open: boolean) => void
  onSaved: (result: TaskEditResult) => void        // parent refetches task + list and toasts
  onRefused: (refusal: TaskEditRefusal) => void    // lets the gate keep the CLI reason
}): React.JSX.Element

export type EditTaskView =
  | { phase: 'editing'; invalid?: string }          // client-side empty request
  | { phase: 'saving' }
  | { phase: 'refused'; refusal: TaskEditRefusal }  // message verbatim; invalid lists errors
  | { phase: 'failed'; error: CliError }
export function EditTaskBody(props: {
  taskId: string
  draft: string
  view: EditTaskView
  onDraft: (value: string) => void
  onSubmit: () => void
  onCancel: () => void
}): React.JSX.Element
```
Role/name: `role="dialog"` named "Edit task {id}"; a `<form onSubmit>` with `<label htmlFor={useId()}>` "Request" bound to the `Textarea` primitive; submit "Save" (`type="submit"`), cancel `type="button"`. `required`; `aria-invalid="false"` until empty on submit; error via `aria-describedby`. Enter inserts a newline; no Enter-to-submit [WG-2]. `unchanged` closes with a "No changes" toast, `edited` with "Task updated".

### 4.6 `P/board/TaskActions.tsx` [WG-3, WG-7]
```ts
export function TaskActions(props: {
  task: Task
  onEdit: () => void
  onDeletePlan: () => void
  editGate: EditGate     // from use-edit-gate.ts
}): React.JSX.Element
```
Role/name: `role="group"` named "Task edit actions" with buttons "Edit task", "Delete plan", "Delete task".
- "Edit task": `aria-disabled` when `editGate.state === 'refused'`; the reason is the CLI text (`editGate.message`) in a visible `<p id>` tied by `aria-describedby`. Activation ignored while aria-disabled.
- "Delete plan": enabled when `task.plan_id !== null`; otherwise `aria-disabled` with reason "This task has no plan."
- "Delete task": `aria-disabled` for a task in a plan, reason "Delete the plan instead: use Delete plan." (static en.json string; `task delete` is never called). Orphan tasks: control not rendered (out of scope).
`Button` `variant="outline"` `size="toolbar"`, lucide icons `aria-hidden`.

### 4.7 `P/board/TaskHeader.tsx` (edit)
Props gain `actions: React.ReactNode`; the static `planner.board.inPlanReason` paragraph and key are removed; reasons render under the action row, one `<p>` per blocked control, each with an `id`.

### 4.8 `P/board/ExecuteTask.tsx`, `execute-flow.ts` (edit)
`ExecuteTask` receives `planId: string | null`; null shows the existing `no-plan` reason (visible, `aria-disabled`). `executeTask(id, ports, models, planId: string)` loses the default `= id`. Nothing else changes.

## 5. Hooks and flows (signatures and files)

### 5.1 `P/board/use-board.ts` (edit)
```ts
export type BoardState = {
  readonly list: Query<{ tasks: TaskSummary[] }>
  readonly plans: Query<{ plans: PlanSummary[] }>   // via use-plans.ts
  readonly task: Query<Task>
  readonly events: Query<{ events: TaskEvent[] }>
  readonly instructions: Query<unknown>
  readonly selectedPlanId: string | null
  readonly tasksInPlan: readonly TaskSummary[]
  readonly hasOrphans: boolean
  readonly selectedId: string | null
  readonly planId: string | null            // task.data?.plan_id ?? null
  readonly selectPlan: (id: string | null) => void
  readonly select: (id: string | null) => void
  readonly refetchAll: () => Promise<void>
}
export function useBoard(): BoardState
```
`planLooked` is removed.

### 5.2 `P/board/use-plans.ts` (new)
```ts
export function usePlans(): { plans: readonly PlanSummary[]; query: Query<unknown> }
```
Wraps `useCli<unknown>(['plan','list'], LIST_POLL_MS)` and parses with `parsePlanList`; a null parse gives `[]` and keeps the query error. The only reader of plan lists.

### 5.3 `P/board/edit-task-flow.ts`, `use-edit-task.ts`, `use-edit-gate.ts` (new)
```ts
export type EditOutcome =
  | { status: 'saved'; result: TaskEditResult }
  | { status: 'refused'; refusal: TaskEditRefusal }
  | { status: 'failed'; error: CliError }
export function editTask(id: string, request: string, ports: { run: Run }): Promise<EditOutcome>
// run(['task','edit',id,'--request','@file:request.md','--yes'], { files: { 'request.md': request } })

export function useEditTask(task: Pick<Task,'id'>, props: { onSaved; onRefused }): {
  view: EditTaskView; draft: string; setDraft: (v: string) => void; submit: () => void
}

export type EditGate = { state: 'open' } | { state: 'refused'; message: string }
export function useEditGate(task: Task | undefined): { gate: EditGate; remember: (r: TaskEditRefusal) => void }
```
`useEditGate` pre-disables from certain local facts only: any step with `status !== 'pending'`. It then reads the CLI message with one non-writing probe `task edit ID --request @file:request.md` (no `--yes`, current request as the file), once per `(task.id, startedSignature)`. **Uncertain, verify on a temp store before coding**: whether `task edit` without `--yes` returns `task_started`/`plan_sealed` before `confirmation_required`. If not, fallback: keep the control enabled, and after a refused real attempt call `remember(refusal)` so the control disables with that message. A compiled plan (`plan_sealed`) is detected only through the CLI refusal, because `Task.sealed` is not confirmed to mean "plan compiled".

### 5.4 `P/board/delete-plan-flow.ts`, `use-delete-plan.ts` (new)
```ts
export type DeletePlanStep =
  | { status: 'preview'; counts: PlanDeleteCounts }
  | { status: 'refused'; refusal: PlanDeleteRefusal }
  | { status: 'failed'; error: CliError }
export function previewDeletePlan(id: string, force: boolean, ports: { run: Run }): Promise<DeletePlanStep>
// run(['plan','delete',id, ...(force ? ['--force'] : [])]); error confirmation_required = preview; an unexpected success = failed

export type DeletePlanOutcome =
  | { status: 'deleted'; counts: PlanDeleteCounts }
  | { status: 'refused'; refusal: PlanDeleteRefusal }
  | { status: 'failed'; error: CliError }
export function deletePlan(id: string, force: boolean, ports: { run: Run }): Promise<DeletePlanOutcome>
// run(['plan','delete',id, ...(force ? ['--force'] : []), '--yes'])

export function useDeletePlan(planId: string, open: boolean, onDeleted: (c: PlanDeleteCounts) => void): {
  view: DeletePlanView
  confirm: () => void
  force: () => void
  cancel: () => void
}
```
State machine: open -> `previewDeletePlan(id,false)`. `preview` -> `confirm()` -> `deletePlan(id,false)`. `refused` with kind `forceable` -> UI offers `force()` = `previewDeletePlan(id,true)` (second explicit confirmation, counts shown again) -> `confirm()` -> `deletePlan(id,true)`. `--force` is never sent without the preceding forced preview. `blocked` shows the message only. `unknown` triggers the parent refetch and closes. A ticket (`useRef` counter) drops stale responses after close or re-open. Reset by keying the dialog body on `open` and `planId`, not by an Effect.

### 5.5 `P/board/flows.ts` (edit, T7)
```ts
export type PlannerFlows = {
  execute(options: { id: string; planId: string; models: ExecuteModels; askTargets: TargetPrompterPort['askTargets'] }): Promise<ExecuteResult>
  previewDeletePlan(id: string, force: boolean): Promise<DeletePlanStep>
  deletePlan(id: string, force: boolean): Promise<DeletePlanOutcome>
  editTask(id: string, request: string): Promise<EditOutcome>
  orca: { inside(): Promise<boolean>; models(): Promise<OrcaModels> }
}
```

## 6. API adapter, error and loading states the UI shows

Adapter: `P/lib/planner-client.ts` `run<T>(args, opts)` (existing; throws `CliFailure` carrying `CliError`; `files` sent as `RunOptions.files`). Allow-list `S/cli-allow-list.ts` unchanged unless the T1 test proves otherwise. No new IPC channel, no new preload method; `taskPlans` is removed.

CLI codes and UI (message always `error.message` verbatim):
- plan delete: `confirmation_required` (preview); `plan_unfinished|plan_finished|plan_bound` (refused, forceable); `plan_step_active` (refused, blocked); `unknown_plan` (refetch + close); anything else -> `failed` row.
- task edit: `task_started`, `plan_sealed` (refused; disable Edit); `invalid_plan` (list `error.metadata.errors`); `unchanged` is success.
- Loading: board reads spin on first load only (`quiet` polls); dialogs show `LoadingSpinner` plus `role="status"` text while previewing, deleting or saving; buttons `aria-disabled` and ignore activation in flight [WG-5].
- Empty: no plans -> `PlanPicker` disabled with visible "No plans"; the board empty state is unchanged.
- Remote hosts: unchanged. `PlannerButton` disables the whole page with `planner.remoteOnly`, so no new control renders for a remote repo; no new IPC or path code. Folder workspaces and mobile: unaffected (the CLI runs on the project folder).

## 7. i18n keys (en.json, `useTranslate`)

`planner.board.plans`, `planner.board.noPlans`, `planner.board.noPlan`, `planner.board.planOpen`, `planner.board.planSealed`, `planner.board.editTask`, `planner.board.deletePlan`, `planner.board.deleteTask`, `planner.board.deleteTaskInPlan`, `planner.board.noPlanToDelete`, `planner.board.editTitle`, `planner.board.editRequest`, `planner.board.editSave`, `planner.board.editEmpty`, `planner.board.editUnchanged`, `planner.board.editSaved`, `planner.board.deletePlanTitle`, `planner.board.deletePlanCounts`, `planner.board.deleteForceTitle`, `planner.board.deleteForce`, `planner.board.deleteDone`. Removed: `planner.board.inPlanReason`. Existing `planner.execute.*` and the `no-plan` reason key are reused.

## 8. Web guidance mapping and deviations

- Dialog structure, safe-action focus, no-move buttons: WG-1
- Edit form, label, error and status announcement, newline Enter: WG-2
- Disabled-with-reason controls (Edit, Delete plan, Delete task, Execute `no-plan`): WG-3
- PlanPicker/TaskPicker menus: WG-4
- Loading, empty, error states, toasts: WG-5
- `usePlans`, `useBoard` polling and single-owner state: WG-6
- `<dl>`, `role="group"`, headings, button semantics: WG-7
- Dialog body grid, header wrap, tokens: WG-8
- No browser API added: WG-9. No routing: WG-10. No lazy loading: WG-11.

Deviations (guidance discouraged, the repo or specification forces it):
- D1: Radix/shadcn `Dialog` instead of native `<dialog>` + `showModal()` or `command="show-modal"` (WG-1). Reason: AGENTS.md requires `components/ui` shadcn primitives; Radix already gives inert background, focus containment, Esc and focus return, and layers with the existing toaster (`toaster-modal-layer.ts`). The WG-1 behaviours kept by hand: labelled dialog, safe-action autofocus, no click-outside dismissal while a request is in flight (`onInteractOutside` prevented), Esc closes.
- D2: `aria-disabled` plus a JS-guarded `onClick` on shadcn `Button` instead of native `disabled` (follows WG-3; differs only from the shadcn default). Coding must confirm the `Button` has an `aria-disabled` style; if not, use existing tokens (opacity and cursor classes already in the repo), never a new value.
- D3: the edit gate probes the CLI rather than deriving the reason locally, because the brief requires "the CLI's reason". Flagged uncertain in 5.3.
- D4: plan selection is component state, not URL state (WG-10). Reason: the planner is a page inside Electron, without routing.

## 9. Open points for later tasks (not decided here)

- Exact `plan_step_active` metadata and message text: read from a CLI run on a temp store, then pin in `S/plan-delete.test.ts`.
- Whether `plan list` returns a plan with zero tasks (affects only empty-state wording).
- Whether `task edit` without `--yes` reports refusals first (5.3).
