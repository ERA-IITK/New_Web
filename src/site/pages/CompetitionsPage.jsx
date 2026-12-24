import { competitions } from '../data/competitions';
import { Arrow, PageHeader, PitchLines, Reveal } from '../components/motion';

const Competition = ({ item }) => (
  <section className={`${item.bg} relative overflow-hidden py-16 text-chalk sm:py-24`}>
    {item.bg === 'turf' && (
      <PitchLines align="xMaxYMid" className="absolute inset-0 h-full w-full text-chalk/15" />
    )}
    <div className="container-site relative grid gap-10 lg:grid-cols-[1.35fr_1fr] lg:gap-20">
      <Reveal>
        <p className={`label ${item.accent}`}>{item.full}</p>
        <h2 className="display mt-4 text-[clamp(3.6rem,11vw,9.5rem)]">{item.name}</h2>
        <p className="mt-6 max-w-xl text-lg leading-relaxed text-chalk/85">{item.about}</p>
        {item.link && (
          <a href={item.link} target="_blank" rel="noopener noreferrer" className="btn-volt mt-8">
            Official site <Arrow />
          </a>
        )}
      </Reveal>
      <Reveal delay={0.1} className="self-end">
        {item.image && (
          <img {...item.image} loading="lazy" className="mb-8 h-auto w-full border-2 border-chalk/40" />
        )}
        <dl className="border-t-2 border-chalk/40">
          {item.facts.map(([k, v]) => (
            <div key={k} className="border-b border-chalk/25 py-4">
              <dt className="label text-chalk/70">{k}</dt>
              <dd className="display mt-2 text-3xl leading-[0.95]">{v}</dd>
            </div>
          ))}
        </dl>
        {item.record && (
          <>
            <h3 className={`label mt-8 ${item.accent}`}>ERA so far</h3>
            <ul className="mt-2">
              {item.record.map((r) => (
                <li key={r.year + r.description} className="grid grid-cols-[4rem_1fr] gap-3 border-b border-chalk/25 py-3 text-sm leading-relaxed">
                  <span className="display text-2xl leading-none">{r.year}</span>
                  <span className="text-chalk/85">{r.description}</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </Reveal>
    </div>
  </section>
);

const CompetitionsPage = () => (
  <>
    <PageHeader kicker="Current and targeted" title="Where we compete">
      The competitions we are building for now, the ones we are aiming at next, and our work on robot learning.
    </PageHeader>
    {competitions.map((c) => (
      <Competition key={c.name} item={c} />
    ))}
  </>
);

export default CompetitionsPage;
