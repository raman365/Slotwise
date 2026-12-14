import { useSearchParams } from 'react-router'
import { PageHeader } from '../components/layout/PageHeader'
import { BookingWizard } from '../components/booking/BookingWizard'
import { fromParam } from '../lib/ranges'

/**
 * Admin booking. Accepts ?service=, ?staff=, ?date=yyyy-MM-dd, ?time=HH:mm and
 * ?patient= so other screens can start a booking part filled in.
 */
export default function BookAppointmentPage() {
  const [params] = useSearchParams()
  const time = params.get('time')
  const prefill = {
    serviceId: params.get('service') ?? undefined,
    staffId: params.get('staff') ?? undefined,
    date: fromParam(params.get('date')) ?? undefined,
    time: time && /^\d{2}:\d{2}$/.test(time) ? time : undefined,
    patientId: params.get('patient') ?? undefined,
  }
  return (
    <>
      <PageHeader title="Book an Appointment" subtitle="Four quick steps. Only genuinely free times are offered." />
      <BookingWizard key={params.toString()} mode="admin" prefill={prefill} />
    </>
  )
}
