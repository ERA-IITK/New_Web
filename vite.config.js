import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { resolve } from 'node:path'
import demo from './tools/demo/plugin.js'
import pages from './tools/pages.js'
import csp from './tools/csp.js'

// The oldest browsers the site supports (early 2022). Tailwind 4 needs at least these.
const browsers = ['chrome99', 'edge99', 'firefox97', 'safari15.4', 'ios15.4']

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), demo(), csp(), pages()],
  base: "/",
  build: {
    target: browsers,
    rolldownOptions: {
      // The portal is its own page, so it never loads the main site's animations.
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        recruit: resolve(import.meta.dirname, 'recruit/index.html'),
      },
    },
  },
})
