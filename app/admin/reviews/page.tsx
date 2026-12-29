import { createClient } from '@/lib/supabase-server'
import type { Review } from '@/lib/types'
import AdminNavbar from '../components/AdminNavbar'
import ReviewsAdminSection from '../components/ReviewsAdminSection'

/** Site · Reviews. "Events reviews" that are visible appear on Join Us. */
export default async function AdminReviewsPage() {
  const supabase = await createClient()
  const { data } = await supabase.from('reviews').select('*').order('created_at', { ascending: false })
  return (
    <>
      <AdminNavbar />
      <ReviewsAdminSection initialReviews={(data ?? []) as Review[]} />
    </>
  )
}
