import { NextRequest, NextResponse } from 'next/server'
import Stripe from 'stripe'
import { createClient as createSupabaseAdmin } from '@supabase/supabase-js'
import { sendOrderConfirmation, sendRegistrationConfirmation } from '@/lib/confirmation-emails'
import { seatsByEvent } from '@/lib/event-capacity'
import { normalizePhone, PHONE_ERROR } from '@/lib/phone'
import { resolveDiscount } from '@/lib/discount-codes'
import { recordMerchOrder } from '@/lib/merch-orders'
import { getMemberFromAuthHeader } from '@/lib/career-session'
import { isMembershipActive } from '@/lib/membership'
import { getMemberAccess, MEMBERS_ONLY_ERROR } from '@/lib/members-only'
import { checkStock, decrementMerchStock, type StockCheckProduct } from '@/lib/merch-stock'
import { isMerchPagePublished } from '@/lib/merch-visibility'
import { isEventPast, TICKET_PAST_ERROR } from '@/lib/event-past'
import { isYearAllowed, yearRestrictedError } from '@/lib/event-years'
import { audienceProblem, isAudienceRestricted, type AudienceFields } from '@/lib/event-audience'
import {
  reserveSeats, releaseReservations, attachReservationsToSession, type SeatReservation,
} from '@/lib/event-seats'

// Stripe requires a Checkout Session to live at least 30 minutes; 32 leaves
// margin for the round trip between the hold and the session creation.
const SEAT_HOLD_MINUTES = 32

const stripe   = new Stripe(process.env.STRIPE_SECRET_KEY!)
const supabaseAdmin = createSupabaseAdmin(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)
const BASE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://alatainvestmentclub.com'

export type UnifiedLineItem = {
  type:          'merch' | 'ticket'
  referenceId:   string
  name:          string
  priceCents:    number
  quantity:      number
  variantColor?: string
  size?:         string
  eventDate?:    string
  eventLocation?: string
}

export type ShippingAddress = {
  firstName:    string
  lastName:     string
  email:        string
  addressLine1: string
  addressLine2?: string
  city:         string
  postalCode:   string
  country:      string
}

type EventRegistrationPayload = {
  eventId:               string
  firstName:             string
  lastName:              string
  email:                 string
  telefono:              string
  annoStudio:            string
  motivation?:           string
  questionsForPanelists?: string
}

function safeJson(obj: unknown): string {
  const str = JSON.stringify(obj)
  if (str.length <= 500) return str
  if (Array.isArray(obj)) {
    return JSON.stringify((obj as unknown[]).map((item: unknown) => {
      const i = item as Record<string, unknown>
      return {
        type:        i.type,
        referenceId: i.referenceId ?? i.eventId ?? i.productId,
        name:        (i.name as string)?.slice(0, 50),
        priceCents:  i.priceCents,
        eventId:     i.eventId,
      }
    }))
  }
  return str.slice(0, 500)
}

function safeEventRegs(regs: EventRegistrationPayload[]): string {
  const build = (name: number, email: number, anno: number, free: number, tel = 20) =>
    JSON.stringify(regs.map(r => ({
      eventId:               r.eventId,
      firstName:             r.firstName?.slice(0, name),
      lastName:              r.lastName?.slice(0, name),
      email:                 r.email?.slice(0, email),
      telefono:              r.telefono?.slice(0, tel),
      annoStudio:            r.annoStudio?.slice(0, anno),
      motivation:            r.motivation?.slice(0, free),
      questionsForPanelists: r.questionsForPanelists?.slice(0, free),
    })))

  let str = build(50, 200, 50, 100)
  if (str.length <= 500) return str

  // Multiple registrations (or long free-text answers) pushed the array past
  // Stripe's 500-char metadata limit — shrink every field further first,
  // same idea as safeJson's fallback.
  str = build(30, 100, 30, 30)
  if (str.length <= 500) return str

  // Still too long: drop the least essential registrations (from the end)
  // rather than let Stripe reject session creation outright. Each remaining
  // entry is already bounded by the slice caps above, so this always
  // converges to valid JSON under the limit.
  const parsed = JSON.parse(str) as Record<string, unknown>[]
  while (parsed.length > 1 && JSON.stringify(parsed).length > 500) parsed.pop()
  return JSON.stringify(parsed)
}

export async function POST(req: NextRequest) {
  const {
    items, customerName, customerEmail, shippingAddress, eventRegistrations,
    shippingZone, shippingCents, discountCode,
  } = await req.json() as {
    items:               UnifiedLineItem[]
    customerName:        string
    customerEmail:       string
    shippingAddress:     ShippingAddress | null
    eventRegistrations?: EventRegistrationPayload[]
    shippingZone?:       string | null
    shippingCents?:      number
    discountCode?:       string | null
  }

  if (!items?.length)   return NextResponse.json({ error: 'Cart is empty' },   { status: 400 })
  if (!customerEmail)   return NextResponse.json({ error: 'Email required' },   { status: 400 })

  // Every event registration needs a valid phone number (normalised here).
  for (const r of eventRegistrations ?? []) {
    const phone = normalizePhone(r.telefono)
    if (!phone) return NextResponse.json({ error: PHONE_ERROR }, { status: 400 })
    r.telefono = phone
  }

  // ── Determine active membership from the verified session token — never
  // trust a client-asserted "isMember" flag. Same pattern as career/book.
  const authHeader = req.headers.get('authorization')
  const headerMember = await getMemberFromAuthHeader(supabaseAdmin, authHeader)
  let isActiveMember = isMembershipActive(headerMember)

  // ── Recompute every item's real price server-side — the client-submitted
  // priceCents is only ever used as a cart-display hint, never trusted here.
  const ticketEventIds  = [...new Set(items.filter(i => i.type === 'ticket').map(i => i.referenceId))]
  const merchProductIds = [...new Set(items.filter(i => i.type === 'merch' || !i.type).map(i => i.referenceId))]

  const [{ data: eventsData, error: eventsErr }, { data: productsData, error: productsErr }] = await Promise.all([
    ticketEventIds.length
      ? supabaseAdmin.from('upcoming_events').select('id, ticket_price_cents, member_price_cents, capacity, members_only, date, status').in('id', ticketEventIds)
      : Promise.resolve({ data: [] as { id: string; ticket_price_cents: number | null; member_price_cents: number | null; capacity: number | null; members_only: boolean | null; date: string | null; status: string | null }[], error: null }),
    merchProductIds.length
      ? supabaseAdmin.from('products').select('id, name, price_cents, visible').in('id', merchProductIds)
      : Promise.resolve({ data: [] as { id: string; name: string; price_cents: number; visible: boolean | null }[], error: null }),
  ])

  if (eventsErr)   return NextResponse.json({ error: 'Failed to verify event prices' },   { status: 500 })
  if (productsErr) return NextResponse.json({ error: 'Failed to verify product prices' }, { status: 500 })

  const eventMap   = new Map((eventsData ?? []).map(e => [e.id, e]))

  // Tickets for events that already took place are never sold, whatever the cart says.
  const pastEvent = (eventsData ?? []).find(e => isEventPast(e.date, e.status))
  if (pastEvent) {
    return NextResponse.json({ error: TICKET_PAST_ERROR, code: 'event_past', eventId: pastEvent.id }, { status: 410 })
  }

  // ── Members-only events: verified server-side (cookie session or bearer token),
  // so hiding the button in the UI is never the only protection.
  // ── Events reserved to some years of study: every registration must declare an allowed year.
  // ── Events reserved to a group (Finance, Engineering…): only the person's own ticket.
  // Read with * so a column not migrated yet just means no restriction; a failed read blocks.
  if (ticketEventIds.length) {
    const { data: ruleRows, error: rulesErr } = await supabaseAdmin.from('upcoming_events').select('*').in('id', ticketEventIds)
    if (rulesErr) return NextResponse.json({ error: 'Failed to verify the events' }, { status: 500 })
    const rows = (ruleRows ?? []) as ({ id: string; allowed_years?: string[] | null } & AudienceFields)[]
    for (const row of rows) {
      const bad = (eventRegistrations ?? []).find(r => r.eventId === row.id && !isYearAllowed(row.allowed_years, r.annoStudio))
      if (bad) return NextResponse.json({ error: yearRestrictedError(row.allowed_years), code: 'year_restricted', eventId: row.id }, { status: 403 })
    }
    const restricted = rows.filter(row => isAudienceRestricted(row))
    if (restricted.length) {
      const viewer = headerMember
        ? { authenticated: true, active: isActiveMember, role: headerMember.role, email: headerMember.email }
        : await getMemberAccess()
      for (const row of restricted) {
        const emails = (eventRegistrations ?? []).filter(r => r.eventId === row.id).map(r => r.email)
        const seats = items.filter(i => i.type === 'ticket' && i.referenceId === row.id).reduce((n, i) => n + (i.quantity ?? 1), 0)
        const problem = audienceProblem(row, viewer, emails, seats)
        if (problem) return NextResponse.json({ ...problem, eventId: row.id }, { status: viewer.authenticated ? 403 : 401 })
      }
    }
  }

  const membersOnlyEvent = (eventsData ?? []).find(e => e.members_only)
  if (membersOnlyEvent && !isActiveMember) {
    const access = await getMemberAccess()
    if (!access.active) {
      return NextResponse.json(
        { error: MEMBERS_ONLY_ERROR, code: 'members_only', eventId: membersOnlyEvent.id },
        { status: access.authenticated ? 403 : 401 },
      )
    }
    isActiveMember = true
  }
  const productMap = new Map((productsData ?? []).map(p => [p.id, p]))

  const items_: UnifiedLineItem[] = []
  for (const item of items) {
    if (item.type === 'ticket') {
      const ev = eventMap.get(item.referenceId)
      if (!ev) return NextResponse.json({ error: `Event not found: ${item.referenceId}` }, { status: 400 })
      const realPriceCents = (isActiveMember && ev.member_price_cents !== null)
        ? ev.member_price_cents
        : (ev.ticket_price_cents ?? 0)
      items_.push({ ...item, priceCents: realPriceCents })
    } else {
      const product = productMap.get(item.referenceId)
      if (!product) return NextResponse.json({ error: `Product not found: ${item.referenceId}`, code: 'product_unavailable' }, { status: 400 })
      // A product hidden after it went into someone's cart (the cart lives in localStorage).
      if (product.visible === false) {
        return NextResponse.json({
          error: `"${product.name}" is no longer available. Please remove it from your cart and try again.`,
          code: 'product_unavailable',
          productId: product.id,
        }, { status: 400 })
      }
      items_.push({ ...item, priceCents: product.price_cents ?? 0 })
    }
  }

  // ── Merch stock: never sell more than what is available (sold-out products,
  // and the whole cart summed per product / colour / size).
  const merchRequests = items
    .filter(i => i.type === 'merch' || !i.type)
    .map(i => ({ productId: i.referenceId, variantColor: i.variantColor ?? null, size: i.size ?? null, quantity: i.quantity ?? 1 }))
  if (merchRequests.length > 0) {
    const { data: stockData, error: stockErr } = await supabaseAdmin
      .from('products')
      .select('id, name, stock, size_stock, product_variants (id, color, stock)')
      .in('id', merchProductIds)
    // 42703 = stock columns not migrated yet: behave as unlimited.
    if (stockErr && stockErr.code !== '42703') {
      return NextResponse.json({ error: 'Failed to verify stock' }, { status: 500 })
    }
    if (!stockErr) {
      const stockError = checkStock((stockData ?? []) as unknown as StockCheckProduct[], merchRequests)
      if (stockError) return NextResponse.json({ error: stockError, code: 'out_of_stock' }, { status: 409 })
    }
  }

  if (merchProductIds.length > 0 && !(await isMerchPagePublished(supabaseAdmin))) {
    return NextResponse.json({
      error: 'The merch shop is currently closed. Please remove the merch items from your cart.',
      code: 'merch_unavailable',
    }, { status: 400 })
  }

  const actualShippingCents = shippingCents ?? 0
  const itemsTotal = items_.reduce((sum, i) => sum + (i.priceCents * (i.quantity ?? 1)), 0)

  // ── Discount: the client-submitted discountCents is never trusted. The code
  // is validated again here (members-only included) and the amount recomputed
  // from the server-side prices, so the preview endpoint can't be bypassed.
  let actualDiscountCents = 0
  let appliedDiscountCode: string | null = null
  if (discountCode?.trim()) {
    const discount = await resolveDiscount(discountCode, itemsTotal, authHeader)
    if (!discount.ok) {
      return NextResponse.json(
        { error: discount.error, code: 'discount_invalid', reason: discount.denial },
        { status: discount.status },
      )
    }
    actualDiscountCents = discount.discountCents
    appliedDiscountCode = discount.code
  }

  // Fully free orders are completed entirely server-side (registrations,
  // order records and confirmation emails) — the client only redirects.
  const grandTotal = itemsTotal + actualShippingCents - actualDiscountCents

  // ── Seats: hold them atomically BEFORE anything is charged or inserted.
  // Only events with a capacity need a hold. For a paid cart the hold lasts as
  // long as the Checkout Session (SEAT_HOLD_MINUTES, Stripe's minimum is 30);
  // for a free cart it only covers the inserts below.
  const ticketLines = items_.filter(i => i.type === 'ticket')
  const seatRequests = seatsByEvent(ticketLines, eventRegistrations)
    .filter(r => eventMap.get(r.eventId)?.capacity != null)
  let reservations: SeatReservation[] = []
  if (seatRequests.length > 0) {
    const reserved = await reserveSeats(supabaseAdmin, seatRequests, grandTotal === 0 ? 5 : SEAT_HOLD_MINUTES)
    if (!reserved.ok) {
      if (reserved.reason === 'event_full') {
        const name = ticketLines.find(t => t.referenceId === reserved.eventId)?.name ?? 'This event'
        return NextResponse.json({ error: `Sorry, "${name}" is sold out.`, code: 'event_full', eventId: reserved.eventId }, { status: 409 })
      }
      console.error('Seat reservation failed:', reserved.message)
      return NextResponse.json({ error: 'Could not reserve your seats. Please try again.' }, { status: 500 })
    }
    reservations = reserved.reservations
  }
  const reservationIds = reservations.map(r => r.id)

  if (grandTotal === 0) {
    // 1. Event registrations
    if (eventRegistrations?.length) {
      for (const r of eventRegistrations) {
        const { error } = await supabaseAdmin.from('event_registrations').insert({
          event_id:                r.eventId,
          nome:                    r.firstName,
          cognome:                 r.lastName,
          email:                   r.email,
          telefono:                r.telefono,
          anno_di_studio:          r.annoStudio,
          motivazione:             r.motivation ?? null,
          questions_for_panelists: r.questionsForPanelists ?? null,
        })
        if (error) {
          console.error('Free order: registration insert failed:', error)
          await releaseReservations(supabaseAdmin, reservationIds)
          return NextResponse.json({ error: 'Registration failed' }, { status: 500 })
        }
      }
    }

    // The registrations now count on their own: drop the temporary hold.
    await releaseReservations(supabaseAdmin, reservationIds)

    // CRM: event contacts (with phone) in crm_customers — never blocks the order
    for (const r of eventRegistrations ?? []) {
      const title = ticketLines.find(t => t.referenceId === r.eventId)?.name ?? ''
      const { error: crmError } = await supabaseAdmin.from('crm_customers').insert({
        name: `${r.firstName} ${r.lastName}`.trim(), email: r.email, phone: r.telefono,
        type: 'event', reference: title.slice(0, 255), amount: 0,
        purchased_at: new Date().toISOString(),
      })
      if (crmError) console.error('crm_customers insert failed:', crmError.message)
    }

    // 2. Merch order records + CRM
    const freeMerch = items_.filter(i => i.type === 'merch' || !i.type)
    // A single id groups all rows of this order; UUID avoids the collisions
    // that `free_${Date.now()}` allowed under concurrent checkouts.
    const freeOrderId = `free_${crypto.randomUUID()}`
    if (freeMerch.length > 0 && customerEmail) {
      try {
        await supabaseAdmin.from('crm_customers').upsert({
          name:         customerName,
          email:        customerEmail,
          type:         'merch',
          reference:    freeMerch.map(i => i.name).join(', ').slice(0, 255),
          amount:       0,
          purchased_at: new Date().toISOString(),
        }, { onConflict: 'email' })
        await decrementMerchStock(supabaseAdmin, freeOrderId, freeMerch)
        // One order with every line (record_merch_order), keyed by the generated free order id.
        await recordMerchOrder(supabaseAdmin, {
          stripe_session_id:        freeOrderId,
          customer_name:            customerName,
          customer_email:           customerEmail,
          shipping_address:         shippingAddress ?? null,
          phone:                    null,
          price_cents:              0,
          shipping_zone:            shippingZone ?? null,
          shipping_cents:           actualShippingCents,
          discount_code:            appliedDiscountCode,
          discount_cents:           actualDiscountCents,
          stripe_payment_intent_id: null,
          upsell_items:             null,
          reconstructed:            false,
          items: freeMerch.map(item => ({
            product_id:       item.referenceId ?? null,
            product_name:     item.name,
            variant_color:    item.variantColor ?? null,
            size:             item.size ?? null,
            quantity:         item.quantity ?? 1,
            unit_price_cents: item.priceCents,
          })),
        })
      } catch (e) {
        console.error('Failed to record free merch order:', e)
      }
    }

    // 3. Confirmation emails (failures logged, never block the order)
    const ticketItemsFree = items_.filter(i => i.type === 'ticket')
    if (eventRegistrations?.length && eventRegistrations[0].email) {
      await sendRegistrationConfirmation({
        customerEmail: eventRegistrations[0].email,
        customerName:  `${eventRegistrations[0].firstName} ${eventRegistrations[0].lastName}`.trim(),
        events: eventRegistrations.map(r => {
          const ticket = ticketItemsFree.find(t => t.referenceId === r.eventId)
          return {
            name:      ticket?.name ?? 'Event',
            eventDate: ticket?.eventDate ?? null,
            location:  ticket?.eventLocation ?? null,
          }
        }),
      })
    }
    if (freeMerch.length > 0 && customerEmail) {
      await sendOrderConfirmation({
        customerEmail,
        customerName,
        items: freeMerch.map(i => ({
          name:         i.name,
          variantColor: i.variantColor ?? null,
          size:         i.size ?? null,
          quantity:     i.quantity ?? 1,
          priceCents:   0,
        })),
        totalCents:      0,
        shippingCents:   0,
        shippingAddress: shippingAddress ?? null,
      })
    }

    return NextResponse.json({ free: true })
  }

  const merchItems  = items_.filter(i => i.type === 'merch')
  const ticketItems = items_.filter(i => i.type === 'ticket')

  const productNames = items_
    .map(i => {
      if (i.type === 'merch') {
        return `${i.name}${i.variantColor ? ` (${i.variantColor}` : ''}${i.size ? `/${i.size})` : i.variantColor ? ')' : ''}`
      }
      return i.name
    })
    .join(', ')

  // FIX 1 — exclude free items from Stripe line items
  const lineItems: Stripe.Checkout.SessionCreateParams.LineItem[] = items_
    .filter(i => i.priceCents > 0)
    .map(i => ({
      price_data: {
        currency: 'eur',
        product_data: {
          name: i.type === 'merch' && i.variantColor
            ? `${i.name} — ${i.variantColor}${i.size ? ` / ${i.size}` : ''}`
            : i.name,
        },
        unit_amount: i.priceCents,
      },
      quantity: i.quantity ?? 1,
    }))

  // Add shipping as a line item
  if (actualShippingCents > 0) {
    lineItems.push({
      price_data: {
        currency: 'eur',
        product_data: { name: `Shipping — ${shippingZone ?? 'Standard'}` },
        unit_amount: actualShippingCents,
      },
      quantity: 1,
    })
  }

  // Create Stripe coupon for discount
  let couponId: string | undefined
  if (actualDiscountCents > 0 && appliedDiscountCode) {
    try {
      const coupon = await stripe.coupons.create({
        amount_off: actualDiscountCents,
        currency:   'eur',
        duration:   'once',
        name:       appliedDiscountCode,
      })
      couponId = coupon.id
    } catch (e) {
      console.error('Failed to create Stripe coupon:', e)
    }
  }

  const sessionParams: Stripe.Checkout.SessionCreateParams = {
    mode:           'payment',
    customer_email: customerEmail,
    line_items:     lineItems,
    success_url: `${BASE_URL}/checkout/success?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url:  `${BASE_URL}/checkout`,
    metadata: {
      type:           'unified',
      product_names:  productNames.slice(0, 500),
      customerName:   customerName.slice(0, 200),
      customerEmail:  customerEmail.slice(0, 200),
      shippingAddress: shippingAddress ? JSON.stringify(shippingAddress).slice(0, 500) : '',
      shippingZone:   shippingZone ?? '',
      shippingCents:  String(actualShippingCents),
      discountCode:   appliedDiscountCode ?? '',
      discountCents:  String(actualDiscountCents),
      // FIX 2 — safe serialization to avoid truncated JSON
      merchItems:         safeJson(merchItems.map(i => ({
        referenceId: i.referenceId, name: i.name, priceCents: i.priceCents,
        quantity: i.quantity, variantColor: i.variantColor ?? null, size: i.size ?? null,
      }))),
      ticketItems:        safeJson(ticketItems.map(i => ({
        referenceId: i.referenceId, name: i.name,
        eventDate: i.eventDate ?? null, eventLocation: i.eventLocation ?? null,
      }))),
      eventRegistrations: eventRegistrations ? safeEventRegs(eventRegistrations) : '',
    },
  }

  if (couponId) {
    sessionParams.discounts = [{ coupon: couponId }]
  }

  // The session expires exactly when the earliest seat hold does, so nobody can
  // pay for a seat that is no longer held. (checkout.session.expired releases it.)
  if (reservations.length > 0) {
    const earliest = Math.min(...reservations.map(r => Date.parse(r.expiresAt)))
    sessionParams.expires_at = Math.floor(earliest / 1000)
  }

  // FIX 3 — wrap session creation in try/catch
  try {
    const session = await stripe.checkout.sessions.create(sessionParams)
    await attachReservationsToSession(supabaseAdmin, reservationIds, session.id)
    return NextResponse.json({ url: session.url })
  } catch (err) {
    console.error('Stripe session creation failed:', err)
    await releaseReservations(supabaseAdmin, reservationIds)
    return NextResponse.json({ error: 'Failed to create checkout session' }, { status: 500 })
  }
}
