#!/bin/sh
# Add the plan-code-review workflow and its five step definitions to your workflow store.
#
#   examples/plan-code-review/install.sh            # user workflow store (~/.orca-planner)
#   examples/plan-code-review/install.sh --project  # this project's .orca-planner only
#
# Set ORCA_PLANNER to run another build, e.g. ORCA_PLANNER="uv run orca-planner".
set -eu
here=$(cd "$(dirname "$0")" && pwd)
cli=${ORCA_PLANNER:-orca-planner}
scope=--user
[ "${1:-}" = "--project" ] && scope=
for file in "$here"/steps/*.yaml; do
  $cli step-definition create "$(basename "$file" .yaml)" --from "$file" $scope --yes
done
$cli workflow create plan-code-review --from "$here/plan-code-review.yaml" $scope --yes
