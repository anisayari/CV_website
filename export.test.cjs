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
