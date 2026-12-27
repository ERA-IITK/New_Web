import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { makeDb, addUser, as, rpc } from '../tools/demo/db.js';
import { search, similar } from '../src/recruit/questions.js';

let db, head, asha, ravi;
const ask = (who, p_question, p_task = null) => rpc(db, who, 'ask_question', { p_question, p_task });
const reply = (p_id, more = {}) => rpc(db, head, 'admin_answer_question', { p_id, p_answer: 'Yes, any version works.', ...more });
const shared = (who) => rpc(db, who, 'public_questions');
const mine = async (who) => (await rpc(db, who, 'portal_home')).questions;

after(() => db.close());
before(async () => {
  db = await makeDb();
  await db.query("insert into public.admins (email) values ('head@iitk.ac.in')");
  [head, asha, ravi] = [await addUser(db, 'head@iitk.ac.in'), await addUser(db, 'asha@iitk.ac.in'), await addUser(db, 'ravi@iitk.ac.in')];
  await rpc(db, head, 'save_profile', { p_full_name: 'Demo Head', p_roll_no: '210000', p_kaggle_username: '' });
  await rpc(db, ravi, 'save_profile', { p_full_name: 'Ravi Kumar', p_roll_no: '260102', p_kaggle_username: '' });
  await db.query('update public.tasks set is_published = (id = 1)');
});

test('questions: the table and helpers are closed, only admins answer', async () => {
  await assert.rejects(ask(asha, 'Which ROS version is fine?'), /name and roll number/);
  await rpc(db, asha, 'save_profile', { p_full_name: 'Asha Rao', p_roll_no: '260101', p_kaggle_username: '' });
  for (const role of ['anon', 'authenticated']) {
    await assert.rejects(as(db, asha, (tx) => tx.query('select * from public.questions'), role), /permission denied/);
    for (const f of ['shared_questions', 'require_open_portal', 'portal_home_open', 'admin_data_messages']) await assert.rejects(rpc(db, asha, f, {}, role), /permission denied/);
  }
  for (const [f, args] of [['public_questions', {}], ['ask_question', { p_question: 'A long enough question' }], ['admin_delete_question', { p_id: 1 }]]) {
    await assert.rejects(rpc(db, null, f, args, 'anon'), /permission denied/);
  }
  await assert.rejects(rpc(db, asha, 'admin_answer_question', { p_id: 1, p_answer: 'x' }), /Admins only/);
  await assert.rejects(rpc(db, asha, 'admin_delete_question', { p_id: 1 }), /Admins only/);
  await assert.rejects(rpc(db, asha, 'admin_data'), /Admins only/);
});

test('questions: private until shared, and never with a name', async () => {
  const id = await ask(asha, '  I am Asha from hall 6. Which ROS version is fine?  ', 1);
  assert.deepEqual([(await mine(asha))[0].question, (await mine(asha))[0].answer], ['I am Asha from hall 6. Which ROS version is fine?', null]);
  assert.deepEqual([await mine(ravi), await shared(ravi)], [[], []]);
  const before = (await rpc(db, ravi, 'portal_home')).questions_mark;

  await reply(id, { p_task: 1 });
  assert.equal((await mine(asha))[0].answer, 'Yes, any version works.');
  assert.deepEqual([await mine(ravi), await shared(ravi)], [[], []]);
  assert.equal((await rpc(db, ravi, 'portal_home')).questions_mark, before);

  await assert.rejects(reply(id, { p_public: true }), /shared question needs/);
  await reply(id, { p_public: true, p_shared_question: 'Which ROS version is fine?', p_task: 1 });
  const [q] = await shared(ravi);
  assert.deepEqual(Object.keys(q).sort(), ['answer', 'answered_at', 'id', 'is_pinned', 'question', 'task_id']);
  assert.equal(q.question, 'Which ROS version is fine?');
  assert.ok(!/asha|head|hall/i.test(JSON.stringify(await shared(ravi))));
  assert.notEqual((await rpc(db, ravi, 'portal_home')).questions_mark, before);
  assert.match((await mine(asha))[0].question, /hall 6/); // her own wording stays hers

  await reply(id, { p_task: 1 }); // private again
  assert.deepEqual(await shared(ravi), []);
  await rpc(db, head, 'admin_delete_question', { p_id: id });
  assert.deepEqual(await mine(asha), []);
  await assert.rejects(reply(id), /was deleted/);
});

test('questions: pinned first, and hidden together with their task', async () => {
  const [a, b, c] = [await ask(asha, 'First general question'), await ask(asha, 'Second general question'), await ask(ravi, 'A question on a task', 1)];
  await assert.rejects(ask(ravi, 'About a hidden task', 2), /not open/);
  for (const [id, p_task, p_pinned] of [[a, null, true], [b, null, false], [c, 1, false]]) await reply(id, { p_public: true, p_shared_question: `Shared question ${id}`, p_task, p_pinned });
  assert.deepEqual((await shared(asha)).map((q) => q.id), [a, c, b]);
  await db.query('update public.tasks set is_published = false where id = 1');
  assert.deepEqual((await shared(asha)).map((q) => q.id), [a, b]);
  await db.query('update public.tasks set is_published = true where id = 1');
});

test('questions: an answer signals open pages and says nothing, a new question is quiet', async () => {
  await db.query('delete from realtime.messages');
  const id = await ask(asha, 'Is the lab open on Sunday?');
  const sent = async () => (await db.query('select event, topic, payload, private from realtime.messages')).rows;
  assert.deepEqual(await sent(), []);
  await reply(id);
  assert.deepEqual(await sent(), [{ event: 'news', topic: 'portal', payload: {}, private: true }]);
});

test('questions: bad input, floods and a closed portal are refused', async () => {
  await assert.rejects(ask(ravi, ' short '), /10 to 1000/);
  await assert.rejects(ask(ravi, 'x'.repeat(1001)), /10 to 1000/);
  await assert.rejects(ask(ravi, null), /10 to 1000/);
  for (let i = 0; i < 10; i++) await ask(ravi, `Waiting question number ${i}`);
  await assert.rejects(ask(ravi, 'One question too many'), /10 questions waiting/);
  assert.equal((await rpc(db, head, 'admin_data')).questions.find((q) => q.user_id === ravi).by, 'Ravi Kumar');
  await db.query('update public.portal_settings set is_open = false where id');
  await assert.rejects(ask(asha, 'Asked while it is closed'), /not open yet/);
  await assert.rejects(shared(asha), /not open yet/);
  await assert.rejects(rpc(db, asha, 'portal_home'), /not open yet/);
  assert.ok((await shared(head)).length);
  await db.query('update public.portal_settings set is_open = true where id');
});

test('questions: search needs every word, similar ones need a real overlap', () => {
  const list = [
    { id: 1, question: 'Which ROS version should I use for the simulation?', answer: 'Any, we test on Humble.' },
    { id: 2, question: 'Can I work in a team?', answer: 'No, alone.' },
    { id: 3, question: 'Can I submit the CAD file after the deadline?', answer: 'No.' },
  ];
  assert.deepEqual(search(list, 'ros HUMBLE').map((q) => q.id), [1]);
  assert.deepEqual(search(list, '  ').length, 3);
  assert.deepEqual(similar(list, 'What ROS version do we use?').map((q) => q.id), [1]);
  assert.deepEqual(similar(list, 'can teams submit?').map((q) => q.id), []);
  assert.deepEqual(similar(list, 'deadlines for submitting CAD files').map((q) => q.id), [3]);
  assert.deepEqual(similar(list, 'Can I'), []);
});
