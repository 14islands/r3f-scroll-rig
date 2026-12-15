// Builds the test fixtures with esbuild and serves them for Playwright.
//
//   node test/e2e/server.mjs           build once and serve
//   node test/e2e/server.mjs --watch   rebuild on change (open http://localhost:4173/?scenario=basic)
//
// Environment:
//   E2E_PORT=4173            port to listen on
//   RIG_TARGET=src|dist      test the TypeScript sources (default) or the built package in dist/
//   E2E_OVERRIDES=<dir>      swap dependencies: every package in <dir>/package.json "dependencies"
//                            is bundled from <dir>/node_modules instead of the repo's node_modules
//   E2E_DEV=1                bundle React & co in development mode
import * as esbuild from 'esbuild'
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(here, '../..')
const outdir = path.join(here, '.out')
const port = Number(process.env.E2E_PORT || 4173)
const target = process.env.RIG_TARGET || 'src'
const watch = process.argv.includes('--watch')

const rigEntries = {
  src: {
    '@14islands/r3f-scroll-rig': 'src/index.ts',
    '@14islands/r3f-scroll-rig/scrollbar': 'src/scrollbar/index.ts',
    '@14islands/r3f-scroll-rig/powerups': 'powerups/index.ts',
    '@14islands/r3f-scroll-rig/css': 'src/styles/index.css',
  },
  dist: {
    '@14islands/r3f-scroll-rig': 'dist/scrollrig.modern.js',
    '@14islands/r3f-scroll-rig/scrollbar': 'dist/scrollbar.modern.js',
    '@14islands/r3f-scroll-rig/powerups': 'dist/powerups.modern.js',
    '@14islands/r3f-scroll-rig/css': 'dist/scrollrig.css',
  },
}[target]
if (!rigEntries) throw new Error(`RIG_TARGET must be "src" or "dist", got "${target}"`)

// Map the package name (and its sub paths) to the files under test
const rigPlugin = {
  name: 'rig',
  setup(build) {
    build.onResolve({ filter: /^@14islands\/r3f-scroll-rig(\/.*)?$/ }, (args) => {
      const file = rigEntries[args.path]
      if (!file) return { errors: [{ text: `Unknown rig entry "${args.path}"` }] }
      return { path: path.join(root, file) }
    })
  },
}

// Optional dependency overrides, e.g. to run the suite against R3F 9 + React 19
const alias = {}
if (process.env.E2E_OVERRIDES) {
  const dir = path.resolve(process.env.E2E_OVERRIDES)
  const pkg = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'))
  for (const name of Object.keys(pkg.dependencies || {})) {
    alias[name] = path.join(dir, 'node_modules', name)
  }
}

// Report resolved versions so a test run records exactly what it tested
function versionOf(name) {
  const base = alias[name] || path.join(root, 'node_modules', name)
  try {
    return JSON.parse(fs.readFileSync(path.join(base, 'package.json'), 'utf8')).version
  } catch {
    return null
  }
}
const versions = {
  target,
  rig: JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).version,
  ...Object.fromEntries(
    [
      'react',
      'react-dom',
      '@react-three/fiber',
      '@react-three/drei',
      'three',
      'lenis',
      'zustand',
      '@14islands/react-page-transitions',
    ].map((n) => [n, versionOf(n)])
  ),
}

let meta = null
let buildErrors = []
const capture = {
  name: 'capture',
  setup(build) {
    build.onEnd((result) => {
      meta = result.metafile || meta
      buildErrors = result.errors.map((e) => e.text)
      if (watch) console.log(`[e2e] build ${buildErrors.length ? 'failed' : 'ok'}`)
    })
  },
}

const options = {
  entryPoints: {
    app: path.join(here, 'fixtures/app.tsx'),
    'scrollbar-only': path.join(here, 'fixtures/scrollbar-only.tsx'),
  },
  outdir,
  bundle: true,
  format: 'esm',
  target: 'es2020',
  jsx: 'automatic',
  sourcemap: true,
  metafile: true,
  minify: false,
  define: { 'process.env.NODE_ENV': process.env.E2E_DEV ? '"development"' : '"production"' },
  alias,
  // overridden packages fall back to the repo's node_modules for everything they don't bring themselves
  nodePaths: [path.join(root, 'node_modules')],
  plugins: [rigPlugin, capture],
  logLevel: 'warning',
}

fs.rmSync(outdir, { recursive: true, force: true })
if (watch) {
  const ctx = await esbuild.context(options)
  await ctx.watch()
} else {
  await esbuild.build(options)
}

// ---------------------------------------------------------------------------
// Generated assets

const crcTable = new Int32Array(256).map((_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c
})
function crc32(buf) {
  let c = -1
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8)
  return (c ^ -1) >>> 0
}
function chunk(type, data) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body))
  return Buffer.concat([len, body, crc])
}
// RGBA png from a pixel function (x, y) => [r, g, b, a]
function png(width, height, pixel) {
  const raw = Buffer.alloc((width * 4 + 1) * height)
  for (let y = 0; y < height; y++) {
    const row = y * (width * 4 + 1)
    for (let x = 0; x < width; x++) {
      const [r, g, b, a = 255] = pixel(x, y)
      raw.set([r, g, b, a], row + 1 + x * 4)
    }
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr.set([8, 6, 0, 0, 0], 8) // 8 bit RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

const assets = {
  // top half red, bottom half blue: reveals flipped textures
  '/assets/split.png': ['image/png', png(64, 64, (x, y) => (y < 32 ? [255, 0, 0] : [0, 0, 255]))],
  // srcset candidates, different sizes and colors
  '/assets/small.png': ['image/png', png(32, 16, () => [0, 255, 0])],
  '/assets/large.png': ['image/png', png(64, 32, () => [255, 0, 255])],
  // Open Sans from three's examples: a WOFF that both Chrome and troika (WebGLText) can parse
  '/assets/testfont.woff': [
    'font/woff',
    fs.readFileSync(
      path.join(
        root,
        'node_modules/three/examples/fonts/open-sans/open-sans-v15-cyrillic-ext_greek_greek-ext_cyrillic_latin_latin-ext_vietnamese-regular.woff'
      )
    ),
  ],
}

const page = (script) => `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>r3f-scroll-rig e2e</title>
    <link rel="stylesheet" href="/${script}.css" />
    <style>
      @font-face { font-family: testfont; src: url(/assets/testfont.woff); }
      html, body { margin: 0; padding: 0; }
      body { font-family: sans-serif; }
    </style>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/${script}.js"></script>
  </body>
</html>`

const types = {
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.map': 'application/json',
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost')
  const send = (status, type, body, headers = {}) => {
    res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store', ...headers })
    res.end(body)
  }

  if (buildErrors.length && !url.pathname.startsWith('/__')) {
    return send(500, 'text/plain', 'Build failed:\n' + buildErrors.join('\n'))
  }
  if (url.pathname === '/' || url.pathname === '/index.html') return send(200, 'text/html', page('app'))
  if (url.pathname === '/scrollbar-only.html') return send(200, 'text/html', page('scrollbar-only'))
  if (url.pathname === '/__meta') return send(200, 'application/json', JSON.stringify(meta))
  if (url.pathname === '/__versions') return send(200, 'application/json', JSON.stringify(versions))
  if (assets[url.pathname]) {
    const [type, body] = assets[url.pathname]
    // cacheable like a real CDN asset: useImageAsTexture relies on the browser cache
    return send(200, type, body, { 'cache-control': 'max-age=3600', 'access-control-allow-origin': '*' })
  }

  const file = path.join(outdir, path.normalize(url.pathname))
  if (!file.startsWith(outdir) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    // missing css is fine (bundle had no css imports)
    if (url.pathname.endsWith('.css')) return send(200, 'text/css', '')
    return send(404, 'text/plain', 'Not found')
  }
  send(200, types[path.extname(file)] || 'application/octet-stream', fs.readFileSync(file))
})

server.listen(port, () => {
  console.log(`[e2e] serving fixtures on http://localhost:${port} (${JSON.stringify(versions)})`)
})
