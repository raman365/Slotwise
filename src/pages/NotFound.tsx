import { Compass } from 'lucide-react'
import { PageHeader } from '../components/layout/PageHeader'
import { Panel } from '../components/ui/Panel'
import { EmptyState } from '../components/ui/EmptyState'
import { ButtonLink } from '../components/ui/Button'

export default function NotFoundPage() {
  return (
    <>
      <PageHeader title="Page not found" />
      <Panel>
        <EmptyState
          className="py-20"
          icon={<Compass />}
          title="There is no page at this address"
          description="The link may be out of date. Use the menu to find what you need."
          action={
            <ButtonLink to="/" variant="primary" size="sm">
              Go to the dashboard
            </ButtonLink>
          }
        />
      </Panel>
    </>
  )
}
