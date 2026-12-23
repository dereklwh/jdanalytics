import { ErrorState } from '../../components/ui'

// 503 means the analytics tables aren't filled yet, which retrying soon won't always fix.
export default function LoadFailure({ request }) {
  return (
    <ErrorState
      message={request.status === 503 ? 'These numbers aren’t ready yet. Check back soon.' : undefined}
      onRetry={request.retry}
    />
  )
}
