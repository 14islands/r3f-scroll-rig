import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'

// The showcase runs on the library source one folder up, so changes to the rig show up live. That needs the library's
// own dependencies (`yarn` in the repo root). `yarn dev:npm` uses the published package instead, like any app would.
const fromSource = process.env.RIG_SOURCE !== 'npm'
const lib = (p: string) => fileURLToPath(new URL(`../${p}`, import.meta.url))

// The library is on zustand 3, the showcase on zustand 5. Vite's dev server bundles one copy per package name, so the
// library's import has to point at its own.
const libraryZustand: Plugin = {
  name: 'library-zustand',
  enforce: 'pre',
  resolveId: (id, importer) =>
    id === 'zustand' && importer?.startsWith(lib('src/')) ? lib('node_modules/zustand/esm/index.mjs') : null,
}

export default defineConfig({
  base: process.env.BASE_PATH || '/',
  plugins: [react(), ...(fromSource ? [libraryZustand] : [])],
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
  server: { host: true, fs: { allow: ['..'] } },
})
