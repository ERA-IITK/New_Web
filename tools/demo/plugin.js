// `npm run dev` without Supabase keys: serves the portal from a throwaway local database
// running the real migration. Restarting the dev server resets it. Never part of a build.
export default function demo() {
  return {
    name: 'era-demo-backend',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.url === '/recruit') { res.writeHead(301, { location: '/recruit/' }); return res.end(); }
        return next();
      });
      if (server.config.env.VITE_SUPABASE_URL) return;
      let ready;
      const files = new Map();
      server.middlewares.use('/__demo', async (req, res) => {
        const send = (code, body) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(body ?? null)); };
        try {
          const { rpc } = await import('./db.js');
          const { seedDemo, demoSync, login, choosePassword } = await import('./seed.js');
          const db = await (ready ??= seedDemo());
          const url = new URL(req.url, 'http://x');
          if (url.pathname === '/file') {
            const f = files.get(url.searchParams.get('path'));
            res.writeHead(f ? 200 : 404, { 'content-type': f?.type ?? 'text/plain' });
            return res.end(f?.body ?? 'This sample submission has no real file behind it.');
          }
          const chunks = [];
          for await (const c of req) chunks.push(c);
          const body = Buffer.concat(chunks);
          if (url.pathname === '/upload') {
            const uid = req.headers['x-uid']; // stands in for supabase/functions/files and Google Drive
            const { path } = await rpc(db, uid, 'upload_start', { p_task: Number(req.headers['x-task']), p_ext: req.headers['x-ext'] });
            await rpc(db, null, 'upload_finish', { p_user: uid, p_path: path, p_drive_id: `demo-${files.size}` }, 'service_role');
            files.set(path, { body, type: req.headers['content-type'] });
            return send(200, path);
          }
          const args = JSON.parse(body);
          if (url.pathname === '/check') { // like the real check, but nothing is visited: links with "private" in them count as locked
            const { checkLink } = await import('../../supabase/functions/files/link.js');
            const { problem } = await checkLink(args.link, async () => new Response(null, { status: /private/.test(args.link) ? 404 : 200 }));
            if (problem) throw new Error(problem);
            return send(200, await rpc(db, null, 'link_checked', { p_user: args.uid, p_link: args.link }, 'service_role'));
          }
          if (url.pathname === '/login') return send(200, await login(db, args.email, args.code));
          if (url.pathname === '/password') { await choosePassword(db, args.uid); return send(200); }
          if (url.pathname === '/sync') return send(200, await demoSync(db, args.task_id));
          const result = await rpc(db, args.uid, args.name, args.args);
          if (/^admin_((save|delete)_news|(answer|delete)_question)$/.test(args.name)) server.ws.send('era:news'); // Supabase does this with a trigger
          return send(200, result);
        } catch (e) {
          return send(400, { error: e.message });
        }
      });
    },
  };
}
