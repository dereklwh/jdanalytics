import { SectionHeader } from '../../components/ui'
import { ordinal } from '../../utils/format'

export default function Bio({ player }) {
  const draft = player.draft_year == null
    ? null
    : `${player.draft_year}, round ${player.draft_round ?? '-'}, ${ordinal(player.draft_overall_pick)} overall`
  const rows = [
    ['Born', player.birth_date],
    ['Birthplace', [player.birth_city, player.birth_country].filter(Boolean).join(', ')],
    ['Height', player.height_cm && `${player.height_cm} cm`],
    ['Weight', player.weight_kg && `${player.weight_kg} kg`],
    [player.position_group === 'G' ? 'Catches' : 'Shoots', player.shoots_catches],
    ['Draft', draft],
  ]
  if (rows.every(([, value]) => !value)) return null
  return (
    <section>
      <SectionHeader title="Bio" />
      <dl className="text-table">
        {rows.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-4 border-b border-border py-1.5">
            <dt className="text-ink-muted">{label}</dt>
            <dd className="text-right text-ink">{value || '-'}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
