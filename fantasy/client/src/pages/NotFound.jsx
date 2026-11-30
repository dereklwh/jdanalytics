import { Button, EmptyState, PageShell } from '../components/ui'

export default function NotFound() {
  return (
    <PageShell>
      <EmptyState
        state="hockey-referee"
        title="Whistle. That page is offside."
        action={<Button variant="secondary" href="/">Go home</Button>}
      >
        It isn't on the ice. Head back to center and pick up the play.
      </EmptyState>
    </PageShell>
  )
}
