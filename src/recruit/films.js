import blockFilm from '../assets/film/one-block.mp4';
import blockPoster from '../assets/film/one-block.webp';
import capsFilm from '../assets/film/all-caps.mp4';
import capsPoster from '../assets/film/all-caps.webp';
import happenFilm from '../assets/film/let-it-happen.mp4';
import happenPoster from '../assets/film/let-it-happen.webp';
import loserFilm from '../assets/film/loser.mp4';
import loserPoster from '../assets/film/loser.webp';

// song: the YouTube video. start: the second of the song at which the film begins. length: seconds.
export const FILMS = {
  block: {
    file: blockFilm, poster: blockPoster, length: 27.6,
    song: '_e2zsZGYQ_g', start: 131.43, credit: 'The End of the World, Sienna Spiro',
    title: 'One block is enough',
    text: 'The world falls apart, and our robots stay. Starring five we really built: the RoboCup football robot, PHASR, Dexter 2.0, the RoboFest rescue robot and the excavator.',
  },
  caps: {
    file: capsFilm, poster: capsPoster, length: 28.6,
    song: 'gSJeHDlhYls', start: 4.5, credit: 'All Caps, Madvillain',
    title: 'Every lab needs a villain',
    text: 'Ours has five. One grabs, one sees everything, one digs, one climbs and one shoots.',
  },
  happen: {
    file: happenFilm, poster: happenPoster, length: 27.2,
    song: 'pFptt7Cargc', start: 180.64, credit: 'Let It Happen, Tame Impala',
    title: 'Test 97',
    text: 'Ninety-six tests end in the wall. The next one goes through it.',
  },
  loser: {
    file: loserFilm, poster: loserPoster, length: 30.9,
    song: 'MX7FSAnRPug', start: 0, credit: 'Loser, Tame Impala',
    title: 'Lost, again',
    text: 'Our football robot misses every shot. Then, one day, it scores.',
  },
};

const LAST = 'era-film';
let today;

/** A random film for this visit, never the one shown on the visit before. */
export function filmOfTheVisit() {
  if (today) return today;
  let last;
  try { last = localStorage.getItem(LAST); } catch { /* storage is off */ }
  const names = Object.keys(FILMS).filter((n) => n !== last);
  today = names[Math.floor(Math.random() * names.length)];
  try { localStorage.setItem(LAST, today); } catch { /* storage is off */ }
  return today;
}
