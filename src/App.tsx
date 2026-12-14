import { lazy, Suspense } from 'react'
import { HashRouter, Route, Routes } from 'react-router'
import { DataProvider } from './state/DataContext'
import { ToastProvider } from './state/Toasts'
import { AppShell } from './components/layout/AppShell'
import DashboardPage from './pages/Dashboard'
import { Placeholder } from './pages/Placeholder'

const CalendarPage = lazy(() => import('./pages/Calendar'))
const AppointmentsPage = lazy(() => import('./pages/Appointments'))
const PatientsPage = lazy(() => import('./pages/Patients'))
const NotFoundPage = lazy(() => import('./pages/NotFound'))
const PublicBookingPage = lazy(() => import('./pages/PublicBooking'))

export default function App() {
  return (
    <ToastProvider>
      <DataProvider>
        <HashRouter>
          <Routes>
            <Route
              path="/book"
              element={
                <Suspense fallback={null}>
                  <PublicBookingPage />
                </Suspense>
              }
            />
            <Route element={<AppShell />}>
              <Route index element={<DashboardPage />} />
              <Route path="calendar" element={<CalendarPage />} />
              <Route path="appointments" element={<AppointmentsPage />} />
              <Route
                path="appointments/new"
                element={<Placeholder title="Book an Appointment" note="The four-step booking wizard arrives in phase 4." />}
              />
              <Route path="patients/:patientId?" element={<PatientsPage />} />
              <Route path="staff" element={<Placeholder title="Staff" note="Staff hours and services arrive in phase 4." />} />
              <Route path="services" element={<Placeholder title="Services" note="Service setup arrives in phase 4." />} />
              <Route path="reports" element={<Placeholder title="Reports & Analytics" note="Reports arrive in phase 5." />} />
              <Route path="settings" element={<Placeholder title="Settings" note="Settings arrive in phase 5." />} />
              <Route path="*" element={<NotFoundPage />} />
            </Route>
          </Routes>
        </HashRouter>
      </DataProvider>
    </ToastProvider>
  )
}
