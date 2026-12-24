import { Link } from 'react-router-dom';
import { competitions } from '../data/competitions';
import { Arrow, Reveal, SectionHeading } from '../components/motion';

// Home page: one line per competition with our latest step. The details are on /competitions.
const Competitions = () => (
  <section id="competitions" className="tech py-24 text-chalk sm:py-32">
    <div className="container-site">
      <div className="mb-14 flex flex-col justify-between gap-8 lg:flex-row lg:items-end">
        <SectionHeading num="03" kicker="Current and targeted" title="Where we compete" className="flex-1" />
        <Reveal delay={0.2}>
          <Link to="/competitions" className="btn-volt shrink-0">
            All competitions <Arrow />
          </Link>
        </Reveal>
      </div>
      <ul className="border-t-2 border-chalk/40">
        {competitions.map((c) => {
          const latest = c.record?.at(-1);
          return (
            <Reveal as="li" key={c.name} y={20} className="grid gap-x-10 gap-y-3 border-b border-chalk/25 py-7 md:grid-cols-[1fr_1.2fr] md:items-center">
              <div>
                <h3 className="display text-5xl sm:text-6xl">{c.name}</h3>
                <p className={`label mt-2 ${c.accent}`}>{c.full}</p>
              </div>
              <p className="max-w-xl leading-relaxed text-chalk/85">{latest ? `${latest.year}: ${latest.description}` : c.about}</p>
            </Reveal>
          );
        })}
      </ul>
    </div>
  </section>
);

export default Competitions;
