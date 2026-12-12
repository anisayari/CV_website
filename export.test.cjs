'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const files = require('./public-files.json')
const exportSite = require('./export.cjs')

test('a new source file stays private and an unexpected output fails closed', t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'public-test-'))
  t.after(() => {
    const real = fs.realpathSync(root)
    if (path.dirname(real) !== fs.realpathSync(os.tmpdir()) || !path.basename(real).startsWith('public-test-')) throw new Error('Unexpected temporary path')
    fs.rmSync(real, { recursive: true, force: true })
  })
  const source = path.join(root, 'app')
  const dest = path.join(root, 'site')
  for (const name of files) {
    fs.mkdirSync(path.dirname(path.join(source, name)), { recursive: true })
    fs.copyFileSync(path.join(__dirname, 'app', name), path.join(source, name))
  }
  fs.writeFileSync(path.join(source, 'private.txt'), 'not public')
  exportSite(source, dest)
  exportSite(source, dest)
  assert.ok(!fs.existsSync(path.join(dest, 'private.txt')))
  for (const file of files) assert.deepEqual(fs.readFileSync(path.join(dest, file)), fs.readFileSync(path.join(source, file)))
  fs.writeFileSync(path.join(dest, 'private.txt'), 'foreign')
  assert.throws(() => exportSite(source, dest), /Unexpected public entry/)
  assert.equal(fs.readFileSync(path.join(dest, 'private.txt'), 'utf8'), 'foreign')
})

test('all local assets and responsive candidates are exported and used', () => {
  const page = fs.readFileSync(path.join(__dirname, 'app', 'index.html'), 'utf8')
  const assets = new Set(['index.html'])
  for (const [, url] of page.matchAll(/\b(?:src|href)="([^"]+)"/g)) {
    if (!url.startsWith('#') && !url.startsWith('https://')) assets.add(url)
  }
  for (const [, candidates] of page.matchAll(/\bsrcset="([^"]+)"/g)) {
    for (const item of candidates.split(',')) assets.add(item.trim().split(/\s+/)[0])
  }
  assert.deepEqual(assets, new Set(files))
  for (const [image] of page.matchAll(/<img\b[^>]*>/g)) {
    assert.match(image, /\balt="[^"]*"/)
    assert.match(image, /\bwidth="[1-9]\d*"/)
    assert.match(image, /\bheight="[1-9]\d*"/)
  }
})

test('in-page links have unambiguous destinations, including keyboard navigation', () => {
  const page = fs.readFileSync(path.join(__dirname, 'app', 'index.html'), 'utf8')
  const ids = [...page.matchAll(/\bid="([^"]+)"/g)].map(match => match[1])
  assert.equal(new Set(ids).size, ids.length)
  const links = [...page.matchAll(/\bhref="#([^"]*)"/g)].map(match => match[1])
  assert.equal(links[0], 'resume')
  for (const id of links) assert.ok(ids.includes(id), 'Missing destination #' + id)
})

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'resume-export-'))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  const source = path.join(root, 'app')
  const dest = path.join(root, 'site')
  for (const file of files) {
    fs.mkdirSync(path.dirname(path.join(source, file)), { recursive: true })
    fs.writeFileSync(path.join(source, file), 'previous')
  }
  exportSite(source, dest)
  return { root, source, dest }
}

test('a failed stylesheet write leaves the previous complete site readable', t => {
  const { root, source, dest } = fixture(t)
  for (const file of ['index.html', 'styles.css']) fs.writeFileSync(path.join(source, file), 'new')
  const write = fs.writeFileSync
  t.mock.method(fs, 'writeFileSync', (file, bytes, ...options) => {
    if (path.basename(file) === 'styles.css') {
      write(file, 'partial', ...options)
      throw new Error('simulated disk full')
    }
    write(file, bytes, ...options)
  })
  assert.throws(() => exportSite(source, dest), /disk full/)
  for (const file of files) assert.equal(fs.readFileSync(path.join(dest, file), 'utf8'), 'previous')
  assert.deepEqual(fs.readdirSync(root).sort(), ['app', 'site'])
})

test('interrupted replacement restores old files and removes only newly exported ones', t => {
  const { source, dest } = fixture(t)
  fs.unlinkSync(path.join(dest, 'index.html'))
  for (const file of files) fs.writeFileSync(path.join(source, file), 'updated')
  const rename = fs.renameSync
  let interrupted = false
  t.mock.method(fs, 'renameSync', (from, to) => {
    if (!interrupted && to === path.join(dest, files[2])) {
      interrupted = true
      throw new Error('simulated replacement failure')
    }
    rename(from, to)
  })
  assert.throws(() => exportSite(source, dest), /replacement failure/)
  assert.equal(fs.existsSync(path.join(dest, 'index.html')), false)
  for (const file of files.slice(1)) assert.equal(fs.readFileSync(path.join(dest, file), 'utf8'), 'previous')
  exportSite(source, dest)
  for (const file of files) assert.equal(fs.readFileSync(path.join(dest, file), 'utf8'), 'updated')
})

test('repeating an export leaves identical files untouched', t => {
  const { source, dest } = fixture(t)
  const write = t.mock.method(fs, 'writeFileSync')
  exportSite(source, dest)
  assert.equal(write.mock.callCount(), 0)
})

test('if recovery itself fails, retain the previous version outside the public directory', t => {
  const { root, source, dest } = fixture(t)
  for (const file of ['index.html', 'styles.css']) fs.writeFileSync(path.join(source, file), 'new')
  const rename = fs.renameSync
  let calls = 0
  t.mock.method(fs, 'renameSync', (from, to) => {
    if (++calls > 1) throw new Error('simulated unavailable directory')
    rename(from, to)
  })
  assert.throws(() => exportSite(source, dest), error =>
    error instanceof AggregateError && error.errors.length === 2 && error.message.includes(root)
  )
  const stage = fs.readdirSync(root).find(file => file.startsWith('.resume-export-'))
  assert.ok(stage)
  assert.equal(fs.readFileSync(path.join(root, stage, 'previous/index.html'), 'utf8'), 'previous')
  assert.equal(fs.readdirSync(dest).some(file => file.startsWith('.')), false)
})
