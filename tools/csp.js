// Tells the browser which addresses each page may load from and send to. Anything else is blocked, so a script that
// someone manages to sneak in cannot run or send data away. Built pages only: the dev server needs inline scripts.
// A page that starts using a new outside address needs it added here.
const STATISTICS = 'https://static.cloudflareinsights.com'; // Cloudflare adds its visitor statistics to every page by itself

export default () => {
  let database = '', human = '';
  return {
    name: 'content-security-policy',
    apply: 'build',
    configResolved({ env }) {
      const at = env.VITE_SUPABASE_URL && new URL(env.VITE_SUPABASE_URL).host;
      if (at) database = `https://${at} wss://${at}`;
      if (env.VITE_TURNSTILE_KEY) human = ' https://challenges.cloudflare.com'; // the check at sign-in
    },
    transformIndexHtml(html, { filename }) {
      const portal = /recruit[\\/]index\.html$/.test(filename);
      const rules = {
        'default-src': "'self'",
        'script-src': `'self' ${STATISTICS}${portal ? ` https://www.youtube.com${human}` : ''}`,
        'style-src': "'self' 'unsafe-inline'",
        'img-src': "'self' data: blob:",
        'font-src': "'self' data:",
        'connect-src': `'self' https://cloudflareinsights.com ${database}${portal ? ' https://www.googleapis.com' : ''}`,
        'frame-src': portal ? `https://www.youtube-nocookie.com https://www.youtube.com${human}` : "'self'",
        'object-src': "'none'",
        'base-uri': "'none'",
        'form-action': "'self'",
      };
      const content = Object.entries(rules).map(([k, v]) => `${k} ${v}`).join('; ');
      // The portal talks to these at once, so connect while its scripts are still on their way.
      const early = portal ? [database && `${database.split(' ')[0]}" crossorigin`, human && `${human.trim()}"`].filter(Boolean).map((to) => `\n    <link rel="preconnect" href="${to} />`).join('') : '';
      return html.replace('<meta charset="UTF-8" />', `$&\n    <meta http-equiv="Content-Security-Policy" content="${content}" />${early}`);
    },
  };
};
