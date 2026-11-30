import { Button, EmptyState, PageShell } from '../components/ui'

export default function NotFound() {
  return (
    <PageShell>
      <EmptyState
        state="confused"
        title="Lost the play"
        action={<Button variant="secondary" href="/">Go home</Button>}
      >
        This page isn't on the ice.
      </EmptyState>
    </PageShell>
  )
}
