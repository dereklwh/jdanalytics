import { useState } from 'react'
import { Link } from 'react-router-dom'
import { FiLink } from 'react-icons/fi'
import { Avatar, Button, Chip, Scout, SegmentedControl } from '../../components/ui'
import { useTheme } from '../../theme/ThemeProvider'
import { formatMetric, seasonLabel } from '../../utils/format'
import { getTeamLogoUrl } from '../../utils/teamColors'

function keyLine(profile) {
  const { totals, games_played: gp, metrics } = profile
  const show = (v) => v ?? '-'
  if (profile.is_goalie) {
    const savePct = metrics.find((m) => m.id === 'save_pct')?.value
    return [['GP', gp], ['W-L-OT', `${show(totals.wins)}-${show(totals.losses)}-${show(totals.ot_losses)}`], ['SV%', formatMetric(savePct, 'sv3')], ['SO', show(totals.shutouts)]]
  }
  return [['GP', gp], ['G', show(totals.goals)], ['A', show(totals.assists)], ['PTS', show(totals.points)], ['+/-', show(totals.plus_minus)]]
}

export default function PlayerHeader({ profile, onSeason }) {
  const { player, seasons, season_id: season } = profile
  const { resolved } = useTheme()
  const others = [...new Set(profile.games.map((g) => g.team_abbrev))].filter((t) => t && t !== player.team)
  const [copied, setCopied] = useState(false)
  const copy = () => navigator.clipboard.writeText(window.location.href).then(() => {
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  })

  return (
    <header>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
        <div className="flex min-w-0 flex-1 basis-72 items-center gap-4">
          <Avatar src={player.headshot} name={player.name} className="size-20 text-[24px] sm:size-28" />
          <div className="min-w-0">
            <h1 className="text-heading-1 text-ink sm:text-display-lg">{player.name}</h1>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <Chip>{player.position}</Chip>
              {player.team && (
                <Link to={`/teams/${player.team}`} className="rounded-sm">
                  <Chip className="hover:text-ink">
                    <img src={getTeamLogoUrl(player.team, resolved)} alt="" className="h-3.5 w-3.5" />
                    {player.team}
                  </Chip>
                </Link>
              )}
              {!profile.qualified && <Chip>Early</Chip>}
              {others.length > 0 && <span className="text-caption text-ink-muted">Also played for {others.join(', ')} in {seasonLabel(season)}</span>}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" href={`/compare?a=${player.id}${!seasons.length || season === seasons[0] ? '' : `&season=${season}`}`}>Compare</Button>
          <Button variant="ghost" size="sm" icon={<FiLink />} onClick={copy}>
            <span aria-live="polite">{copied ? 'Link copied' : 'Copy link'}</span>
          </Button>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-end justify-between gap-4 border-y border-border py-3">
        <dl className="flex flex-wrap gap-x-7 gap-y-2">
          {keyLine(profile).map(([label, value]) => (
            <div key={label}>
              <dt className="text-caption text-ink-muted">{label}</dt>
              <dd className="font-display text-heading-2 tabular-nums text-ink">{value}</dd>
            </div>
          ))}
        </dl>
        {seasons.length > 1 ? (
          <SegmentedControl
            label="Season"
            accent={false}
            options={[...seasons].reverse().map((s) => ({ value: s, label: seasonLabel(s) }))}
            value={season}
            onChange={onSeason}
          />
        ) : (
          <p className="text-label text-ink-muted">{seasonLabel(season)} regular season</p>
        )}
      </div>

      {profile.insight && (
        <p className="mt-3 flex items-center gap-3 text-body-lg text-ink">
          <Scout state="informing" height={40} title="" className="shrink-0" />
          <span><span className="font-semibold">Scout&apos;s eye:</span> {profile.insight}</span>
        </p>
      )}
    </header>
  )
}
