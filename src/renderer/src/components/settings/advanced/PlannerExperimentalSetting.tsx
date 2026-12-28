import type { GlobalSettings } from '../../../../../shared/settings/global-settings-types'
import { useTranslate } from '@/i18n/use-translate'
import { Label } from '../../ui/label'
import { Switch } from '../../ui/switch'
import { SearchableSetting } from '../section-layout/SearchableSetting'
import { getExperimentalSearchEntry } from './experimental-search'

export function PlannerExperimentalSetting({
  settings,
  updateSettings
}: {
  settings: GlobalSettings
  updateSettings: (updates: Partial<GlobalSettings>) => void | Promise<void>
}): React.JSX.Element {
  const { title, description, keywords } = getExperimentalSearchEntry(useTranslate()).planner

  return (
    <SearchableSetting
      title={title}
      description={description}
      keywords={keywords}
      className="space-y-3 py-3"
      id="experimental-planner"
    >
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 shrink space-y-0.5">
          <Label>{title}</Label>
          <p className="text-xs text-muted-foreground">{description}</p>
        </div>
        <Switch
          aria-label={title}
          checked={settings.experimentalPlanner === true}
          onCheckedChange={(checked) => updateSettings({ experimentalPlanner: checked })}
        />
      </div>
    </SearchableSetting>
  )
}
