import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { resolve } from 'node:path'
import demo from './tools/demo/plugin.js'
import pages from './tools/pages.js'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react(), demo(), pages()],
  base: "/",
  build: {
    rollupOptions: {
      // The portal is its own page, so it never loads the main site's three.js, MUI or particles.
      input: {
        main: resolve(__dirname, 'index.html'),
        recruit: resolve(__dirname, 'recruit/index.html'),
      },
    },
  },
})
