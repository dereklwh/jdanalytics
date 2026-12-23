import { SegmentedControl } from '../../components/ui'
import { seasonLabel } from '../../utils/format'

// The same control as the player page's season switch.
export default function SeasonSwitch({ season, latest, onChoose }) {
  if (!latest) return null
  // The pipeline stores the latest season and the one before. A linked season is listed too, so it is never mislabelled.
  const ids = [...new Set([latest, latest - 10001, season ?? latest])].sort((a, b) => a - b)
  return (
    <SegmentedControl
      label="Season"
      accent={false}
      options={ids.map((id) => ({ value: id, label: seasonLabel(id) }))}
      value={season ?? latest}
      onChange={onChoose}
    />
  )
}
