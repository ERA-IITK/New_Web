import { copyFileSync } from 'node:fs';
import { resolve } from 'node:path';

// GitHub Pages only serves files that exist, so opening or refreshing /team would be "not found".
// Give every page in src/site/App.jsx its own copy of index.html. 404.html covers any other address.
const pages = ['projects', 'competitions', 'research', 'team', 'learning', 'slides', '404'];

export default () => {
  let out;
  return {
    name: 'page-files',
    apply: 'build',
    configResolved(config) { out = resolve(config.root, config.build.outDir); },
    closeBundle() { pages.forEach((p) => copyFileSync(resolve(out, 'index.html'), resolve(out, `${p}.html`))); },
  };
};
