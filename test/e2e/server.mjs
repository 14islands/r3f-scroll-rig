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
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(here, '../..')
const port = Number(process.env.E2E_PORT || 4173)
const outdir = path.join(here, '.out', String(port)) // several servers can run next to each other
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
  const dir = path.resolve(root, process.env.E2E_OVERRIDES) // relative to the repo root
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

// The examples of the agent skill are written for apps, which don't import React for JSX (the library does) and use a
// current three.js. The repo's three.js has the old name for the color space chunk
const examplesPlugin = {
  name: 'examples',
  setup(build) {
    const chunk = Number(versions.three.split('.')[1]) < 154 ? 'encodings_fragment' : 'colorspace_fragment'
    build.onLoad({ filter: /[\\/]skills[\\/].*\.tsx$/ }, (args) => ({
      contents:
        '/** @jsxRuntime automatic */' + fs.readFileSync(args.path, 'utf8').replaceAll('colorspace_fragment', chunk),
      loader: 'tsx',
    }))
  },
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
    // three.js has WebGPURenderer as an export of its own from r171
    ...(Number(versions.three.split('.')[1]) >= 171 && { webgpu: path.join(here, 'fixtures/webgpu.tsx') }),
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
  plugins: [examplesPlugin, rigPlugin, capture],
  logLevel: 'warning',
}

fs.rmSync(outdir, { recursive: true, force: true })
if (watch) {
  const ctx = await esbuild.context(options)
  await ctx.watch()
} else {
  await esbuild.build(options)
}

// The /ssr page: the same component for node and for the browser. React in development mode reports hydration mismatches
let ssr = null
async function buildSsr() {
  const shared = {
    ...options,
    entryPoints: { ssr: path.join(here, 'fixtures/ssr.tsx') },
    define: { 'process.env.NODE_ENV': '"development"' },
    metafile: false,
    plugins: [rigPlugin],
  }
  const node = {
    stdin: {
      contents: `import { renderToString } from 'react-dom/server'
        import { createElement } from 'react'
        import { App } from ${JSON.stringify(path.join(here, 'fixtures/ssr.tsx'))}
        export const html = () => renderToString(createElement(App))`,
      resolveDir: here,
    },
    entryPoints: undefined,
    outdir: undefined,
    outfile: path.join(outdir, 'node/ssr.cjs'),
    platform: 'node',
    format: 'cjs',
    // an override is a folder, so its `exports` don't count, and `main` of old three.js is a UMD file marked as a module
    mainFields: ['module', 'main'],
  }
  await Promise.all([esbuild.build(shared), esbuild.build({ ...shared, ...node })])
  const { default: module } = await import(pathToFileURL(node.outfile).href)
  return module.html()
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
  // Open Sans (@fontsource): a WOFF that both Chrome and troika (WebGLText) can parse
  '/assets/testfont.woff': [
    'font/woff',
    fs.readFileSync(path.join(root, 'node_modules/@fontsource/open-sans/files/open-sans-latin-400-normal.woff')),
  ],
}

// Uncompressed KTX2 (R8G8B8A8_SRGB, one level). Loads through KTX2Loader without the basis transcoder.
function ktx2(width, height, [r, g, b, a = 255]) {
  const samples = [0, 1, 2, 15] // R, G, B, A channel ids
  const dfdBlock = Buffer.alloc(24 + samples.length * 16)
  dfdBlock.writeUInt32LE(0, 0) // vendorId 0 (Khronos), descriptorType 0 (basic)
  dfdBlock.writeUInt16LE(2, 4) // version 1.3
  dfdBlock.writeUInt16LE(dfdBlock.length, 6)
  dfdBlock.set([1, 1, 2, 0], 8) // RGBSDA model, BT709 primaries, sRGB transfer, straight alpha
  dfdBlock.set([0, 0, 0, 0], 12) // texel block 1x1x1x1
  dfdBlock[16] = 4 // bytes per plane
  samples.forEach((channel, i) => {
    const o = 24 + i * 16
    dfdBlock.writeUInt16LE(i * 8, o) // bit offset
    dfdBlock[o + 2] = 7 // bit length - 1
    dfdBlock[o + 3] = channel === 15 ? channel | 0x40 : channel // alpha is linear
    dfdBlock.writeUInt32LE(0, o + 8)
    dfdBlock.writeUInt32LE(255, o + 12)
  })
  const dfd = Buffer.concat([Buffer.alloc(4), dfdBlock])
  dfd.writeUInt32LE(dfd.length, 0)
  const pixels = Buffer.alloc(width * height * 4)
  for (let i = 0; i < pixels.length; i += 4) pixels.set([r, g, b, a], i)

  const headerSize = 12 + 36 + 32 + 24 // identifier, header, index, one level
  const dfdOffset = headerSize
  const dataOffset = Math.ceil((dfdOffset + dfd.length) / 16) * 16
  const out = Buffer.alloc(dataOffset + pixels.length)
  Buffer.from([0xab, 0x4b, 0x54, 0x58, 0x20, 0x32, 0x30, 0xbb, 0x0d, 0x0a, 0x1a, 0x0a]).copy(out, 0)
  // vkFormat 43 = R8G8B8A8_SRGB, typeSize, width, height, depth, layers, faces, levels, supercompression
  ;[43, 1, width, height, 0, 0, 1, 1, 0].forEach((v, i) => out.writeUInt32LE(v, 12 + i * 4))
  out.writeUInt32LE(dfdOffset, 48)
  out.writeUInt32LE(dfd.length, 52)
  // no key/value or supercompression data
  out.writeBigUInt64LE(BigInt(dataOffset), 80)
  out.writeBigUInt64LE(BigInt(pixels.length), 88)
  out.writeBigUInt64LE(BigInt(pixels.length), 96)
  dfd.copy(out, dfdOffset)
  pixels.copy(out, dataOffset)
  return out
}

// Unit quad (-0.5..0.5) with an unlit material and a base color texture at `image`
function gltf(image) {
  const pos = new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0])
  const uv = new Float32Array([0, 1, 1, 1, 1, 0, 0, 0])
  const idx = new Uint16Array([0, 1, 2, 0, 2, 3])
  const bin = Buffer.concat([Buffer.from(pos.buffer), Buffer.from(uv.buffer), Buffer.from(idx.buffer)])
  return JSON.stringify({
    asset: { version: '2.0' },
    extensionsUsed: ['KHR_materials_unlit'],
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0, name: 'quad' }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0, TEXCOORD_0: 1 }, indices: 2, material: 0 }] }],
    materials: [{ pbrMetallicRoughness: { baseColorTexture: { index: 0 } }, extensions: { KHR_materials_unlit: {} } }],
    textures: [{ source: 0 }],
    images: [{ uri: image }],
    buffers: [{ byteLength: bin.length, uri: 'data:application/octet-stream;base64,' + bin.toString('base64') }],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: 48 },
      { buffer: 0, byteOffset: 48, byteLength: 32 },
      { buffer: 0, byteOffset: 80, byteLength: 12 },
    ],
    accessors: [
      { bufferView: 0, componentType: 5126, count: 4, type: 'VEC3', min: [-0.5, -0.5, 0], max: [0.5, 0.5, 0] },
      { bufferView: 1, componentType: 5126, count: 4, type: 'VEC2' },
      { bufferView: 2, componentType: 5123, count: 6, type: 'SCALAR' },
    ],
  })
}

// Generated assets, for the preloader specs:
//   /assets/solid/ff00ff-64x32.png    solid color png
//   /assets/solid/ff00ff-64x32.ktx2   solid color uncompressed ktx2
//   /assets/blob-100000.bin           that many bytes
//   /assets/quad.gltf?image=<url>     textured quad (image URL relative to /assets/, as GLTFLoader resolves it)
function generated(url) {
  let m = url.pathname.match(/^\/assets\/solid\/([0-9a-f]{6})-(\d+)x(\d+)\.(png|ktx2)$/)
  if (m) {
    const n = parseInt(m[1], 16)
    const rgb = [(n >> 16) & 255, (n >> 8) & 255, n & 255]
    const [w, h] = [Number(m[2]), Number(m[3])]
    return m[4] === 'png' ? ['image/png', png(w, h, () => rgb)] : ['image/ktx2', ktx2(w, h, rgb)]
  }
  m = url.pathname.match(/^\/assets\/blob-(\d+)\.bin$/)
  if (m) {
    const body = Buffer.alloc(Number(m[1]))
    for (let i = 0; i < body.length; i++) body[i] = (i * 2654435761) >>> 24
    return ['application/octet-stream', body]
  }
  if (url.pathname === '/assets/quad.gltf') {
    return ['model/gltf+json', Buffer.from(gltf(url.searchParams.get('image') || 'solid/00ffff-32x32.png'))]
  }
  // basis transcoder, self hosted like an app should (r148+ ships it in examples/jsm/libs/basis)
  m = url.pathname.match(/^\/basis\/(basis_transcoder\.(js|wasm))$/)
  if (m) {
    const dirs = ['examples/jsm/libs/basis', 'examples/js/libs/basis']
    for (const dir of dirs) {
      const file = path.join(alias.three || path.join(root, 'node_modules/three'), dir, m[1])
      if (fs.existsSync(file)) return [m[2] === 'js' ? 'text/javascript' : 'application/wasm', fs.readFileSync(file)]
    }
  }
  return null
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

// Asset responses take two query params, so specs can control ordering:
//   delay=ms   wait before sending the headers
//   kbps=N     stream the body at N kB/s (Content-Length is sent upfront, so loaders see progress)
async function sendAsset(req, res, url, type, body) {
  const delay = Number(url.searchParams.get('delay') || 0)
  const kbps = Number(url.searchParams.get('kbps') || 0)
  if (delay) await sleep(delay)
  if (req.destroyed) return
  res.writeHead(200, {
    'content-type': type,
    'content-length': body.length,
    // cacheable like a real CDN asset: useImageAsTexture relies on the browser cache
    'cache-control': 'max-age=3600',
    'access-control-allow-origin': '*',
    // lets the page read transfer sizes from the Resource Timing API
    'timing-allow-origin': '*',
  })
  if (!kbps) return res.end(body)
  const step = Math.max(1, Math.round((kbps * 1000) / 20)) // 20 chunks per second
  for (let i = 0; i < body.length; i += step) {
    if (req.destroyed) return
    res.write(body.subarray(i, i + step))
    await sleep(50)
  }
  res.end()
}

const page = (script, html = '') => `<!doctype html>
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
    <div id="root">${html}</div>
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
  if (url.pathname === '/webgpu.html') return send(200, 'text/html', page('webgpu'))
  if (url.pathname === '/ssr') {
    // built on the first request: most runs don't need it
    ssr ??= buildSsr()
    return ssr.then(
      (html) => send(200, 'text/html', page('ssr', html)),
      (error) => send(500, 'text/plain', String(error.stack || error))
    )
  }
  if (url.pathname === '/__meta') return send(200, 'application/json', JSON.stringify(meta))
  if (url.pathname === '/__versions') return send(200, 'application/json', JSON.stringify(versions))
  const asset = assets[url.pathname] || generated(url)
  if (asset) return sendAsset(req, res, url, asset[0], asset[1])
  if (url.pathname.startsWith('/assets/') && url.searchParams.has('delay')) {
    return sleep(Number(url.searchParams.get('delay'))).then(() => send(404, 'text/plain', 'Not found'))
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
