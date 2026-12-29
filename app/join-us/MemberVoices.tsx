import type { Review } from '@/lib/types'

/**
 * What guests said about the club, as they wrote it (reviews of type "events",
 * managed in Board > Site > Reviews). The texts are in Italian.
 */
export default function MemberVoices({ reviews }: { reviews: Review[] }) {
  if (reviews.length === 0) return null
  return (
    <section aria-labelledby="voices" className="bg-pine py-[clamp(72px,9vw,110px)] text-ivory">
      <div className="rd-gutter">
        <h2 id="voices" className="rd-display text-[clamp(48px,5.4vw,64px)] italic leading-[1.12]">From our guests</h2>
        <div className="mt-12 grid gap-14 md:grid-cols-2 md:gap-20">
          {reviews.map(r => (
            <figure key={r.id} className="flex flex-col border-t border-ivory/40 pt-6">
              <blockquote lang="it" className="rd-italic flex-1 whitespace-pre-line text-[clamp(21px,2vw,26px)] leading-[1.45] text-ivory/90">
                {r.content.trim()}
              </blockquote>
              <figcaption className="mt-8">
                <span className="rd-display block text-[28px] leading-[1.12]">{r.author_name}</span>
                {r.author_role && <span className="rd-eyebrow mt-2 block text-[11px] text-ivory/70">{r.author_role}</span>}
              </figcaption>
            </figure>
          ))}
        </div>
      </div>
    </section>
  )
}
