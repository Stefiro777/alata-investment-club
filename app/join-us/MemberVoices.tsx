import type { Review } from '@/lib/types'

/**
 * What guests said about the club, in their words (reviews of type "events",
 * managed in Board > Site > Reviews). The texts are in Italian. Every review has
 * the same row, author beside quote; paragraph breaks are not shown, so a long
 * and a short one read alike.
 */
export default function MemberVoices({ reviews }: { reviews: Review[] }) {
  if (reviews.length === 0) return null
  return (
    <section aria-labelledby="voices" className="bg-pine py-[clamp(72px,9vw,110px)] text-ivory">
      <div className="rd-gutter">
        <h2 id="voices" className="rd-display text-[clamp(48px,5.4vw,64px)] italic leading-[1.12]">From our guests</h2>
        <div className="mt-12">
          {reviews.map(r => (
            <figure key={r.id} className="grid gap-6 border-t border-ivory/40 py-10 last:pb-0 md:grid-cols-[minmax(0,400px)_minmax(0,644px)] md:justify-between md:gap-10">
              <figcaption>
                <span className="rd-display block text-[32px] leading-[1.12]">{r.author_name}</span>
                {r.author_role && <span className="rd-eyebrow mt-3 block text-[11px] text-ivory/70">{r.author_role}</span>}
              </figcaption>
              <blockquote lang="it" className="rd-italic text-[clamp(21px,2vw,26px)] leading-[1.45] text-ivory/90">
                {r.content.trim()}
              </blockquote>
            </figure>
          ))}
        </div>
      </div>
    </section>
  )
}
