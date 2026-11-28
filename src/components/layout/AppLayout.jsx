import { useState } from 'react'
import { Outlet } from 'react-router-dom'
import Sidebar from './Sidebar.jsx'
import Topbar from './Topbar.jsx'
import Toaster from '../notifications/Toaster.jsx'
import { NotificationsProvider } from '../../context/NotificationsContext.jsx'

export default function AppLayout() {
  const [open, setOpen] = useState(false)
  return (
    <NotificationsProvider>
      <div className="min-h-full">
        <Sidebar open={open} onClose={() => setOpen(false)} />
        <div className="lg:pl-64">
          <Topbar onMenu={() => setOpen(true)} />
          <main className="mx-auto max-w-6xl p-4 sm:p-6 lg:p-8">
            <Outlet />
          </main>
        </div>
        <Toaster />
      </div>
    </NotificationsProvider>
  )
}