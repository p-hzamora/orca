import { ChartGantt, type LucideProps } from 'lucide-react'

/** The Planner's mark wherever it appears (Tasks header, workspace cards); used nowhere else in Orca. */
export function PlannerIcon(props: LucideProps): React.JSX.Element {
  return <ChartGantt aria-hidden {...props} />
}
