import type { Translate } from '@/i18n/use-translate'

/** The words for a `stepProblems` key; the part after `#` names what the problem is about. */
export function problemText(problem: string, t: Translate): string {
  const [key, detail = ''] = problem.split('#')
  const value0 = detail
  switch (key.replace('planner.steps.problem.', '')) {
    case 'id':
      return t(
        'planner.steps.problem.id',
        'ID: lowercase letters, digits and dashes, starting with a letter'
      )
    case 'description':
      return t('planner.steps.problem.description', 'Description is required')
    case 'prompt':
      return t('planner.steps.problem.prompt', 'Prompt is required')
    case 'placeholders':
      return t(
        'planner.steps.problem.placeholders',
        'Prompt is fixed text: no double-brace placeholders'
      )
    case 'inputs':
      return t(
        'planner.steps.problem.inputs',
        'Inputs: {{value0}} must be lowercase_with_underscores',
        { value0 }
      )
    case 'outputs':
      return t(
        'planner.steps.problem.outputs',
        'Outputs: {{value0}} must be lowercase_with_underscores',
        { value0 }
      )
    case 'both':
      return t('planner.steps.problem.both', '{{value0}} cannot be both input and output', {
        value0
      })
    case 'doneWhen':
      return t('planner.steps.problem.doneWhen', 'A task needs at least one “done when” check')
    case 'profileKind':
      return t('planner.steps.problem.profileKind', 'Only tasks have a profile')
    case 'readOnly':
      return t(
        'planner.steps.problem.readOnly',
        'A {{value0}} step changes no files: clear “May change”',
        { value0 }
      )
    case 'optional':
      return t(
        'planner.steps.problem.optional',
        'Optional {{value0}}: give a name and what to do with it',
        { value0 }
      )
    case 'optionalDup':
      return t(
        'planner.steps.problem.optionalDup',
        '{{value0}} is both required and optional: keep one',
        { value0 }
      )
    case 'rolePair':
      return t(
        'planner.steps.problem.rolePair',
        'Role and variant go together: give both or neither'
      )
    case 'roleFormat':
      return t(
        'planner.steps.problem.roleFormat',
        'Role: lowercase letters, digits and dashes, starting with a letter'
      )
    case 'variantFormat':
      return t(
        'planner.steps.problem.variantFormat',
        'Variant: lowercase letters, digits and dashes, starting with a letter'
      )
    case 'param':
      return t('planner.steps.problem.param', 'Parameter {{value0}}: lowercase_with_underscores', {
        value0: detail || '(unnamed)'
      })
    default:
      return problem
  }
}
