export type Alumni = {
  id: string
  name: string
  role: string
  graduation_year: string | null
  linkedin_url: string | null
  current_company: string | null
  industry: string | null
  photo_url?: string | null
  order_index?: number | null
  created_at?: string
}

export type FeaturedReport = {
  id: string
  title: string
  description: string
  image_url?: string | null
  pdf_url: string | null
  authors: string | null
  display_order: number
  created_at?: string
}

export type AlumniCompany = {
  id: string
  name: string
  logo_url: string
  website_url: string | null
  created_at: string
}

export type Partner = {
  id: string
  name: string
  logo_url: string
  website_url: string | null
  description: string | null
  type: 'sponsor' | 'partner'
  order_index: number | null
  click_count: number
  created_at: string
  is_hidden: boolean
}

export type PartnerDocument = {
  id: string
  partner_id: string
  name: string
  file_url: string
  preview_count: number
  created_at: string
}

export type Resource = {
  id: string
  title: string
  description: string | null
  url: string
  category: string
  subcategory: string | null
  subcategory_order: number | null
  is_folder: boolean
  order_index: number | null
  created_at: string
  /** Tags of the years of study Getting started shows it to (lib/getting-started.ts); null = none. */
  audience?: string[] | null
}

export type UpcomingEvent = {
  id: string
  date: string
  title: string
  description: string | null
  status: 'open' | 'coming_soon' | 'completed'
  action_type: 'form' | 'link' | null
  action_link: string | null
  registration_field: 'motivation' | 'panelists' | null
  display_order: number | null
  created_at: string
  ticket_price_cents?: number | null  // non-member price; if set and > 0, event has a paid ticket
  member_price_cents?: number | null  // active-member price; null = same as ticket_price_cents
  location?: string | null
  start_time?: string | null
  end_time?: string | null
  slug?: string | null
  capacity?: number | null            // null = unlimited
  members_only?: boolean              // only verified active members can register
  allowed_years?: string[] | null     // reserved to these years of study (e.g. 'bachelor_2'); null/empty = everyone
  audience?: string[] | null          // reserved to these groups (lib/event-audience.ts); null/empty = everyone
  audience_mode?: 'exclusive' | 'priority' | null
  audience_open_at?: string | null    // priority only: from then on, everyone
}

// Result of the public RPC get_event_availability()
export type EventAvailability = {
  event_id: string
  capacity: number | null
  taken: number
  sold_out: boolean
}

export type EventRegistration = {
  id: string
  event_id: string
  nome: string
  cognome: string
  email: string
  telefono: string | null
  anno_di_studio: string
  motivazione: string
  questions_for_panelists: string | null
  created_at: string
}

export type Review = {
  id: string
  type: 'alumni' | 'events'
  author_name: string
  author_role?: string | null
  content: string
  rating?: number | null
  visible: boolean
  created_at: string
}

export type MediaItem = {
  type: 'image' | 'video'
  url: string
  caption?: string
}

export type FeaturedGalleryItem = {
  id: string
  title: string
  description: string
  authors: string | null
  media: MediaItem[]
  display_order: number
  created_at?: string
}

