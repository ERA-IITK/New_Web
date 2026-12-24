import { achievements } from '../../constants';
import rescueRobot from '../../assets/optimized/robofest-rescue.webp';

// Competitions we are working on or aiming for. Facts checked on the official pages, December 2026.
// To add one, copy a block. `bg` is a backdrop from styles.css: turf, lab, arena or tech.
export const competitions = [
  {
    name: 'RoboCup',
    full: 'Middle Size League',
    bg: 'turf',
    accent: 'text-[#9ec0ff]',
    about:
      'Teams of fully autonomous robots play football with a full-size ball. No remote control: every robot sees, decides and shares the plan with its teammates.',
    facts: [
      ['Next event', '17–21 June 2027'],
      ['Where', 'Nuremberg, Germany'],
    ],
    record: achievements.filter((a) => a.title.startsWith('RoboCup')),
    link: 'https://msl.robocup.org/',
  },
  {
    // Not a competition: our robot learning work, so it has no official site to link to.
    name: 'VLA',
    full: 'Vision-language-action models',
    bg: 'lab',
    accent: 'text-[#a99bff]',
    about:
      'Robot learning for manipulation: robot arms that pick up new skills from data and follow plain-language instructions.',
    facts: [
      ['Focus', 'Robot manipulation'],
      ['Stage', 'In progress'],
    ],
  },
  {
    name: 'RoboFest',
    full: 'Robofest Gujarat',
    bg: 'arena',
    accent: 'text-[#ff6b6b]',
    about:
      'A national robotics competition run by the Government of Gujarat, taking robots from idea to working prototype. Ours searches collapsed buildings for survivors, maps the way in 3D and works without GPS.',
    facts: [
      ['Edition', 'Robofest Gujarat 6.0'],
      ['Our robot', 'Autonomous disaster rescue'],
    ],
    image: { src: rescueRobot, alt: 'CAD model of the tracked rescue robot, with a depth camera at the front and the computer on top', width: 945, height: 599 },
    record: [{ year: '2026', description: 'Level 2: proof of concept of a compact tracked robot that finds survivors and ranks who needs help first.' }],
    link: 'https://robofest.gujarat.gov.in/',
  },
  {
    name: 'TEKNOFEST',
    full: 'Robotics Applications in Industry',
    bg: 'tech',
    accent: 'text-volt',
    about:
      'Part of the technology festival in Türkiye. An autonomous forklift robot maps a factory floor, then picks up loads and delivers them on its own, stopping safely for anything in the way.',
    facts: [
      ['Next season', '2027'],
      ['Where', 'Türkiye'],
    ],
    record: [{ year: '2026', description: 'Cleared the Technical Qualification round.' }],
    link: 'https://teknofest.org/en/competitions/robotics-applications-in-industry-competition/',
  },
];
