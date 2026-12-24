import { useEffect, useRef, useState } from 'react';
import { links } from '../data/links';
import { Arrow, PageHeader } from '../components/motion';
import msl from '../../assets/slides/msl.mp4';
import mslLoop from '../../assets/slides/msl-loop.mp4';
import dribble from '../../assets/slides/dribble.mp4';
import arm from '../../assets/slides/arm.mp4';

// Every slide in two sizes: 2400 px wide for computers, 1200 px (small/) for phones.
const inOrder = (files) => Object.keys(files).sort().map((k) => files[k]);
const pictures = inOrder(import.meta.glob('../../assets/slides/*.webp', { eager: true, import: 'default' }));
const small = inOrder(import.meta.glob('../../assets/slides/small/*.webp', { eager: true, import: 'default' }));

// What each slide says, for screen readers. Same order as the PDF.
// These are pages 38 and 41-58 of the Canva deck. Pages 39-40 (and 100-101) squeeze these same slides together, so they are left out.
const titles = [
  'Team ERA, IIT Kanpur', 'Who are we?',
  'Subsystems: hardware, electronics, path planning', 'Subsystems: computer vision, SLAM, decision making',
  'Our projects: RoboCup Middle Size League', 'Our projects: the RoboCup player robot',
  'Our projects: autonomous warehouse inventory robot', 'Our projects: wheelchair, Dexter, excavator, PHASR',
  'Ongoing: Robofest Gujarat 6.0', 'Ongoing: robotic arm', 'Achievement: RoboCup Symposium 2026',
  'Achievement: Inter IIT Tech Meet 14.0 gold', 'Achievement: RoboCup Middle Size League 2025',
  'Achievements: DJI RoboMaster Challenge', 'Achievements: research publications', 'Skills we work on',
  'Budget requirements', 'Ways to support us', 'Contact us',
];

// Videos by slide number. `box` is the picture they play in: left, top, width, height in % of the slide.
// `loop` plays silently in that picture; clicking it opens `full` with controls and sound.
const videos = {
  5: { loop: mslLoop, full: msl, box: [77.9, 63.7, 20.6, 31.2], label: 'Watch our full RoboCup video' },
  6: { loop: dribble, full: dribble, box: [14.3, 34, 21.6, 52.2], label: 'Watch the player robot dribbling' },
  10: { loop: arm, full: arm, box: [74.6, 8.7, 20.7, 79.7], label: 'Watch our robotic arm demo' },
};

const FullVideo = ({ src, label, onClose }) => {
  const dialog = useRef(null);
  const close = () => dialog.current.close();
  useEffect(() => dialog.current.showModal(), []);
  return (
    <dialog
      ref={dialog}
      aria-label={label}
      data-lenis-prevent
      onClose={onClose}
      onClick={(e) => e.target === dialog.current && close()}
      className="m-auto max-h-none max-w-none bg-transparent p-0 backdrop:bg-ink/95"
    >
      <button type="button" onClick={close} aria-label="Close video" className="ml-auto grid h-11 w-11 place-items-center text-3xl leading-none text-chalk hover:text-volt">
        ×
      </button>
      <video src={src} controls autoPlay playsInline className="max-h-[calc(100dvh-7rem)] w-auto max-w-[94vw]" />
    </dialog>
  );
};

const SlideVideo = ({ loop, full, box: [left, top, width, height], label }) => {
  const video = useRef(null);
  const [shown, setShown] = useState(false);
  const [open, setOpen] = useState(false);

  // Plays only while on screen. Until it starts, or if it can't, the slide's own picture shows.
  useEffect(() => {
    const el = video.current;
    if (open || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    const seen = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) el.play().catch(() => {});
      else el.pause();
    }, { threshold: 0.25 });
    seen.observe(el);
    return () => {
      seen.disconnect();
      el.pause();
    };
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={label}
        className="group absolute overflow-hidden rounded-md sm:rounded-2xl"
        style={{ left: `${left}%`, top: `${top}%`, width: `${width}%`, height: `${height}%` }}
      >
        <video
          ref={video}
          src={loop}
          muted
          loop
          playsInline
          preload="none"
          onPlaying={() => setShown(true)}
          className={`h-full w-full object-cover object-right transition-opacity duration-300 ${shown ? 'opacity-100' : 'opacity-0'}`}
        />
        <span className="absolute bottom-1 right-1 grid h-6 w-6 place-items-center rounded-full bg-ink/75 text-chalk transition-colors group-hover:bg-volt group-hover:text-ink sm:bottom-2 sm:right-2 sm:h-9 sm:w-9">
          <svg viewBox="0 0 24 24" className="h-1/2 w-1/2" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden><path d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7" /></svg>
        </span>
      </button>
      {open && <FullVideo src={full} label={label} onClose={() => setOpen(false)} />}
    </>
  );
};

const Slide = ({ src, number }) => (
  <li id={`slide-${number}`} className="relative aspect-video overflow-hidden bg-coal">
    <img src={src} srcSet={`${small[number - 1]} 1200w, ${src} 2400w`} sizes="(min-width: 1200px) 1136px, 96vw" alt={`Slide ${number}: ${titles[number - 1]}`} width="2400" height="1350" loading={number > 2 ? 'lazy' : undefined} className="h-full w-full" />
    {videos[number] && <SlideVideo {...videos[number]} />}
  </li>
);

const SlidesPage = () => (
  <>
    <PageHeader kicker="Slides" title="Pitch deck">
      <p>Who we are, what we build and how you can support us.</p>
      <a href={links.slidesPdf} target="_blank" rel="noopener noreferrer" className="btn-volt mt-8">
        Open as PDF <Arrow />
      </a>
    </PageHeader>
    {/* z-[31] keeps the falling snow behind the slides */}
    <div className="bg-ink py-10 sm:py-16">
      <ol className="relative z-[31] mx-auto w-full max-w-[1200px] space-y-4 px-3 sm:space-y-8 sm:px-8">
        {pictures.map((src, i) => <Slide key={src} src={src} number={i + 1} />)}
      </ol>
    </div>
  </>
);

export default SlidesPage;
