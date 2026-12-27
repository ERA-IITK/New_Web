import { makeDb, addUser, rpc, typeCode } from './db.js';

// Invented people, only for the local demo.
const PEOPLE = ['Asha Rao', 'Kabir Mehta', 'Nila Das', 'Tenzin Dorje', 'Farah Khan', 'Ishaan Pillai', 'Riya Sen', 'Omkar Patil'];
const COMP = 'era-ball-detection';
const teams = []; // the pretend Kaggle competition
let nextId = 5000;
const enter = (username, name, score) => teams.push({ team_id: nextId++, team_name: name, members: [username], score, submitted_at: new Date().toISOString() });

export async function login(db, email, withCode = false) {
  const { rows } = await db.query('select id from auth.users where email = $1', [email]);
  const id = rows[0]?.id ?? await addUser(db, email);
  if (withCode) await typeCode(db, id);
  return id;
}

/** Stands in for Supabase saving a password. The demo never sees the text. */
export const choosePassword = (db, id) => db.query('update auth.users set email_confirmed_at = now(), encrypted_password = gen_random_uuid()::text where id = $1', [id]);

const store = async (db, id) => {
  const rows = [...teams].sort((a, b) => b.score - a.score).map((t, i) => ({ ...t, rank: i + 1 }));
  await rpc(db, null, 'kaggle_store', { p_task: id, p_slug: COMP, p_rows: rows, p_error: null }, 'service_role');
  return rows.length;
};

/** Stands in for the edge function: anyone who linked a username "submits" when they press Check now. */
export async function demoSync(db, taskId) {
  const { rows } = await db.query('select kaggle_username as u from public.profiles where kaggle_username is not null');
  for (const { u } of rows) if (!teams.some((t) => t.members.includes(u))) enter(u, u, (0.6 + Math.random() * 0.3).toFixed(5));
  return { synced: [{ task_id: taskId, teams: await store(db, taskId), message: null }] };
}

export async function seedDemo() {
  const db = await makeDb();
  await db.query("insert into public.admins (email) values ('head@iitk.ac.in')");
  const head = await addUser(db, 'head@iitk.ac.in');
  await rpc(db, head, 'save_profile', { p_full_name: 'Demo Head', p_roll_no: '210000', p_kaggle_username: '' });
  await db.query('update public.tasks set kaggle_slug = $1, is_published = true where id = 4', [COMP]);
  await db.query("update public.tasks set deadline = date_trunc('hour', now()) + interval '12 days'");
  enter('era_host', 'Organiser baseline', '0.81250');
  for (const [i, name] of PEOPLE.entries()) {
    const user = name.split(' ')[0].toLowerCase();
    const id = await addUser(db, `${user}@iitk.ac.in`);
    await rpc(db, id, 'save_profile', { p_full_name: name, p_roll_no: String(260101 + i * 37), p_kaggle_username: i < 6 ? `${user}_k` : '' });
    if (i < 6) enter(`${user}_k`, i % 2 ? name : `${user} robotics`, (0.9341 - i * 0.0317).toFixed(5));
    for (const t of [3, 1, 2].slice(0, i === 7 ? 0 : 1 + (i % 3))) {
      const link = `https://github.com/example/${user}-task-${t}`;
      if (i !== 2) await rpc(db, null, 'link_checked', { p_user: id, p_link: link }, 'service_role'); // one stays unchecked, to see how that looks
      await rpc(db, id, 'submit_task', { p_task: t, p_link: link, p_note: 'The README has the steps to run it and the plots.' });
    }
  }
  const { submissions } = await rpc(db, head, 'admin_data');
  for (const [i, s] of submissions.entries()) {
    if (i % 3 === 2 && i > 2) continue;
    await rpc(db, head, 'admin_review', { p_id: s.id, p_status: 'reviewed', p_score: 91 - i * 4, p_feedback: 'Clear write-up. The planner stalls when two opponents close the gap, so look at that next.' });
  }
  await store(db, 4);

  // A bounty that opened three hours ago, with a few reports in every state.
  await rpc(db, head, 'admin_save_bounty', { p: { is_published: true, starts_at: new Date(Date.now() - 3 * 3600e3).toISOString(), ends_at: null,
    report_hours: 12, report_points: 5, fix_points: 5, minor_points: 1, cap: 30, repo_url: 'https://github.com/ERA-IITK/New_Web' } });
  const who = async (n) => (await db.query('select id from public.profiles where email = $1', [`${n}@iitk.ac.in`])).rows[0].id;
  const report = async (n, p_title, p_steps, more = {}) => rpc(db, await who(n), 'report_bug', { p_area: 'website', p_title, p_steps, ...more });
  const one = await report('kabir', 'Search ignores roll numbers with spaces', 'Open Recruits as an admin and type a roll number with a space in the middle. Nobody is found.');
  const two = await report('asha', 'Gear picture stops on some phones', 'Open the task list on a phone, tap the first picture twice, then scroll. The gears stop turning.', { p_fix_link: 'https://github.com/example/pull/12' });
  await report('nila', 'Sample report about a private link', 'This is where the steps for a security report would be. Other recruits cannot see it.', { p_security: true });
  await rpc(db, head, 'admin_judge_bug', { p_id: one, p_status: 'accepted' });
  await rpc(db, head, 'admin_judge_bug', { p_id: two, p_status: 'accepted' });
  await rpc(db, null, 'send_contact', { p_name: 'Sample Sponsor', p_email: 'sponsor@example.com', p_organization: 'Company', p_message: 'We would like to support the team. Whom should we talk to?' }, 'anon');
  await rpc(db, head, 'admin_save_news', { p: { title: 'Welcome to ERA recruitment', body: 'Start with the two mandatory tasks. They open the leaderboard.\n\nQuestions? Ask us at the lab.', is_public: true, is_pinned: true } });
  // Questions in every state: shared, pinned, private and waiting.
  const ask = async (n, p_task, p_question, p_answer, more = {}) => {
    const id = await rpc(db, await who(n), 'ask_question', { p_question, p_task });
    if (p_answer) await rpc(db, head, 'admin_answer_question', { p_id: id, p_answer, p_task, p_shared_question: p_question, ...more });
  };
  await ask('kabir', null, 'Can first-year students apply?', 'Yes. Every year and every department is welcome.', { p_public: true, p_pinned: true });
  await ask('nila', null, 'Do I have to finish every task?', 'No. Only the mandatory ones.\n\n- They open the leaderboard.\n- Optional tasks add points.', { p_public: true });
  await ask('riya', 1, 'Can I use a CAD program other than the one in the brief?', 'Yes, as long as you also hand in a STEP file.', { p_public: true });
  await ask('farah', 3, 'Which ROS version should I use for the simulation?', 'Any version works. We test on Humble.', { p_public: true });
  await ask('asha', 1, 'I missed the lab visit because of a class. Can I come on another day?', 'Of course. Come any evening after six.');
  await ask('asha', null, 'Will there be an interview after the tasks?');
  await ask('tenzin', 3, 'My laptop has no graphics card. Is the simulation still possible?');
  await db.query('update auth.users set email_confirmed_at = now(), encrypted_password = gen_random_uuid()::text');
  // Invented visitor numbers, with two busy days.
  await db.query(`insert into public.visits (day, visitors)
    select (now() at time zone 'Asia/Kolkata')::date - i, 14 + (i * 37) % 23 + case i when 9 then 71 when 8 then 38 else 0 end from generate_series(0, 29) i`);
  return db;
}
