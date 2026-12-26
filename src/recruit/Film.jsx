import React, { useEffect, useRef, useState } from 'react';
import { FILMS } from './films';

// The film files hold only our own sound effects. The song comes from YouTube's player, which has to stay
// visible (YouTube's rules), and the film follows it. Nothing loads from YouTube until someone
// reaches for the play button.

let api;
const youtube = () => {
  api ??= new Promise((resolve, reject) => {
    window.onYouTubeIframeAPIReady = () => resolve(window.YT);
    const script = document.createElement('script');
    script.src = 'https://www.youtube.com/iframe_api';
    script.onerror = () => {
      api = undefined;
      reject(new Error('YouTube did not load'));
    };
    document.head.append(script);
  });
  return api;
};

const notes = {
  idle: 'Sound on. Contains flashing light.',
  loading: 'Loading the song.',
  playing: 'Playing with the song.',
  paused: 'Paused.',
  alone: 'Playing without the song, with sound effects only.',
};

const Film = ({ name }) => {
  const { file, poster, length, song: songId, start: songStart, credit, title, text } = FILMS[name];
  const video = useRef(null);
  const box = useRef(null);
  const song = useRef(null);
  const begun = useRef(false); // right after a replay YouTube still reports the old time, at the end
  const [state, setState] = useState('idle');
  const running = state !== 'idle' && state !== 'alone';

  const playFilm = () => {
    const el = video.current;
    // A browser that refuses to start sound gets the picture without the effects.
    el?.play().catch((e) => {
      if (e.name !== 'NotAllowedError') return;
      el.muted = true;
      el.play().catch(() => {});
    });
  };

  const playAlone = () => {
    const el = video.current;
    song.current?.destroy();
    song.current = null;
    if (!el) return;
    el.muted = false;
    el.volume = 1;
    el.playbackRate = 1;
    el.currentTime = 0;
    setState('alone');
    playFilm();
  };

  const start = async () => {
    const el = video.current;
    setState('loading');
    begun.current = false;
    // Starting it inside the click lets the browser play it later, once the song is ready.
    el.play().catch(() => {});
    el.pause();
    el.currentTime = 0;
    el.volume = 0.35;
    // iPhones ignore the volume and dislike two sounds at once, so there the song plays alone.
    el.muted = el.volume > 0.5;
    if (song.current?.seekTo) {
      song.current.seekTo(Math.max(0, songStart - 0.8), true);
      song.current.playVideo();
      return;
    }
    try {
      const YT = await youtube();
      if (!box.current) return;
      const place = document.createElement('div');
      box.current.replaceChildren(place);
      song.current = new YT.Player(place, {
        host: 'https://www.youtube-nocookie.com',
        width: '100%',
        height: '100%',
        videoId: songId,
        playerVars: { start: Math.max(0, Math.floor(songStart) - 1), playsinline: 1, rel: 0 },
        events: {
          onReady: (e) => e.target.playVideo(),
          onError: playAlone,
        },
      });
    } catch {
      playAlone();
    }
  };

  // Keeps the picture in step with the song.
  useEffect(() => {
    if (!running) return undefined;
    const timer = setInterval(() => {
      const el = video.current;
      const player = song.current;
      if (!player?.getPlayerState) return;
      const t = player.getCurrentTime() - songStart;
      if (t >= length) {
        if (!begun.current) return;
        player.pauseVideo();
        el.pause();
        setState('idle');
        return;
      }
      const code = player.getPlayerState();
      if (code !== 1 || t < 0) {
        if (!el.paused) el.pause();
        setState(code === 2 ? 'paused' : 'loading');
        return;
      }
      begun.current = true;
      setState('playing');
      if (el.paused) {
        el.currentTime = t;
        playFilm();
        return;
      }
      const late = t - el.currentTime;
      if (Math.abs(late) > 0.25) el.currentTime = t + 0.03;
      else el.playbackRate = Math.abs(late) < 0.015 ? 1 : 1 + Math.max(-0.08, Math.min(0.08, late));
    }, 50);
    return () => clearInterval(timer);
  }, [running, length, songStart]);

  // Stops when scrolled away: the song may only play while its player can be seen.
  useEffect(() => {
    const seen = new IntersectionObserver(([entry]) => {
      if (entry.intersectionRatio >= 0.5) return;
      song.current?.pauseVideo?.();
      video.current?.pause();
    }, { threshold: [0, 0.5] });
    seen.observe(box.current);
    return () => seen.disconnect();
  }, []);

  useEffect(() => () => {
    song.current?.destroy();
  }, []);

  const press = () => {
    const el = video.current;
    if (state === 'playing') song.current.pauseVideo();
    else if (state === 'paused') song.current.playVideo();
    else if (state === 'alone') {
      if (el.paused) playFilm();
      else el.pause();
    } else start();
  };
  const showPlay = state === 'idle' || state === 'paused';

  return (
    <section id="film" className="film" aria-labelledby="film-title">
      <button type="button" className="film-screen" onClick={press} onPointerEnter={() => youtube().catch(() => {})}
        aria-label={state === 'playing' ? 'Pause the film' : 'Play the film'}>
        <video ref={video} src={file} preload="none" playsInline onEnded={() => state === 'alone' && setState('idle')} />
        {state === 'idle' && <img src={poster} alt="" loading="lazy" width="720" height="1280" />}
        {showPlay && <span className="film-play"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 3.5v17l14-8.5z" /></svg></span>}
      </button>
      <div className="film-text">
        <h2 id="film-title">{title}</h2>
        <p>{text}</p>
        <div className="film-song"><p>The song plays here</p><div ref={box} /></div>
        <p role="status">
          {notes[state]}
          {state === 'loading' && <>{' '}<button type="button" className="plain" onClick={playAlone}>Play without the song</button></>}
        </p>
        <small>Song: <a href={`https://www.youtube.com/watch?v=${songId}`} target="_blank" rel="noreferrer">{credit}</a>, played from YouTube. All rights belong to its owners.</small>
      </div>
    </section>
  );
};

export default Film;
