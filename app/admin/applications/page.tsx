import AdminNavbar from '../components/AdminNavbar'
import ApplicationsClient from './ApplicationsClient'
import WaitlistPanel from './WaitlistPanel'

/** CRM · Applications (board ABc2): read, accept and invite, or decline. */
export default function AdminApplicationsPage() {
  return (
    <>
      <AdminNavbar />
      <ApplicationsClient />
      <WaitlistPanel />
    </>
  )
}
