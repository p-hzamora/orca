import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { collectProcessHostSources } from './check-process-host-imports.mjs'
import { collectModuleSpecifiers } from '../module-requests/static-module-specifiers.mjs'
import { sourceImportPath } from '../../workspace/source-imports/source-import-path.mjs'
import { isTestOnlySourcePath } from './test-only-source-path.mjs'

// The policy these rules enforce is written in docs/development.md, "Planner frontend boundaries".
export const PLANNER = 'src/renderer/src/components/planner'
const FEATURES = new Set(['steps', 'workflows', 'board'])
const LOWER = new Set(['domain', 'ui', 'agents', 'mentions', 'lib'])
const PUBLIC_ENTRY = new Set([PLANNER, `${PLANNER}/index`])
// The app shell lazy-loads the page by file path so its code loads on first open.
const LAZY_ENTRIES = [
  { importer: 'src/renderer/src/app-shell/AppWorkspaceShell.tsx', target: `${PLANNER}/PlannerPage` }
]

/** The planner's top folder a path is in: a feature, a lower layer, `panels`, or '' at the root. */
function areaOf(plannerPath) {
  const [top, ...below] = plannerPath.slice(PLANNER.length + 1).split('/')
  // A folder import (`../lib`) names its area with no file below it.
  return below.length > 0 || FEATURES.has(top) || LOWER.has(top) || top === 'panels' ? top : ''
}

function within(target) {
  return target === PLANNER || target.startsWith(`${PLANNER}/`)
}

/** Why `file` may not import `target`, or null when it may. */
export function plannerViolation(file, target) {
  if (!within(file)) {
    if (!within(target) || PUBLIC_ENTRY.has(target) || isTestOnlySourcePath(file)) {
      return null
    }
    if (LAZY_ENTRIES.some((entry) => entry.importer === file && entry.target === target)) {
      return null
    }
    return 'outside code imports the planner only from its index'
  }
  if (!within(target) || target === PLANNER) {
    return null
  }
  const from = areaOf(file)
  const to = areaOf(target)
  if (FEATURES.has(from) && FEATURES.has(to) && from !== to) {
    return `the ${from} feature never imports the ${to} feature; move what both need to domain/ or ui/`
  }
  if (LOWER.has(from) && !LOWER.has(to)) {
    return `${from}/ is a lower layer and never imports ${to || 'the planner root'}`
  }
  if (FEATURES.has(from) && !FEATURES.has(to) && !LOWER.has(to)) {
    return `a feature never imports ${to || 'the planner root'}, which composes the features`
  }
  const model = file.match(/^(.*)\/model\//)
  if (model && target.startsWith(`${model[1]}/ui/`)) {
    return 'model/ never imports ui/, not even types'
  }
  return null
}

export function mayImportPlanner(file, contents) {
  return file.startsWith('src/renderer/') && (within(file) || contents.includes('planner'))
}

export function assessPlannerBoundaryImports(sources, specifiersFor = collectModuleSpecifiers) {
  const violations = []
  for (const [file, contents] of sources) {
    if (!mayImportPlanner(file, contents)) {
      continue
    }
    for (const specifier of specifiersFor(file, contents)) {
      const target = sourceImportPath(file, specifier.replaceAll('\\', '/'))
        ?.replace(/\.[cm]?[jt]sx?$/, '')
        .replace(/\/$/, '')
      const reason = target ? plannerViolation(file, target) : null
      if (reason) {
        violations.push(`${file}: ${specifier}: ${reason}`)
      }
    }
  }
  return violations.sort()
}

export function main(root, sharedSources, specifiersFor = collectModuleSpecifiers) {
  const violations = assessPlannerBoundaryImports(
    sharedSources ?? collectProcessHostSources(root, mayImportPlanner),
    specifiersFor
  )
  if (violations.length > 0) {
    console.error(`[planner-boundary-imports]\n${violations.join('\n')}`)
    return 1
  }
  console.log('[planner-boundary-imports] ok')
  return 0
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  process.exitCode = main()
}
