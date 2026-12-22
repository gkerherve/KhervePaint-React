import { fileURLToPath } from 'node:url'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

const at = (p: string) => fileURLToPath(new URL(p, import.meta.url))

// Relative base so the same build works in Tauri and in a browser.
// Port 5178: kTeX and kBook own 5174 and 5176.
// The React plugin asks for the JSX runtime to be bundled beforehand, like a
// package. Ours is source: bundled it would be there twice, in English.
const ownRuntime: Plugin = {
  name: 'kpaint-jsx',
  configResolved(c) {
    for (const o of [c.optimizeDeps, ...Object.values(c.environments).map(e => e.optimizeDeps)]) if (o.include) o.include = o.include.filter(i => !i.startsWith('kpaint/'))
  },
}

export default defineConfig({
  base: './',
  // Components are made by src/i18n/jsx.ts: React's, in the user's language.
  plugins: [react({ jsxImportSource: 'kpaint' }), ownRuntime],
  resolve: { alias: { 'kpaint/jsx-runtime': at('./src/i18n/jsx.ts'), 'kpaint/jsx-dev-runtime': at('./src/i18n/jsx-dev.ts') } },
  optimizeDeps: { include: ['react/jsx-runtime', 'react/jsx-dev-runtime'] },
  clearScreen: false,
  server: { port: 5178, strictPort: true },
})
