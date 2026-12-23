import { useApi } from '../../hooks/useApi'
import { useUrlState } from '../../hooks/useUrlState'

// The API has no season list. A games floor nobody reaches names the latest season without sending a roster.
const LATEST = '/leaders?group=G&min_gp=200'

// `season` is null for the latest one. `suffix` carries the choice into links.
export function useSeasons() {
  const { params, patch } = useUrlState()
  const latest = useApi(LATEST).data?.season_id ?? null
  const season = /^\d{8}$/.test(params.get('season')) ? Number(params.get('season')) : null
  const choose = (value) => patch({ season: value === latest ? '' : value, page: '' }, { push: true })
  return { season, latest, choose, suffix: season ? `?season=${season}` : '' }
}
