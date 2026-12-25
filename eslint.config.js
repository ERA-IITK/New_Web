import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import { defineConfig } from 'eslint/config'

// Checks the code that is in use. The old site's files under src/ are only kept as a backup, so they are left out.
export default defineConfig([
  {
    files: ['src/main.jsx', 'src/{site,recruit}/**/*.{js,jsx}', 'tools/**/*.js', 'tests/**/*.js', '*.config.js'],
    plugins: { js, 'react-hooks': reactHooks },
    extends: ['js/recommended'],
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
      // React no longer has to be imported for JSX; older files still do and that is fine.
      'no-unused-vars': ['error', { varsIgnorePattern: '^React$' }],
    },
    languageOptions: {
      globals: { ...globals.browser, ...globals.node },
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
  },
])
