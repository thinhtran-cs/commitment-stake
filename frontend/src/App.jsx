
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { DemoProvider } from './context/DemoContext'
import AppLayout from './components/AppLayout'
import ExplorePage from './pages/ExplorePage'
import EventDetailsPage from './pages/EventDetailsPage'
import MyTicketPage from './pages/MyTicketPage'
import OrganizerDashboardPage from './pages/OrganizerDashboardPage'
import RequireOrganizer from './components/RequireOrganizer'
import CheckInPage from './pages/CheckInPage'

export default function App() {
  return (
    <BrowserRouter>
      <DemoProvider>
        <Routes>
          <Route element={<AppLayout />}>
            <Route index element={<ExplorePage />} />

            <Route
              path="events/:eventId"
              element={<EventDetailsPage />}
            />

            <Route path="tickets" element={<MyTicketPage />} />

            <Route path="checkin" element={<CheckInPage />} />

            <Route
              path="organizer"
              element={
                <RequireOrganizer>
                  <OrganizerDashboardPage />
                </RequireOrganizer>
              }
            />

            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </DemoProvider>
    </BrowserRouter>
  )
}
