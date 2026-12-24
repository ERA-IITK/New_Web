import { useState } from 'react';
import { motion } from 'motion/react';
import { IoAddSharp, IoLogoFacebook, IoLogoGithub, IoLogoInstagram, IoLogoLinkedin, IoLogoYoutube } from 'react-icons/io5';
import { socials } from '../data/links';

const icons = { Instagram: IoLogoInstagram, LinkedIn: IoLogoLinkedin, GitHub: IoLogoGithub, YouTube: IoLogoYoutube, Facebook: IoLogoFacebook };

// The plus circle from the old site: the links sit in a ring around it. It opens by itself when it
// comes into view, so nobody has to guess what the plus does, and the plus closes and reopens it.
const SocialMenu = () => {
  const [open, setOpen] = useState(false);
  return (
    <motion.div
      className="relative h-60 w-60"
      onViewportEnter={() => setOpen(true)}
      viewport={{ once: true, amount: 0.7 }}
    >
      <ul>
        {socials.map((s, i) => {
          const Icon = icons[s.label];
          const angle = (360 / socials.length) * i;
          return (
            <li
              key={s.label}
              className="absolute left-1/2 top-1/2 -ml-7 -mt-7 transition-all duration-500 ease-out"
              style={{
                transform: `rotate(${open ? angle : angle - 90}deg) translateY(${open ? -90 : 0}px) rotate(${open ? -angle : 90 - angle}deg) scale(${open ? 1 : 0})`,
                transitionDelay: `${i * 50}ms`,
                visibility: open ? 'visible' : 'hidden',
              }}
            >
              <a
                href={s.href}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={s.label}
                title={s.label}
                className="grid h-14 w-14 place-items-center rounded-full bg-ink text-2xl text-chalk ring-1 ring-chalk/25 transition duration-300 hover:scale-110 hover:bg-volt hover:text-ink hover:ring-4 hover:ring-volt/30"
              >
                <Icon aria-hidden />
              </a>
            </li>
          );
        })}
      </ul>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label={open ? 'Hide social links' : 'Show social links'}
        className="absolute left-1/2 top-1/2 -ml-8 -mt-8 grid h-16 w-16 place-items-center rounded-full bg-volt text-4xl text-ink transition-shadow duration-500 hover:shadow-[0_0_0_8px_rgba(74,134,255,0.25)]"
      >
        <IoAddSharp aria-hidden className={`transition-transform duration-700 ${open ? 'rotate-[405deg]' : ''}`} />
      </button>
    </motion.div>
  );
};

export default SocialMenu;
