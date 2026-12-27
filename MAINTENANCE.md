# Keeping the ERA website working

The live site is a set of finished files, so it keeps working when packages get old. These are the things that can
really stop it:

| What | When | What to do |
|---|---|---|
| Web address `sntiitk.co.in` | **runs out 23 March 2027** | Whoever manages it for the SnT council has to renew it. If it lapses, the site is gone. Ask them to switch on auto-renew. |
| Supabase (recruitment portal, contact form) | after 7 days without use | The free plan pauses unused projects and emails the project owner first. Press Restore on supabase.com. The Kaggle job that runs every 10 minutes counts as use, so leave it on. |
| Instagram posts on the home page (Elfsight) | after 200 views in a month | Free plan limit. The posts come back the next month. |
| Google Docs on the Learning page, Drive links | when the owner's account closes | Keep them owned by era@iitk.ac.in and shared with "Anyone with the link". |
| Node 26, which builds the site | supported until April 2029 | Write the next even number in `.nvmrc`. |

## Every Monday, by itself

The **Health check** (Actions tab on GitHub) tests all of the above except the Instagram posts and Node. If something is
wrong it fails and GitHub sends an email. GitHub switches scheduled jobs off after 60 days without a commit; press
**Enable workflow** there to start it again. By hand: `npm run health`.

## Every night, by itself

A Google script saves the recruitment data to Google Drive. See "Backups" in `RECRUITMENT.md`. If the Google account
eraiitk@gmail.com is closed or changes its password, check that new files still arrive.

## Once a month

GitHub (Dependabot) opens a pull request with package updates, and the **Check** workflow tests it.

- Green tick: get the branch, run `npm install && npm run build && npm run preview`, click through the site, then merge.
  Merging puts it live.
- Red cross: leave it. Nothing on the live site changes until you merge.

If an update went live and something looks wrong, revert it on GitHub (the Revert button on the pull request).

## Once a year

Take the big updates one at a time: the first number of a version changes, for example React 19 to 20. Read that
package's upgrade guide first. React Router brings one out every June.

## Browsers

The site supports phones and computers updated since March 2022 (Chrome 99, Safari 15.4, Firefox 97). Tailwind 4 needs
at least that. The list is in `vite.config.js`.

## The old site

Its code is kept as a backup in `src/App.jsx`, `src/components`, `src/hoc`, `src/index.css`, `src/styles.js` and
`backup/`. It is not part of the live site. The packages it needed are listed at the end of `package.json`.

## Outside addresses

Each built page has a list of the addresses it may load from and send to (`tools/csp.js`); the browser blocks the rest. A new embed, script or picture from another website stays blank until its address is added there. The Instagram feed runs in a sandbox (`public/instagram.html`), because its script belongs to another company and must not reach the portal's sign-in.
