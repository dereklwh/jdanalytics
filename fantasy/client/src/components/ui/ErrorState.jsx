import Button from './Button'
import EmptyState from './EmptyState'

export default function ErrorState({ message = 'Lost sight of the data for a second.', onRetry, className }) {
  return (
    <EmptyState
      state="confused"
      role="alert"
      title={message}
      action={onRetry && <Button variant="secondary" onClick={onRetry}>Try again</Button>}
      className={className}
    />
  )
}
