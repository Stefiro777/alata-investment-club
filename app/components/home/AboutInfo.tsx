import { orgInfo } from '@/lib/org-info'

/**
 * "About" block at the foot of the home: story, mission, vision and the
 * association's official details. Server-rendered, public, and every datum
 * comes from lib/org-info.ts.
 */
export default function AboutInfo() {
  const details: [string, string][] = [
    ['Legal name', orgInfo.legalName],
    ['Legal form', orgInfo.legalForm],
    ['Tax code (C.F.)', orgInfo.taxCode],
    ['RUNTS registration', orgInfo.runts],
    ['Registered office', orgInfo.registeredOffice],
    ...(orgInfo.operationalOffice ? [['Operational office', orgInfo.operationalOffice] as [string, string]] : []),
    ['Email', orgInfo.email],
  ]

  return (
    <section id="about-info" aria-labelledby="about-info-title" className="scroll-mt-8 bg-ivory text-night">
      <div className="rd-gutter py-[clamp(72px,9vw,112px)]">
        <h2 id="about-info-title" className="rd-display text-[clamp(44px,5.3vw,64px)]">
          About <em>Alata</em>
        </h2>

        <div className="mt-[clamp(36px,5vw,64px)] grid gap-x-16 gap-y-12 md:grid-cols-2">
          <div className="space-y-10">
            <div>
              <h3 className="rd-italic text-[28px]">Our story</h3>
              <p className="mt-3 max-w-[560px] text-[15px] leading-[1.75] text-earth-700">
                Alata Investment Club is a student-led association that brings economics and finance students closer
                to the professional world. From a group of students curious about markets, it has grown into a
                community that publishes research, hosts events with practitioners and supports its members&rsquo;
                careers.
              </p>
              {orgInfo.foundedYear ? (
                <p className="mt-3 text-[15px] leading-[1.75] text-earth-700">Founded in {orgInfo.foundedYear}.</p>
              ) : null}
            </div>
            <div>
              <h3 className="rd-italic text-[28px]">Mission</h3>
              <p className="mt-3 max-w-[560px] text-[15px] leading-[1.75] text-earth-700">
                To reduce the information gap between economics students and the worlds of finance and consulting,
                through hands-on financial training, research reports, company analyses, investment simulations, and
                academic and professional guidance.
              </p>
            </div>
            <div>
              <h3 className="rd-italic text-[28px]">Vision</h3>
              <p className="mt-3 max-w-[560px] text-[15px] leading-[1.75] text-earth-700">
                To become a national and international reference for students who want to build a career in finance
                and consulting, starting from Brescia.
              </p>
            </div>
          </div>

          <div>
            <h3 className="rd-italic text-[28px]">Organization details</h3>
            <dl className="mt-3 border-t border-night">
              {details.map(([label, value]) => (
                <div key={label} className="grid gap-1 border-b border-night/25 py-3 sm:grid-cols-[150px_minmax(0,1fr)] sm:gap-4">
                  <dt className="text-[12px] uppercase tracking-[0.14em] text-earth-500">{label}</dt>
                  <dd className="text-[15px] leading-[1.6] text-night">
                    {label === 'Email' ? (
                      <a href={`mailto:${value}`} className="underline underline-offset-4 hover:text-club">{value}</a>
                    ) : (
                      value
                    )}
                  </dd>
                </div>
              ))}
            </dl>

            <p className="mt-6 text-[15px] leading-[1.75] text-earth-700">
              {orgInfo.website} is the official website of {orgInfo.legalName}, a social promotion association
              registered in the RUNTS (Rep. n. {orgInfo.runtsNumber}, section APS).
            </p>

            <p className="mt-6 flex gap-6 text-[15px]">
              <a href={orgInfo.social.linkedin} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4 hover:text-club">LinkedIn</a>
              <a href={orgInfo.social.instagram} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4 hover:text-club">Instagram</a>
            </p>
          </div>
        </div>
      </div>
    </section>
  )
}
