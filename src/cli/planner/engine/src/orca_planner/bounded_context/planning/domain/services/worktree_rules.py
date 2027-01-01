"""What a worker is told when other steps of its task may work in the same worktree."""


def render_worktree_rules(task_id: str, step_id: str, assignment: str, options: str) -> str:
    """The rules, with complete commands: the worker's worktree has no plan store of its own."""
    base = f"orca planner {options} step"
    ids = f"{task_id} {step_id} {assignment}"
    return "\n".join(
        (
            "Shared worktree: other agents may be changing files here right now. A lock tells "
            "them which files are yours. Before you change, create, move or delete any file:",
            f"1. Lock every file of this edit in one call: {base} lock {ids} PATH... --wait 90 --yes",
            "   Paths are relative to the repository root. Use a folder or a glob only when you "
            "cannot name the files, and `.` before a merge, rebase, checkout or generator that "
            "touches the whole worktree.",
            "   `paths_locked` means another step holds one; the error names it. Work on other "
            "files or run the command again. Never edit a file you do not hold.",
            "   `lock_wait_refused` means you asked to wait while holding locks. Commit and "
            "unlock what you hold, then lock everything you need together.",
            "2. Read the files again after you get the lock: they may have changed.",
            "3. Edit them, then run the repository's checks on them. A commit hook that fails can "
            "undo edits other agents are making.",
            f"4. Commit under the commit lock: {base} lock {ids} @commit --wait 90 --yes",
            "   Stage only your own paths by name, check that `git diff --cached --name-only` "
            "lists nothing else, and commit the way this repository asks. Never use `git add -A`, "
            "`git commit -a`, `git stash`, `git reset --hard` or `git clean`.",
            f"5. Release everything: {base} unlock {ids} --yes",
            f"See who holds what: {base} locks {task_id}",
            "Hold locks only while you edit, not while you read or plan. Files you did not lock "
            "may be half edited: a failing test there is not yours to fix.",
        )
    )
