'use strict'
const fs = require('node:fs')
const path = require('node:path')
const files = require('./public-files.json')

function exportSite(source = path.join(__dirname, 'app'), output = path.join(__dirname, 'public-site')) {
  const wanted = new Set(files)
  if (wanted.size !== files.length || !wanted.has('index.html')) throw new Error('Invalid manifest')
  const entries = files.map(name => {
    if (!/^[\w.-]+(?:\/[\w.-]+)*$/.test(name) || name.split('/').some(part => part.startsWith('.'))) throw new Error('Invalid path')
    const file = path.resolve(source, name)
    if (fs.realpathSync(file) !== file || !fs.statSync(file).isFile()) throw new Error('Indirect resource')
    return [name, fs.readFileSync(file)]
  })
  fs.mkdirSync(output, { recursive: true })
  if (fs.realpathSync(output) !== path.resolve(output)) throw new Error('Indirect output')
  // Refuse stale or unrelated files. Never clean an arbitrary caller directory.
  function check(dir, prefix = '') {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const name = prefix + entry.name
      const file = path.join(dir, entry.name)
      if (entry.isDirectory() && files.some(f => f.startsWith(name + '/'))) check(file, name + '/')
      else if (!entry.isFile() || !wanted.has(name) || fs.statSync(file).nlink !== 1) throw new Error('Unexpected public entry: ' + name)
    }
  }
  check(output)
  for (const [name, bytes] of entries) {
    const file = path.join(output, name)
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, bytes)
  }
  check(output)
}
if (require.main === module) exportSite()
module.exports = exportSite
