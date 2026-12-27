// The notice that a newer portal is online.
import test from 'node:test';
import assert from 'node:assert/strict';
import { filesIn, watchFor } from '../src/recruit/updated.js';

const page = (js, css) => `<script type="module" crossorigin src="/assets/recruit-${js}.js"></script><link rel="modulepreload" href="/assets/moveToHttps-Ch7.js"><link rel="stylesheet" href="/assets/recruit-${css}.css">`;
const old = filesIn(page('AAA_1-x', 'BBB'));
const watch = (mine = old) => {
  const w = { html: page('AAA_1-x', 'BBB'), asked: 0, told: 0, clock: 0 };
  Object.assign(w, watchFor(mine, { now: () => w.clock, load: async () => { w.asked += 1; if (w.html === null) throw new Error('offline'); return w.html; } }));
  w.listen(() => { w.told += 1; });
  return w;
};

test('only a release that changes the portal counts, and it is told once', async () => {
  assert.equal(old, '/assets/recruit-AAA_1-x.js,/assets/recruit-BBB.css');
  const w = watch();
  for (const same of [w.html, null, '', '<h1>502 Bad Gateway</h1>']) { w.html = same; w.clock += 60000; await w.check(); assert.equal(w.newer(), false); }
  for (const html of [page('AAA_1-x', 'CCC'), page('DDD', 'BBB')]) {
    const v = watch();
    v.html = html;
    await v.check();
    assert.deepEqual([v.newer(), v.told], [true, 1]);
    v.clock += 1e6;
    await v.check(true);
    assert.deepEqual([v.asked, v.told], [1, 1]); // known, so it stops asking
  }
});

test('it asks at most once a minute, sooner after an error, and never without a built page', async () => {
  const w = watch();
  for (const [clock, soon, asked] of [[0, false, 1], [1000, true, 1], [5000, false, 1], [5000, true, 2], [6000, true, 2], [66000, false, 3]]) {
    w.clock = clock;
    await w.check(soon);
    assert.equal(w.asked, asked, `at ${clock}`);
  }
  const dev = watch('');
  await dev.check(true);
  assert.equal(dev.asked, 0);
});
