import { PageShell } from '../components/ui'
import Leaderboard from '../features/discover/Leaderboard'

export default function Players() {
  return (
    <PageShell active="players">
      <Leaderboard />
    </PageShell>
  )
}
