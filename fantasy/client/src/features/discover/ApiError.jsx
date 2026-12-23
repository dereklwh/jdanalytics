import { Button, EmptyState, ErrorState } from '../../components/ui'

// 503 means the analytics tables aren't filled yet, which is not the same as a failed request.
export default function ApiError({ status, onRetry, className }) {
  if (status !== 503) return <ErrorState onRetry={onRetry} className={className} />
  return (
    <EmptyState
      state="resting"
      role="status"
      title="Not tracked yet"
      action={<Button variant="secondary" onClick={onRetry}>Try again</Button>}
      className={className}
    >
      This data is not ready yet. I'll pick it up as soon as it lands.
    </EmptyState>
  )
}
