// Type-checks every entry of the published package the way an app resolves it: from the packed tarball, under the
// bundler and node10 module resolutions. The e2e tsconfig maps the entries to src/ through `paths`, so it can't catch a
// wrong path in package.json or in the scrollbar/ and powerups/ folders.
//
// Not covered: node16/nodenext. The emitted .d.ts files use relative imports without extensions, which ESM consumers
// can't resolve (TS2834), and CommonJS consumers can't import the ESM-only declarations (TS1479). That holds for every
// entry and needs a change to the build output.
//
// node test/package/check-types.mjs

import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '../..')
// inside the repo, so react, three and lenis resolve from its node_modules
const tmp = join(root, 'test/package/.tmp')
const pkg = join(tmp, 'node_modules/@14islands/r3f-scroll-rig')

rmSync(tmp, { recursive: true, force: true })
mkdirSync(pkg, { recursive: true })
// own package scope: without it the consumer would import the repo itself by name (self-reference), not the tarball
writeFileSync(join(tmp, 'package.json'), JSON.stringify({ name: 'consumer', private: true }))

const [{ filename }] = JSON.parse(
  execFileSync('npm', ['pack', '--json', '--pack-destination', tmp], { cwd: root, encoding: 'utf8' })
)
execFileSync('tar', ['-xzf', join(tmp, filename), '-C', pkg, '--strip-components=1'])

let failed = false

// Every path in the manifests must be in the tarball. The scrollbar/ and powerups/ folders serve resolvers that ignore
// `exports` (node10, older bundlers and test runners)
const targets = (value) => (typeof value === 'string' ? [value] : Object.values(value).flatMap(targets))
const manifests = [
  { dir: '.', fields: (json) => [json.main, json.module, json.types, ...targets(json.exports)] },
  ...['scrollbar', 'powerups'].map((dir) => ({ dir, fields: (json) => [json.main, json.module, json.types] })),
]
for (const { dir, fields } of manifests) {
  const json = JSON.parse(readFileSync(join(pkg, dir, 'package.json'), 'utf8'))
  for (const path of fields(json)) {
    if (!existsSync(join(pkg, dir, path))) {
      failed = true
      console.log(`FAILED  ${join(dir, 'package.json')}: ${path} is not in the package`)
    }
  }
}

const entries = {
  '@14islands/r3f-scroll-rig': ['GlobalCanvas', 'ScrollScene', 'useScrollRig', 'useTracker'],
  '@14islands/r3f-scroll-rig/scrollbar': ['SmoothScrollbar', 'useScrollbar', 'useTracker'],
  '@14islands/r3f-scroll-rig/powerups': ['ParallaxScrollScene', 'StickyScrollScene', 'WebGLImage', 'WebGLText'],
}

// Under skipLibCheck, an export whose declaration is missing, or whose .d.ts has an import that doesn't resolve, comes
// through untyped without an error. Reading a missing property errors only on a typed export: the directive stays used.
const consumer = Object.entries(entries)
  .map(([entry, names], i) => {
    const imports = `import { ${names.map((name) => `${name} as e${i}_${name}`).join(', ')} } from '${entry}'`
    const checks = names.map((name) => `// @ts-expect-error\ne${i}_${name}.notExported`)
    return [imports, ...checks].join('\n')
  })
  .join('\n')
writeFileSync(join(tmp, 'consumer.ts'), consumer)

/** The output of tsc, empty without errors */
function typeCheck(tsconfig) {
  try {
    execFileSync('npx', ['--yes', '-p', 'typescript@5', 'tsc', '-p', tsconfig], { cwd: tmp, encoding: 'utf8' })
    return ''
  } catch (error) {
    if (!error.stdout) throw error
    return error.stdout
  }
}

const resolutions = [
  { moduleResolution: 'bundler', module: 'esnext' },
  { moduleResolution: 'node10', module: 'commonjs' },
]

for (const { moduleResolution, module } of resolutions) {
  const tsconfig = `tsconfig.${moduleResolution}.json`
  const compilerOptions = {
    module,
    moduleResolution,
    target: 'es2022',
    strict: true,
    noEmit: true,
    skipLibCheck: true,
    // the powerups declarations default-import React
    esModuleInterop: true,
    types: [],
  }
  writeFileSync(join(tmp, tsconfig), JSON.stringify({ compilerOptions, files: ['consumer.ts'] }, null, 2))
  const errors = typeCheck(tsconfig)
  if (errors) failed = true
  console.log(errors ? `FAILED  ${moduleResolution}\n${errors}` : `ok      ${moduleResolution}`)

  // skipLibCheck also hides a name that a .d.ts uses and nothing declares: it becomes `any` in the app. Check the
  // declarations themselves too, and leave out errors in those of other packages
  const strict = `tsconfig.${moduleResolution}.declarations.json`
  writeFileSync(
    join(tmp, strict),
    JSON.stringify({ compilerOptions: { ...compilerOptions, skipLibCheck: false }, files: ['consumer.ts'] }, null, 2)
  )
  const own = typeCheck(strict)
    .split('\n')
    .filter((line) => line.startsWith('node_modules/@14islands/r3f-scroll-rig/'))
  if (own.length) failed = true
  console.log(
    own.length
      ? `FAILED  ${moduleResolution} declarations\n${own.join('\n')}`
      : `ok      ${moduleResolution} declarations`
  )
}

if (failed) process.exit(1)
rmSync(tmp, { recursive: true, force: true })
