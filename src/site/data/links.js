export const links = {
  // The team's slides. The /slides page shows src/assets/slides, with three videos; this is the PDF in public/.
  slidesPdf: '/era-slides.pdf',
  // BACKUP: the older brochure and pitch deck.
  // brochure:
  // 'https://www.dropbox.com/scl/fi/165w2ovsfg4wlif3zone6/Brochure.pdf?rlkey=wjhej532ayequjvny56ggnpjt&dl=0',
  // pitchDeck:
  // 'https://www.canva.com/design/DAGOhAfwSf0/0mRDoO497Mu-Oyv8otnc9A/view?utm_content=DAGOhAfwSf0&utm_campaign=designshare&utm_medium=link&utm_source=editor',
  qualification: 'https://drive.google.com/drive/folders/1PJzaDFzJmwwmaCXtmdlDpKaNBspfiGU3',
  robocupMsl: 'https://msl.robocup.org/',
  // The old Google Sheet form, kept as a backup. The form now saves to Supabase (src/utils/sendContact.js).
  contactScript:
    'https://script.google.com/macros/s/AKfycbw78xJ_5UvrQiJb_ZNm6ayIDYuz3lHSVbIfnAo_rN0FL9PzKaDl5JzHfsAXSlsJadmr/exec',
  email: 'era@iitk.ac.in',
};

export const socials = [
  { label: 'Instagram', href: 'https://instagram.com/era.iitk' },
  { label: 'LinkedIn', href: 'https://www.linkedin.com/company/era-iitk/about/' },
  { label: 'GitHub', href: 'https://www.github.com/ERA-IITK' },
  { label: 'YouTube', href: 'https://www.youtube.com/channel/UCaaEga5jSCEN6ph6w9E9TVQ' },
  { label: 'Facebook', href: 'https://www.facebook.com/eraiitkanpur/' },
];

// The recruitment portal is a separate page (recruit/index.html), so it needs a full page load.
export const recruitUrl = '/recruit/';
// Turn on when recruitment opens: shows the Join links in the menu and footer.
// Who can sign in is a separate switch in the portal, Admin > Recruits.
export const showJoin = false;

// Snow over the whole site. Turn off after the season.
export const snow = true;

// `hash` links scroll within the home page; `to` links are routes; `href` links load another page.
export const navItems = [
  { label: 'About', hash: 'about' },
  { label: 'Journey', hash: 'journey' },
  { label: 'Projects', to: '/projects' },
  { label: 'Competitions', to: '/competitions' },
  { label: 'Research', to: '/research' },
  { label: 'Team', to: '/team' },
  { label: 'Learning', to: '/learning' },
  { label: 'Sponsors', hash: 'sponsors' },
];
