import { useRef } from 'react';
import { Link } from 'react-router';
import { motion, useScroll, useTransform } from 'motion/react';
import hero2560 from '../../assets/optimized/hero-2560.webp';
import hero1280 from '../../assets/optimized/hero-1280.webp';
// BACKUP: the same photo as JPG, about 1.7 times the size.
// import hero2560 from '../../assets/optimized/hero-2560.jpg';
// import hero1280 from '../../assets/optimized/hero-1280.jpg';
import { Arrow, SplitText, easeOut } from '../components/motion';
import { SnowBank } from '../components/Snow';
import { snow } from '../data/links';
import { scrollToTarget, useLenis } from '../components/SmoothScroll';

const MotionLink = motion.create(Link);

const Hero = () => {
  const ref = useRef(null);
  const lenis = useLenis();
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end start'] });
  const imgScale = useTransform(scrollYProgress, [0, 1], [1.05, 1.25]);
  const imgY = useTransform(scrollYProgress, [0, 1], ['0%', '15%']);
  const textY = useTransform(scrollYProgress, [0, 1], ['0%', '40%']);

  return (
    <section ref={ref} id="home" className="relative flex h-[100svh] min-h-[680px] flex-col overflow-hidden bg-ink">
      <div className="relative flex-1 overflow-hidden">
        <motion.img
          src={hero2560}
          srcSet={`${hero1280} 1280w, ${hero2560} 2560w`}
          sizes="100vw"
          alt="ERA's three RoboCup MSL robots and a football in front of a goal on turf at night"
          className="absolute inset-0 h-full w-full object-cover object-[50%_40%]"
          style={{ scale: imgScale, y: imgY }}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 1, delay: 0 }}
          fetchPriority="high"
        />
        {/* Floodlight flare on load */}
        <motion.div
          aria-hidden
          className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,rgba(220,235,255,0.4),transparent_55%)] mix-blend-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: [0, 1, 0.5] }}
          transition={{ duration: 2.2, delay: 0.3, times: [0, 0.3, 1] }}
        />
        <div className="absolute inset-0 bg-linear-to-b/srgb from-ink/70 via-transparent to-ink/90" />

        <motion.div className="container-site relative flex h-full flex-col justify-end pb-8 sm:pb-12" style={{ y: textY }}>
          <MotionLink
            to="/competitions"
            className="group mb-6 flex w-fit items-stretch font-mono text-[11px] uppercase tracking-[0.12em] sm:text-xs"
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.9, duration: 0.6, ease: easeOut }}
          >
            <span className="flex items-center gap-2 bg-flare px-3 py-2 font-semibold text-ink">
              <span className="blink h-2 w-2 rounded-full bg-ink" /> Live
            </span>
            <span className="flex items-center gap-2 bg-ink/85 px-3 py-2 text-chalk group-hover:text-volt">
              Robofest Gujarat 6.0 · Level 2 proof of concept <Arrow className="h-3 w-3" />
            </span>
          </MotionLink>

          <h1 className="display text-[clamp(2.65rem,9vw,10rem)] text-chalk sm:whitespace-nowrap">
            <SplitText text="Ignite. Innovate." animateOnMount delay={0.3} stagger={0.07} />{' '}
            <span className="relative inline-block">
              <SplitText text="Inspire." animateOnMount delay={0.45} stagger={0.07} />
              <svg
                viewBox="0 0 300 20"
                preserveAspectRatio="none"
                className="absolute -bottom-1 left-0 h-3 w-full text-volt sm:h-5"
                aria-hidden
              >
                <motion.path
                  d="M4 14 C 80 4, 200 4, 296 12"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="6"
                  strokeLinecap="round"
                  initial={{ pathLength: 0 }}
                  animate={{ pathLength: 1 }}
                  transition={{ delay: 1.2, duration: 0.7, ease: easeOut }}
                />
              </svg>
            </span>
          </h1>

          <motion.div
            className="mt-8 flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.5, duration: 0.6, ease: easeOut }}
          >
            <div className="max-w-2xl">
              <p className="font-sans text-xl font-semibold leading-snug tracking-[-0.01em] text-chalk sm:text-2xl sm:leading-8">
                India&rsquo;s <span className="text-flare">first RoboCup Middle Size League</span> team.
              </p>
              <p className="mt-2 text-sm leading-relaxed text-chalk/75 sm:text-base sm:leading-6">
                ERA (Équipe de Robotique Autonome) is IIT Kanpur&rsquo;s student team building autonomous robots,
                from DJI RoboMaster to robot learning for manipulation.
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap gap-2">
              <Link to="/projects" className="btn-volt">
                Meet the robots <Arrow />
              </Link>
              <button type="button" onClick={() => scrollToTarget(lenis, 'about')} className="btn-line text-chalk">
                Our story
              </button>
            </div>
          </motion.div>
        </motion.div>
      </div>
      {snow && <SnowBank />}
    </section>
  );
};

export default Hero;
