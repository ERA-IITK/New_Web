import React, { useEffect, useState } from 'react';
import { rpc } from '../backend';
import { useCached } from '../lib';
import { Problem } from '../ui';

const SLOTS = 30; // days on the chart, today on the right
const format = (options) => { const f = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC', ...options }); return (day) => f.format(new Date(day)); };
const date = format(), longDate = format({ weekday: 'short' });
const number = (n) => n.toLocaleString('en-IN');
const word = (n) => (n === 1 ? 'visitor' : 'visitors');

export default function AdminVisits() {
  const { data: days, error, refresh } = useCached('era:visits', () => rpc('admin_visits'));
  useEffect(() => { // today's number keeps growing while this page is open
    const timer = setInterval(() => document.visibilityState === 'visible' && refresh(), 60000);
    return () => clearInterval(timer);
  }, [refresh]);
  if (!days) return error ? <Problem>{error}</Problem> : <div className="blank" aria-busy="true" />;
  const [today, yesterday] = [...days].reverse();
  return (
    <section className="visits">
      <Problem>{error}</Problem>
      <p className="tally"><b>{number(today?.visitors ?? 0)}</b> {word(today?.visitors)} today{yesterday && `, ${number(yesterday.visitors)} yesterday`}</p>
      {days.length > 1
        ? <><h2>Last {SLOTS} days</h2><Chart days={days} /></>
        : <p>{today ? 'Counting started today. The chart appears tomorrow.' : 'Nobody has been counted yet.'}</p>}
      {days.length > 1 && (
        <details>
          <summary>Show the numbers</summary>
          <table className="board">
            <thead><tr><th scope="col">Day</th><th scope="col">Visitors</th></tr></thead>
            <tbody>{[...days].reverse().map((d) => <tr key={d.day}><td>{date(d.day)}</td><td>{number(d.visitors)}</td></tr>)}</tbody>
          </table>
        </details>
      )}
      <p className="hint">
        {days.length > 1 && days.length < SLOTS && `Counting started on ${date(days[0].day)}. `}
        Each browser counts once a day, from midnight in India, so someone who uses a phone and a laptop counts twice.
        Only the totals are saved: no names, no IP addresses, no cookies. This portal itself is not counted.
      </p>
    </section>
  );
}

/** Round steps up to a number at or above the highest bar. */
function ticksFor(max) {
  const unit = 10 ** Math.floor(Math.log10(Math.max(1, max)));
  const step = [unit / 2, unit, unit * 2, unit * 5].find((s) => Number.isInteger(s) && max / s <= 4);
  return Array.from({ length: Math.max(1, Math.ceil(max / step)) + 1 }, (_, i) => i * step);
}

function Chart({ days }) {
  const [at, setAt] = useState(null); // the day being pointed at
  const last = days.length - 1;
  const first = SLOTS - days.length; // days before counting started stay empty
  const ticks = ticksFor(Math.max(...days.map((d) => d.visitors)));
  const height = (n) => `${(n / ticks[ticks.length - 1]) * 100}%`;
  const across = (i) => `${((i + 0.5) / SLOTS) * 100}%`;
  const move = (e) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!step) return;
    e.preventDefault();
    setAt(Math.min(last, Math.max(0, (at ?? last) + step)));
  };
  return (
    <div className="chart" role="group" tabIndex="0" aria-label="Visitors on each day. The left and right arrow keys go through the days."
      onKeyDown={move} onFocus={() => setAt((i) => i ?? last)} onBlur={() => setAt(null)}
      onPointerLeave={(e) => e.pointerType === 'mouse' && setAt(null)}>
      {ticks.map((t) => <div key={t} className="tick" style={{ bottom: height(t) }}><span>{number(t)}</span></div>)}
      <div className="bars">
        {days.map((d, i) => (
          <div key={d.day} style={{ gridColumn: first + i + 1 }} data-at={i === at ? '' : undefined} onPointerEnter={() => setAt(i)} onClick={() => setAt(i)}>
            {d.visitors > 0 && <i style={{ height: height(d.visitors) }} />}
          </div>
        ))}
      </div>
      {[1, 8, 15, 22, 29].map((i) => <small key={i} style={{ left: across(i) }}>{i === 29 ? 'Today' : date(Date.parse(days[last].day) - (29 - i) * 864e5)}</small>)}
      <p className="tip" role="status" style={at === null ? undefined : { left: `clamp(56px, ${across(first + at)}, 100% - 56px)`, bottom: height(days[at].visitors) }}>
        {at !== null && <><b>{number(days[at].visitors)}</b> {word(days[at].visitors)}<br />{longDate(days[at].day)}</>}
      </p>
    </div>
  );
}
