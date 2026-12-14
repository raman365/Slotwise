import { Hammer } from 'lucide-react'
import { PageHeader } from '../components/layout/PageHeader'
import { Panel } from '../components/ui/Panel'
import { EmptyState } from '../components/ui/EmptyState'
import { ButtonLink } from '../components/ui/Button'

/** Temporary screen for routes that are wired up but not built yet. */
export function Placeholder({ title, subtitle, note }: { title: string; subtitle?: string; note: string }) {
  return (
    <>
      <PageHeader title={title} subtitle={subtitle} />
      <Panel>
        <EmptyState
          className="py-20"
          icon={<Hammer />}
          title="This screen is next on the build list"
          description={note}
          action={
            <ButtonLink to="/" variant="secondary" size="sm">
              Back to the dashboard
            </ButtonLink>
          }
        />
      </Panel>
    </>
  )
}
