import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Relative base so the same build works in Tauri and in a browser.
// Port 5178: kTeX and kBook own 5174 and 5176.
export default defineConfig({
  base: './',
  plugins: [react()],
  clearScreen: false,
  server: { port: 5178, strictPort: true },
})
