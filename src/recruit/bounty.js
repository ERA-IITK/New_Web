// What the bug bounty says about itself. The page, the task list and the announcement share it.
import { useEffect, useState } from 'react';

export const SAFETY = [
  'Look for bugs in the demo copy on your own computer, not on the live site.',
  'Do not open other people\'s data, overload the site or send spam.',
  'Report security bugs only through the private option on the report form, never in a public GitHub issue or pull request.',
];

const longDate = new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' });
export const startText = (b) => longDate.format(new Date(b.starts_at));

export const rulesOf = (b) => [
  `Report a bug in the first ${b.report_hours} hours: +${b.report_points}`,
  `Fix a bug, yours or someone else's, at any time${b.ends_at ? ` until ${longDate.format(new Date(b.ends_at))}` : ''}: +${b.fix_points}`,
  `Security bugs always earn +${b.report_points} for the report`,
  `Small text and visual slips: +${b.minor_points}`,
  `The first clear report of a bug wins. Up to ${b.cap} points each`,
  'Points count once your mandatory tasks are done and scored',
];

const list = (items) => items.map((i) => `- ${i}`).join('\n');
export const announcementFor = (b) => ({
  title: `Bug bounty starts ${b.starts_at ? startText(b) : '(set a start time)'}`,
  body: `Find bugs in the recruitment portal and earn points. Open the Bug bounty page to report them.\n\n${list(rulesOf(b))}\n\nSafety rules:\n\n${list(SAFETY)}`,
});

const span = (ms) => {
  const m = Math.max(1, Math.round(ms / 60000)), d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60);
  return d ? `${d} d ${h} h` : h ? `${h} h ${m % 60} min` : `${m} min`;
};

/** Where the bounty is right now. Ticks, so the page changes over by itself. */
export function useBounty(b) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 15000); return () => clearInterval(id); }, []);
  if (!b) return null;
  const start = +new Date(b.starts_at), reportEnd = start + b.report_hours * 3600e3, end = b.ends_at ? +new Date(b.ends_at) : Infinity;
  if (now < start) return { open: false, text: `Starts ${startText(b)}, in ${span(start - now)}` };
  if (now >= end) return { open: false, text: 'The bug bounty is over' };
  if (now < Math.min(reportEnd, end)) return { open: true, text: `Reports earn points for another ${span(Math.min(reportEnd, end) - now)}` };
  return { open: true, late: true, text: `Fixes and security bugs still earn points${end < Infinity ? ` for another ${span(end - now)}` : ''}` };
}
