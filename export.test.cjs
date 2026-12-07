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
