import {
  // Reseach
  frontend,
  backend,
  ux,
  prototyping,

  // Technologies
  // html,
  // css,
  // javascript,
  // typescript,
  // reactjs,
  // redux,
  // tailwind,
  // nodejs,
  // rubyrails,
  // graphql,
  // postgresql,
  // git,
  // figma,
  // docker,

  // Projects
  phasr,
  dexter1,
  excavator,
  dexter2,
  birac_wheelchair,

  // Learning
  hardware,
  localisation,
  mlcv,
  decision,
  mathematics,

  // Experiences
  // coverhunt,
  // microverse,
  // kelhel,
  // dcc,

  // Sponsors
  iitk_logo,
  noccarc_logo,
  ansys_logo,
  ieee_logo,
  aws_logo,
  nvidia_logo,
  dji_logo,
  hyundai_logo,

} from '../assets';

const navLinks = [
  {
    id: 'about',
    title: 'About',
  },
  {
    id: 'projects',
    title: 'Projects',
  },
  {
    id: 'contact',
    title: 'Contact',
  },
];

import robocupRobots from '../assets/optimized/robocup-msl.webp';
import rescueRobot from '../assets/optimized/robofest-rescue.webp';
import posterPhoto from '../assets/optimized/robocup-poster-2026.webp';

const research = [
  {
    id: 'research-1',
    title: 'IEEE RO-MAN 2019',
    icon: frontend,
    year: '2019',
    type: 'Conference Paper',
    description:
      'Published at the 28th IEEE International Conference on Robot & Human Interactive Communication: "Learning Optimal Parameterized Policy for High Level Strategies in a Game Setting". An early ERA paper on how robots can learn which strategy to play in a game.',
    link: 'https://ieeexplore.ieee.org/stamp/stamp.jsp?tp=&arnumber=8956383',
  },
  {
    id: 'research-2',
    title: 'ICRA Technical Poster',
    icon: backend,
    year: '2022',
    type: 'Top 5 proposal & poster',
    description:
      "ERA's technical proposal ranked in the Top 5, and our technical poster was accepted at the IEEE International Conference on Robotics and Automation (ICRA 2022).",
    link: 'https://drive.google.com/file/d/1X0Ad9LHDMSBFs8DCjO4SiEksCpd6uBbM/view',
  },
  {
    id: 'research-3',
    title: 'IEEE/SICE SII',
    icon: ux,
    year: '2024',
    type: 'Conference Paper',
    description:
      "Research paper published in the 16th IEEE/SICE International Symposium on System Integration (SII 2024), showcasing our work in autonomous robotics.",
    link: 'https://ieeexplore.ieee.org/stamp/stamp.jsp?tp=&arnumber=10417488',
  },
  {
    id: 'research-4',
    title: 'RoboCup Symposium',
    icon: prototyping,
    year: '2026',
    type: 'Paper & poster',
    description:
      'Poster presented at the RoboCup Symposium 2026 in Incheon: "Visual Localization and Detection via Monocular Omni-Vision". The robot finds itself and the ball using ordinary cameras instead of LiDAR, with a mean position error of 4.2 cm. The paper is accepted for the symposium proceedings (Springer LNAI) and is not published yet.',
    image: posterPhoto,
    imageCaption: 'Rattandeep Singh Puar with our poster in Incheon',
    link: 'https://drive.google.com/file/d/1qdElr48tMW6VcadNKyf_A-h6c-cFnsvA/view?usp=sharing',
  },
];

// const technologies = [
//   {
//     name: 'HTML 5',
//     icon: html,
//   },
//   {
//     name: 'CSS 3',
//     icon: css,
//   },
//   {
//     name: 'JavaScript',
//     icon: javascript,
//   },
//   {
//     name: 'TypeScript',
//     icon: typescript,
//   },
//   {
//     name: 'React JS',
//     icon: reactjs,
//   },
//   {
//     name: 'Redux Toolkit',
//     icon: redux,
//   },
//   {
//     name: 'Tailwind CSS',
//     icon: tailwind,
//   },
//   {
//     name: 'Node JS',
//     icon: nodejs,
//   },
//   {
//     name: 'Rails',
//     icon: rubyrails,
//   },
//   {
//     name: 'graphql',
//     icon: graphql,
//   },
//   {
//     name: 'postgresql',
//     icon: postgresql,
//   },
//   {
//     name: 'git',
//     icon: git,
//   },
//   {
//     name: 'figma',
//     icon: figma,
//   },
//   {
//     name: 'docker',
//     icon: docker,
//   },
// ];

const projects = [
  {
    id: 'project-robocup',
    name: 'RoboCup MSL',
    image: robocupRobots,
  },
  {
    id: 'project-robofest',
    name: 'RoboFest Rescue',
    image: rescueRobot,
    note: 'CAD model', // swap the picture and delete this line once the robot is assembled
  },
  {
    id: 'project-1',
    name: 'PHASR',
    image: phasr,
  },
  {
    id: 'project-2',
    name: 'Dexter 1.0',
    image: dexter1,
  },
  {
    id: 'project-3',
    name: 'Excavator',
    image: excavator,
  },
  {
    id: 'project-4',
    name: 'Dexter 2.0',
    image: dexter2,
  },
  {
    id: 'project-5',
    name: 'BIRAC Wheelchair',
    image: birac_wheelchair,
  },
];

const learning = [
  {
    name: 'Hardware & Electronics',
    icon: hardware,
    link: 'https://docs.google.com/document/d/18IWWnURLR_sW0XcY8_GPWlnXACgq0mKCAgx6hmIvkBQ/edit?usp=sharing',
    description: 'Build a strong foundation in embedded systems by learning STM32 programming, sensors, communication protocols, actuators, PCBs, and electronics that power ERA robots.',
  },
  {
    name: 'Localization & Motion Planning',
    icon: localisation,
    link: 'https://docs.google.com/document/d/1EH8QUN1ddCoz0diaKg9H5Z6Bax_UXN5kfkR5HD4YG3Y/edit?usp=sharing',
    description: 'Learn how autonomous robots estimate their position, build maps, and plan safe paths using concepts like localization, SLAM, path planning, and navigation algorithms.',
  },
  {
    name: 'ML & Computer Vision',
    icon: mlcv,
    link: 'https://docs.google.com/document/d/1E2JWMJuzsFVnEZLeMDWta_-wL1eV4_nDc-8LNKyT_tE/edit?usp=sharing',
    description: 'Explore machine learning fundamentals before diving into computer vision techniques such as image processing, object detection, tracking, and perception for robotics.',
  },
  {
    name: 'Decision Algorithms',
    icon: decision,
    link: 'https://docs.google.com/document/d/1vNwIKt7IBDYOjbJTHaHT-OwFkkETGlpc-YvV3FQ5whs/edit?usp=sharing',
    description: 'Understand how robots make intelligent decisions using finite state machines, behavior trees, game strategies, and high-level planning for dynamic environments.',
  },
  {
    name: 'Mathematics (Optional)',
    icon: mathematics,
    link: 'https://docs.google.com/document/d/1YV0j_b2G_cEQSRHOahz6DnNlkSyAEACSsvjxmUXs4Sw/edit?usp=sharing',
    description: 'Strengthen the mathematical foundations behind robotics with linear algebra, calculus, probability, optimization, and geometry. Helpful but not required to begin learning.',
  },
];

// const experiences = [
//   {
//     title: 'Front-End Developer',
//     company_name: 'Cover Hunt',
//     icon: coverhunt,
//     iconBg: '#333333',
//     date: 'Aug 2021 - Feb 2022',
//   },
//   {
//     title: 'Mentor (Volunteer)',
//     company_name: 'Microverse',
//     icon: microverse,
//     iconBg: '#333333',
//     date: 'Mar 2022 - May 2022',
//   },
//   {
//     title: 'Junior Software Engineer',
//     company_name: 'Kelhel',
//     icon: kelhel,
//     iconBg: '#333333',
//     date: 'May 2022 - Oct 2022',
//   },
//   {
//     title: 'Full Stack Developer',
//     company_name: 'Diversity Cyber Council',
//     icon: dcc,
//     iconBg: '#333333',
//     date: 'Sep 2022 - Present',
//   },
// ];

const sponsorData = [
  {
    id: 'sponsor-1',
    name: 'IITK',
    description: 'Our home institute, where every ERA robot is designed, built and tested on our own pitch.',
    link: 'https://www.iitk.ac.in/',
    logo: iitk_logo,
  },

  {
    id: 'sponsor-2',
    name: 'Noccarc',
    description: 'A robotics and medical-devices company incubated at IIT Kanpur, backing the next generation of builders on campus.',
    link: 'https://noccarc.com/',
    logo: noccarc_logo,
  },

  {
    id: 'sponsor-3',
    name: 'Ansys',
    description: 'Simulation software we use to design and test robot hardware before we cut any metal.',
    link: 'https://www.ansys.com/en-in',
    logo: ansys_logo,
  },

  {
    id: 'sponsor-4',
    name: 'IEEE',
    description: 'Publisher of our papers at IEEE RO-MAN 2019 and IEEE/SICE SII 2024.',
    link: 'https://www.ieee.org/',
    logo: ieee_logo,
  },

  {
    id: 'sponsor-5',
    name: 'AWS',
    description: 'Cloud compute for training the perception and robot-learning models behind our robots.',
    link: 'https://aws.amazon.com/',
    logo: aws_logo,
  },

  {
    id: 'sponsor-6',
    name: 'NVIDIA',
    description: 'Jetson computers that run real-time YOLO detection of the ball, robots and goals on our MSL robots.',
    link: 'https://www.nvidia.com/',
    logo: nvidia_logo,
  },

  {
    id: 'sponsor-7',
    name: 'DJI',
    description: 'Host of the RoboMaster AI Challenge, where ERA won Third Prize in 2019 and finished in the global top 3 in 2022.',
    link: 'https://www.dji.com/',
    logo: dji_logo,
  },

  {
    id: 'sponsor-8',
    name: 'Hyundai',
    description: 'Awarded ERA the Hyundai Hope Scholarship 2025 for an innovative idea for the automobile industry.',
    link: 'https://www.hyundai.com/',
    logo: hyundai_logo,
  },
];

const achievements = [
  { 
    year: "2018", 
    category: "Founding", 
    title: "Team ERA Founded", 
    location: "IIT Kanpur", 
    description: "Team ERA was founded under Prof. Laxmidhar Behera with a focus on research and development in autonomous robotics.", 
  },
  {
    year: "2019",
    category: "Competition",
    title: "DJI RoboMaster Challenge",
    location: "Montreal, Canada",
    description:
      "Won Third Prize among international teams in the DJI RoboMaster AI Challenge at ICRA 2019.",
  },
  {
    year: "2019",
    category: "Research",
    title: "IEEE RO-MAN 2019",
    location: "New Delhi, India",
    description:
      "Published a research paper at the 28th IEEE International Conference on Robot & Human Interactive Communication (RO-MAN 2019).",
  },
  {
    year: "2020",
    category: "Competition",
    title: "DJI RoboMaster Challenge",
    location: "Online",
    description:
      "Recognized for Outstanding Performance in Perception and Navigation.",
  },
  {
    year: "2022",
    category: "Publication",
    title: "ICRA 2022",
    location: "Philadelphia, USA",
    description:
      "Technical proposal ranked in the Top 5 and research poster accepted at ICRA.",
  },
  {
    year: "2022",
    category: "Competition",
    title: "DJI RoboMaster AI Challenge",
    location: "Online",
    description:
      "Finished in the global top 3 of the online RoboMaster AI Challenge.",
  },
  {
    year: "2024",
    category: "Research",
    title: "IEEE/SICE SII 2024",
    location: "Ha Long, Vietnam",
    description:
      "Published a research paper at the 16th IEEE/SICE International Symposium on System Integration (SII 2024).",
  },
  {
    year: "2024",
    category: "Competition",
    title: "RoboCup MSL",
    location: "Eindhoven, Netherlands",
    description:
      "Qualified for the RoboCup MSL Ambition Challenge, becoming the first Indian team to do so.",
  },
  {
    year: "2025",
    category: "Competition",
    title: "RoboCup MSL",
    location: "Salvador, Brazil",
    description:
      "Qualified for the RoboCup MSL Main Challenge as the first Indian team ever.",
  },
  {
    year: "2025",
    category: "Competition",
    title: "Inter IIT Tech Meet",
    location: "IIT Patna",
    description:
      "Won Gold Medal for the Eternal Robotics Problem Statement at Inter IIT Tech Meet 14.0.",
  },
  {
    year: "2026",
    category: "Competition",
    title: "RoboCup MSL",
    location: "Incheon, South Korea",
    description:
      "Qualified for the RoboCup MSL Ambition Challenge and the Technical and Scientific Challenge.",
  },
  {
    year: "2026",
    category: "Competition",
    title: "TEKNOFEST",
    location: "Türkiye",
    description:
      "Cleared the Technical Qualification round of the Robotics Applications in Industry Competition.",
  },
  {
    year: "2026",
    category: "Research",
    title: "RoboCup Symposium 2026",
    location: "Incheon, South Korea",
    description:
      "Presented a poster on our localisation work. The paper is accepted for the symposium proceedings.",
  },
  {
    year: "2026",
    category: "Competition",
    title: "Robofest Gujarat 6.0",
    location: "Gujarat, India",
    description:
      "Level 2: proof of concept of an autonomous tracked robot that searches for disaster survivors.",
  },
];

// ```js
// const achievements = [
//   {
//     year: "2018",
//     category: "Founding",
//     title: "Team ERA Founded",
//     location: "IIT Kanpur",
//     description:
//       "Team ERA was founded under Prof. Laxmidhar Behera with a focus on research and development in autonomous robotics.",
//   },

//   {
//     year: "2019",
//     category: "Research",
//     title: "IEEE RO-MAN 2019",
//     location: "New Delhi, India",
//     description:
//       "Published a research paper at the 28th IEEE International Conference on Robot & Human Interactive Communication (RO-MAN 2019), marking one of ERA's early research contributions.",
//   },

//   {
//     year: "2019",
//     category: "Competition",
//     title: "DJI RoboMaster Challenge",
//     location: "Shenzhen, China",
//     description:
//       "Secured Overall 3rd Position among international teams in the DJI RoboMaster Challenge.",
//   },

//   {
//     year: "2020",
//     category: "Competition",
//     title: "DJI RoboMaster Challenge",
//     location: "Online",
//     description:
//       "Recognized for Outstanding Performance in Perception and Navigation in the DJI RoboMaster Challenge.",
//   },

//   {
//     year: "2022",
//     category: "Research",
//     title: "ICRA Technical Poster",
//     location: "Philadelphia, USA",
//     description:
//       "ERA's technical proposal was recognized among the Top 5 technical posters and the technical poster was accepted at the IEEE International Conference on Robotics and Automation (ICRA 2022).",
//   },

//   {
//     year: "2022",
//     category: "Competition",
//     title: "DJI RoboMaster AI Challenge",
//     location: "International",
//     description:
//       "Secured Overall 3rd Position among 40+ international teams in the DJI RoboMaster AI Challenge 2022.",
//   },

//   {
//     year: "2024",
//     category: "Competition",
//     title: "RoboCup MSL Ambition Challenge",
//     location: "Eindhoven, Netherlands",
//     description:
//       "Qualified for the RoboCup Middle Size League Ambition Challenge, becoming the first and only Indian team to achieve this.",
//   },

//   {
//     year: "2024",
//     category: "Research",
//     title: "IEEE/SICE SII 2024",
//     location: "Honolulu, USA",
//     description:
//       "Published a research paper at the 16th IEEE/SICE International Symposium on System Integration (SII 2024), showcasing ERA's work in autonomous robotics.",
//   },

//   {
//     year: "2025",
//     category: "Competition",
//     title: "Inter IIT Tech Meet 14.0",
//     location: "India",
//     description:
//       "Won the Gold Medal for the Eternal Robotics Problem Statement at Inter IIT Tech Meet 14.0.",
//   },

//   {
//     year: "2025",
//     category: "Competition",
//     title: "RoboCup MSL Main Challenge",
//     location: "Salvador, Brazil",
//     description:
//       "Qualified for the RoboCup MSL Main Challenge, becoming the first and only Indian team to achieve this.",
//   },

//   {
//     year: "2026",
//     category: "Competition",
//     title: "RoboCup MSL 2026",
//     location: "Seoul, South Korea",
//     description:
//       "Qualified for RoboCup MSL 2026 in Seoul, South Korea, continuing ERA's journey on the international RoboCup stage.",
//   },

//   {
//     year: "2026",
//     category: "Research",
//     title: "RoboCup Symposium 2026",
//     location: "Seoul, South Korea",
//     description:
//       "Submitted a research paper to the RoboCup Symposium 2026, presenting recent work developed through the RoboCup project.",
//   },
// ];
// ```


export { projects, learning, research, navLinks, sponsorData, achievements };