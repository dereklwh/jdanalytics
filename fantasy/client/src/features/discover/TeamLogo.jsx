import { useTheme } from '../../theme/ThemeProvider'
import { getTeamLogoUrl } from '../../utils/teamColors'
import { cx } from '../../components/ui/cx'

export default function TeamLogo({ abbr, className = 'size-6' }) {
  const { resolved } = useTheme()
  if (!abbr) return null
  return <img src={getTeamLogoUrl(abbr, resolved)} alt="" loading="lazy" className={cx('shrink-0', className)} />
}
