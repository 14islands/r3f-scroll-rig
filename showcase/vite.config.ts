import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'

// The showcase consumes the published package like any app would.
// `npm run dev:src` aliases it to the library source one folder up instead, so changes to the rig show up live.
// That needs the library's own dependencies installed (`yarn` in the repo root).
const fromSource = process.env.RIG_SOURCE === 'src'
const lib = (p: string) => fileURLToPath(new URL(`../${p}`, import.meta.url))

export default defineConfig({
  base: process.env.BASE_PATH || '/',
  plugins: [react()],
  resolve: {
    alias: fromSource
      ? [
          { find: /^@14islands\/r3f-scroll-rig\/powerups$/, replacement: lib('powerups/index.ts') },
          { find: /^@14islands\/r3f-scroll-rig\/scrollbar$/, replacement: lib('src/scrollbar/index.ts') },
          { find: /^@14islands\/r3f-scroll-rig\/css$/, replacement: lib('src/styles/index.css') },
          { find: /^@14islands\/r3f-scroll-rig$/, replacement: lib('src/index.ts') },
        ]
      : [],
    // one copy of these, whichever folder imports them
    dedupe: ['react', 'react-dom', 'three', '@react-three/fiber', '@react-three/drei'],
  },
  server: { host: true },
})
