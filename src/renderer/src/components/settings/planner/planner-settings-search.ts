import { createLocalizedCatalog } from '@/i18n/localized-catalog'
import { translate } from '@/i18n/i18n'
import { searchKeywords } from '../search/settings-search-keywords'

export const getPlannerSettingsSearchEntries = createLocalizedCatalog(() => [
  {
    title: translate('planner.settings.folder', 'Plan folder'),
    description: translate(
      'planner.settings.folderDescription',
      'Every plan is kept here. Changing it moves and deletes nothing.'
    ),
    keywords: searchKeywords([
      ['settings.experimental.planner.keyword', 'planner'],
      ['settings.experimental.planner.plan', 'plan']
    ])
  },
  {
    title: translate('planner.import.title', 'Import plans'),
    description: translate(
      'planner.settings.importDescription',
      'Copy the plans of an older project folder into this one.'
    ),
    keywords: searchKeywords([['settings.experimental.planner.keyword', 'planner']])
  }
])
