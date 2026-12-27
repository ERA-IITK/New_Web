# Recruitment portal

Lives at `/recruit/`. Recruits and admins use the same address; admins get an extra **Admin** tab.

## Try it now

```
npm install
npm run dev        # open http://localhost:5173/recruit/
npm test           # database rules and Kaggle sync
```

Without keys, `npm run dev` runs the real database rules on demo data. Any username works with any password or any six digits. `head` is an admin.

## Go live (about 30 minutes, free)

1. **Create a project** at supabase.com. Pick the Mumbai region.
2. **Database.** In the SQL editor run every file in `supabase/migrations/`, oldest first, then `supabase/seed.sql`, then make yourself admin:
   `insert into public.admins (email) values ('YOUR_ID@iitk.ac.in');`
3. **Email.** Supabase's own sender only reaches your project members, so recruits get nothing until you do this.
   - Authentication > Emails > SMTP: use a Gmail account with an [app password](https://myaccount.google.com/apppasswords) (`smtp.gmail.com`, port 465), or Brevo (300 a day free).
   - Authentication > Rate limits: raise emails per hour from 30 to about 200.
   - Email templates: put `{{ .Token }}` in **both** *Confirm signup* and *Magic link*, for example `Your ERA code is {{ .Token }}`. Remove the link.
   - Email provider settings: OTP length 6, minimum password length 10, password requirements *Lowercase, uppercase letters, digits and symbols* (the portal's text says the same, in `src/recruit/strong.js`), *Secure password change* on. Leave *Require current password when updating* off, or people who forgot theirs cannot choose a new one.
   - SMTP settings: *Minimum interval per user* 300 seconds. This is the limit on codes for one person, and nobody can get around it.
   - Send yourself a code and check it is not in spam at iitk.ac.in.
4. **Kaggle sync.** Create an API token at kaggle.com/settings with an account that hosts or has joined the competition, then:
   ```
   npx supabase login
   npx supabase link --project-ref YOUR-REF
   npx supabase secrets set KAGGLE_API_TOKEN=... CRON_SECRET=any-long-random-text
   npx supabase functions deploy kaggle-sync
   ```
   Fill in the two placeholders in `supabase/cron.sql` and run it in the SQL editor. Boards now copy every 10 minutes.
   (An older `kaggle.json` key works too: set `KAGGLE_USERNAME` and `KAGGLE_KEY` instead.)
5. **Website.** On GitHub, Settings > Secrets and variables > Actions > **Variables**: add `VITE_SUPABASE_URL` and `VITE_SUPABASE_KEY` (the publishable key). Merge to `main` to deploy.

## Set up an ML task

Host a free Community Competition on Kaggle. In Admin > Tasks choose *By a Kaggle competition*, paste its link, save, and press **Copy the board now**. Recruits link their Kaggle username on the task page. The task counts as done when that username is on the Kaggle board.

- The site keeps Kaggle's order, ranks and score text. After the competition closes it follows the final board.
- Rows are matched by Kaggle username. If Kaggle leaves usernames out of the download, the admin page says so and matching falls back to the team name.
- We cannot prove that a Kaggle username belongs to the person who typed it, only that no two recruits use the same one. Check the finalists.

## Announcements

Admin > News. Write a title and message, then **Post now** or pick a time under *Later*. Pinned ones stay at the top of the task page. Tick *sign-in page* to show one to people without an account. Open pages show it within about two seconds, as a card that slides in from the side, with an unread count. No refresh is needed. If the live connection is down, or more people are connected than the Supabase plan allows, pages still check every two minutes. *Bug bounty* and *Deadlines* fill in the text for you.

## Q&A

Recruits ask on the **Q&A** page, or from the link under a task's brief. Only that person and the admins see the question. Answer in Admin > Q&A and choose who sees it:

- **Only the person who asked.**
- **Every signed-in recruit, without the name.** You can reword the question first, to take out personal details or anything that gives away a solution. Switch back at any time.

Shared answers are grouped by task, with pinned ones on top and a search. While someone types, similar answers show up under the box. The person who asked gets a card at once when you answer. New questions reach an open admin page within a minute. One person can have 10 questions waiting. Nothing from Q&A shows on the sign-in page or outside the portal. To add a question of your own, ask it on the Q&A page and answer it.

## Signing in

People sign up with a code sent to their IITK email, then choose a password of at least 10 characters with a small letter, a capital letter, a number and a symbol. After that they use the password. **Forgot your password?** sends a code again. One person can get a code every 5 minutes.

- **Changing it:** Profile > Change your password. It always takes a code from their IITK email, for recruits and admins, and the database refuses the change without one from the last 15 minutes. So nobody can change it on a laptop left open. The same goes for changing one in the Supabase dashboard: use *Forgot your password?* instead.
- **Admins:** choose your password before recruitment opens. You can then get in even when no codes arrive.
- A password that someone sets before the address is confirmed is thrown away, so nobody can claim an address that is not theirs.
- Passwords are kept by Supabase, scrambled. The team cannot see them, and the nightly backup leaves them out. After restoring a backup into a new project, everyone uses *Forgot your password?* once.

**Turn on the check for bots.** Cloudflare Turnstile stops scripts from using up our emails or guessing passwords. Most people never notice it. Keep this order, or nobody can sign in:

1. At dash.cloudflare.com open Turnstile and add a widget: hostname `era.sntiitk.co.in`, mode *Managed*. Any free Cloudflare account will do. It shows a site key and a secret key.
2. On GitHub, Settings > Secrets and variables > Actions > **Variables**: add the **site key** as `VITE_TURNSTILE_KEY`. Then Actions > Build and Deploy > *Run workflow*.
3. When that has finished, in Supabase open Authentication > Bot and Abuse Protection, turn on CAPTCHA, choose Turnstile and paste the **secret key**. It goes nowhere else.
4. Sign out and in again to check.

If Turnstile ever breaks and nobody can sign in, turn CAPTCHA off in Supabase. It takes effect at once.

## Contact form

The form on the home page saves to Supabase. Read messages in Admin > Messages, answer by email, then mark them as answered. One address can send 5 an hour, and everyone together 100, so a spam script cannot fill the database.

It used to write to a Google Sheet. That code is still in `src/site/sections/Contact.jsx`, commented out. The two `VITE_SUPABASE_...` variables must be set on GitHub before deploying, or the form cannot send.

## Visitors

Admin > Visitors shows how many people opened the website today, since midnight in India, and on each of the last 30 days. A browser counts once a day, so a phone and a laptop are two visitors. Only the daily totals are saved, and this portal is not counted. The number is a guide: people who block scripts are missing, and a script could add fake visits. Whoever manages the domain sees more detail in Cloudflare, under Web Analytics.

## Backups

A small script in the team's Google account (eraiitk@gmail.com) saves everything to Google Drive every night between 3 and 4 am. It runs on Google's servers, so no computer has to be on. The Drive folder *ERA website backups* holds:

- `era-backup <date>.json`: all accounts, tasks, submissions, scores and messages. The newest 30 are kept.

If a run fails, Google emails that account. Open the folder now and then and check that the newest date is right. It holds personal details, so do not share it.

**Set it up once:**

1. Run `supabase/migrations/20261225200000_backup.sql`, then `npx supabase functions deploy backup`.
2. Signed in as eraiitk@gmail.com, open script.google.com and make a new project. In Project Settings tick *Show "appsscript.json"*. Paste in `tools/backup/Code.gs` and `tools/backup/appsscript.json`.
3. Run `setUp` and allow access. It can only see Drive files it made itself. The log shows a password.
4. In Supabase open Edge Functions > Secrets and add it as `BACKUP_PASSWORD`. It opens the backup and nothing else.
5. Run `backUp` and look in Drive.

To change the password, delete `PASSWORD` in the script's Project Settings and repeat steps 3 and 4. Submitted files use the same password.

**Put a backup back:** this replaces what is in the tables. Use a Supabase project that has all the migrations.

1. Download the `.json` file and run `node tools/backup/restore.js "era-backup 2027-01-05 03.12.json" > restore.sql`.
2. Run `restore.sql` in the SQL editor.

Submitted files stay in Drive and open again by themselves, as long as that project is also connected to Drive (see Submitted files).

## Submitted files

Files recruits hand in go from their browser straight to the Drive folder *ERA recruit submissions* in eraiitk@gmail.com, named `username - domain - file name`. Supabase only remembers which file belongs to whom. Open them from Admin > Review. Recruits open their own from the task's page. Both open in Drive, so files do not use up the 5 GB a month Supabase sends for free.

- **One file:** once a file has passed the checks, anyone who has its link can view it, without a Google account (many IITK addresses have none). The portal shows the link only to the person who handed it in and to admins, but whoever they pass it to can open it too.
- **The folder** stays closed to recruits. Share it with each reviewer's Google account as *Viewer*, and leave general access on *Restricted*. Never set the folder itself to *Anyone with the link*: that would show everyone's work.

- **This is the only copy.** Do not delete or edit anything in that folder during recruitment. Moving or renaming the folder is fine.
- The space is whatever that Google account has left.
- Before sending, the browser removes place, camera and date details from JPG and PNG files (the picture stays the same) and system files such as `__MACOSX` and `node_modules` from ZIPs (`src/recruit/clean.js`). Author details inside PDFs stay.
- The server looks inside every file and refuses one that is not what its name says, and ZIPs that are damaged, have a password, contain Windows programs or unpack to over 1 GB (`supabase/functions/files/check.js`). This is not a virus scan: open files from people you do not know with care.
- **Links** may only lead to Google Drive, Google Docs or GitHub, for example for files over 10 MB. The server opens each link like a stranger would and refuses one that is locked, private or wrong, with the steps to fix it. If Google or GitHub gives no clear answer, the link is accepted and Review says *Not checked*.
- A link stays under the recruit's control: they are told not to change, lock or delete it until the results are out, but the portal cannot stop them. Drive shows when a file was last modified, and GitHub lists every commit. Save a copy of anything that decides a result.
- If uploads stop working, recruits are told to paste a link instead. The reason is in Supabase > Edge Functions > files > Logs.

**Set it up once,** after the backup above:

1. Run `supabase/migrations/20261226100000_drive_uploads.sql` and `20261227220000_links.sql`, then `npx supabase functions deploy files`.
2. At script.google.com open the ERA backup project and paste in `tools/backup/Code.gs` and `tools/backup/appsscript.json` again.
3. Deploy > New deployment > type *Web app*. Execute as *Me*, access *Anyone*. Without the password it gives nothing away. Copy the web app address.
4. In Supabase open Edge Functions > Secrets and add the address as `DRIVE_URL`.
5. Hand in a small file and open it in a private window. If Drive asks for access, the reason is in Supabase > Edge Functions > files > Logs.

After changing `doPost` or `uploadFolder` in the script: Deploy > Manage deployments > edit > *New version*. The address stays the same.

## Bug bounty

1. Push the code to a public repo first. Recruits test on their own copy, not the live site.
2. Admin > Bugs > Bounty settings: set the start time, tick *Show it to recruits*, save. They see a countdown, and the report form opens by itself.
3. Press **Announce it**, check the text, post.
4. Check reports in Admin > Bugs: accept, accept as small, mark as duplicate, or do not accept. Then check the fix, if there is one.

- A report earns 5 in the first 12 hours. A fix earns 5 at any time, for whoever fixes it. Small slips earn 1. All of this, and the 30-point cap, is in the settings. Changing points also changes what was already earned.
- Security reports are visible only to admins and the reporter, and always earn points.
- Bounty points join the overall leaderboard once a person's mandatory tasks are done and scored. If you set an end time, reviewed work handed in after it does not count. For the Kaggle task, set the competition itself to close by then.
- `npm run dev` must run without `.env.local` to be the demo copy.

## Rules worth knowing

- **Leaderboard** opens when every task marked mandatory and live is done. A reviewed task is done when submitted, until a reviewer sends it back. Adding a mandatory task later locks it again. Admins always see it.
- **Overall points** are review scores plus Kaggle points: first place earns the task's full points, last place earns a share of 1/teams. The formula is in `leaderboard()` in the migration.
- One task per domain, 20 attempts per task, 40 files per person, 10 MB per file.

## Where things are stored

| What | Where |
| --- | --- |
| Accounts, tasks, submissions, scores, feedback, Kaggle copy, contact messages, questions and answers, daily visitor totals | Supabase Postgres |
| PDF, ZIP and image files | Google Drive of eraiitk@gmail.com, folder *ERA recruit submissions* |
| Code and large CAD | Links to GitHub, Drive or Onshape |
| Predictions | Kaggle |

The free plan holds 500 MB of database, makes no backups of its own (see Backups), and pauses a project after a week without activity. Open the dashboard before recruitment starts and download the CSV when it ends.

## Code

`src/recruit/` screens, `backend.js` is the only file that talks to Supabase. `supabase/` database and sync. `tools/ascii/convert.py` rebuilds the art, `src/recruit/ascii.js` draws the moving scenes. `tools/demo/` is the local demo and never ships.

## Opening recruitment

The portal starts closed: only admins can sign in, and nobody else can create an account.

1. Admin > Recruits > **Open the portal**. It takes effect at once; the same button closes it again.
2. In `src/site/data/links.js` set `showJoin` to `true` and deploy, so the Join links appear in the menu and footer.
