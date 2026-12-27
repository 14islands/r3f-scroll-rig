import { defineConfig, searchForWorkspaceRoot } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'

// Runs on the library source one folder up, like ../showcase. Needs `yarn` in the repo root for the library's own
// dependencies.
const lib = (p: string) => fileURLToPath(new URL(`../${p}`, import.meta.url))

export default defineConfig({
  base: process.env.BASE_PATH || '/',
  plugins: [react()],
  resolve: {
    alias: [
      { find: /^@14islands\/r3f-scroll-rig\/css$/, replacement: lib('src/styles/index.css') },
      { find: /^@14islands\/r3f-scroll-rig$/, replacement: lib('src/index.ts') },
    ],
    // one copy of these, whichever folder imports them
    dedupe: ['react', 'react-dom', 'three', '@react-three/fiber', 'zustand'],
  },
  build: { chunkSizeWarningLimit: 2200 },
  server: { host: true, fs: { allow: ['..', searchForWorkspaceRoot(process.cwd())] } },
})
