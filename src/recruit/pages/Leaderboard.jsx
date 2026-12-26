import React from 'react';
import { rpc } from '../backend';
import { kaggleUrl, useCached, usePortal, when } from '../lib';
import { Art, Problem } from '../ui';
import Film from '../Film';
import robot from '../art/robomaster-small.txt?raw';

export default function Leaderboard({ task: id }) {
  const { tasks, unlocked, me } = usePortal();
  if (!unlocked && !me.is_admin) return <><Locked left={tasks.filter((t) => t.is_mandatory && !t.done)} /><Film name="loser" /></>;
  const task = tasks.find((t) => t.id === id);
  return (
    <main className="page">
      <h1>Leaderboard</h1>
      <nav className="tabs" aria-label="Boards">
        <a href="#/leaderboard" aria-current={!task ? 'page' : undefined}>Overall</a>
        {tasks.map((t) => <a key={t.id} href={`#/leaderboard/${t.id}`} aria-current={t === task ? 'page' : undefined}>{t.domain}</a>)}
      </nav>
      <Board key={id} task={task} tasks={tasks} />
      <Film name="loser" />
    </main>
  );
}

function Board({ task, tasks }) {
  const { data, error } = useCached(`era:board:${task?.id ?? 'all'}`, () => rpc('leaderboard', { p_task: task?.id ?? null }));
  const kaggle = task?.kind === 'kaggle';
  const rows = data?.rows;
  const mine = rows?.find((r) => r.me);
  const bugs = !task && rows?.some((r) => Number(r.bugs));
  return (
    <>
      <p className="board-note">
        {kaggle && <>Same order, ranks and scores as <a href={kaggleUrl(task.kaggle_slug)} target="_blank" rel="noreferrer">the Kaggle board</a>. {data?.synced_at && `Copied ${when(data.synced_at)}.`}</>}
        {task && !kaggle && 'Scores given by reviewers. Work that is still being reviewed is not shown.'}
        {!task && <>Points from every task added up. {tasks.some((t) => t.kind === 'kaggle') && 'On Kaggle tasks, first place gets full points and each place below gets evenly less.'}{bugs && ' Bug bounty points are included.'}</>}
        {mine && <b> You are number {mine.rank}.</b>}
      </p>
      <Problem>{error}</Problem>
      {rows?.length === 0 && <p>No scores yet.</p>}
      {rows?.length > 0 && (
        <table className="board">
          <thead><tr><th scope="col">Rank</th><th scope="col">Name</th>{!task && <th scope="col">Tasks</th>}{bugs && <th scope="col">Bugs</th>}<th scope="col">{kaggle ? 'Score' : 'Points'}</th></tr></thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} data-me={r.me || undefined}>
                <td>{r.rank}</td>
                <td>{r.name}{r.me && ' (you)'}{kaggle && r.linked && r.team !== r.name && <small>{r.team}</small>}</td>
                {!task && <td>{r.tasks}</td>}{bugs && <td>{Number(r.bugs) ? `+${Number(r.bugs)}` : ''}</td>}
                <td>{r.score}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}

function Locked({ left }) {
  return (
    <main className="locked">
      <Art text={robot} label="A RoboMaster robot standing guard" />
      <div>
        <h1>The leaderboard is locked</h1>
        <p>It opens when you finish {left.length === 1 ? 'this mandatory task' : `these ${left.length} mandatory tasks`}:</p>
        <ul>{left.map((t) => <li key={t.id}><a href={`#/task/${t.id}`}>{t.title}</a> <span>{t.domain}</span></li>)}</ul>
      </div>
    </main>
  );
}
