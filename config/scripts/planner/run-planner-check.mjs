// Gate for the Python planner engine, which pnpm, vitest, oxlint, oxfmt and tsc never read.
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import process from 'node:process'

const engine = path.resolve(import.meta.dirname, '../../..', 'src', 'cli', 'planner', 'engine')
const STEPS = [
  ['ruff', 'check', '.'],
  ['ruff', 'format', '--check', '.'],
  ['mypy'],
  ['mypy', '--platform', 'win32'],
  ['lint-imports'],
  ['pytest', '-q']
]

for (const step of STEPS) {
  console.log(`planner:check: uv run ${step.join(' ')}`)
  const result = spawnSync('uv', ['run', '--frozen', ...step], {
    cwd: engine,
    stdio: 'inherit',
    env: { ...process.env, UV_NO_PROGRESS: '1' }
  })
  if (result.error?.code === 'ENOENT') {
    console.error('planner:check: uv is not installed (https://docs.astral.sh/uv/).')
    process.exit(1)
  }
  if (result.status !== 0) {
    process.exit(result.status ?? 1)
  }
}
