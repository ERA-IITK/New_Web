// Checks what the site needs from outside this repository, so we hear about a problem before visitors do.
// GitHub runs it every Monday (.github/workflows/health.yml). By hand: npm run health
import { setTimeout as wait } from 'node:timers/promises';

const site = 'https://era.sntiitk.co.in';
const domain = 'sntiitk.co.in';
const { VITE_SUPABASE_URL: url, VITE_SUPABASE_KEY: key, GITHUB_ACTIONS } = process.env;
const get = (address, options) => fetch(address, { signal: AbortSignal.timeout(20_000), ...options });

// Three tries, so a short network hiccup is not reported.
async function check(name, run, tries = 3) {
  try {
    console.log(`ok       ${name}: ${await run()}`);
  } catch (err) {
    if (tries > 1) return wait(5000).then(() => check(name, run, tries - 1));
    console.log(`${GITHUB_ACTIONS ? '::error::' : 'PROBLEM  '}${name}: ${err.message}`);
    process.exitCode = 1;
  }
}

let code = ''; // the live site's own code, which also lists the documents it links to
await check('Website', async () => {
  const res = await get(site);
  if (res.status === 403) return 'answers, but Cloudflare keeps robots like this one out';
  if (!res.ok) throw new Error(`answered with error ${res.status}`);
  const script = /src="(\/assets\/[^"]+\.js)"/.exec(await res.text())?.[1];
  const file = script && await get(site + script);
  if (!file?.ok) throw new Error('the page opens but its code is missing. Run the deploy again');
  code = await file.text();
  return 'up';
});

await check('Web address', async () => {
  const { events } = await (await get(`https://rdap.nixiregistry.in/rdap/domain/${domain}`)).json();
  const end = events.find((e) => e.eventAction === 'expiration').eventDate;
  const days = Math.floor((new Date(end) - Date.now()) / 86_400_000);
  if (days < 45) throw new Error(`${domain} runs out in ${days} days, on ${end.slice(0, 10)}. Ask the SnT council to renew it`);
  return `paid until ${end.slice(0, 10)}, ${days} days left`;
});

await check('Portal and contact form database', async () => {
  if (!url || !key) return 'skipped, VITE_SUPABASE_URL and VITE_SUPABASE_KEY are not set here';
  const headers = { apikey: key, 'content-type': 'application/json' };
  const res = await get(`${url}/rest/v1/rpc/portal_open`, { method: 'POST', headers, body: '{}' });
  if (!res.ok) throw new Error(`answered with error ${res.status}. If the project is paused, restore it on supabase.com`);
  return 'awake';
});

const documents = new Set(code.match(/https:\/\/(docs|drive)\.google\.com\/[^"'`\s\\]+/g));
await Promise.all([...documents].map((address) => check(address, async () => {
  const res = await get(address);
  if (!res.ok || new URL(res.url).hostname === 'accounts.google.com') {
    throw new Error('visitors cannot open it. Set its sharing to "Anyone with the link"');
  }
  return 'public';
})));
