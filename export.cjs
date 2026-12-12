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
  const changes = entries.filter(([name, bytes]) => {
    const file = path.join(output, name)
    return !fs.existsSync(file) || !bytes.equals(fs.readFileSync(file))
  })
  if (!changes.length) return

  // Keep incomplete writes and recovery copies outside the hosting root.
  const stage = fs.mkdtempSync(path.join(path.dirname(path.resolve(output)), '.resume-export-'))
  const replaced = []
  let keepBackups = false
  try {
    const prepared = changes.map(([name, bytes]) => {
      const file = path.join(output, name)
      const pending = path.join(stage, 'next', name)
      fs.mkdirSync(path.dirname(pending), { recursive: true })
      const backup = fs.existsSync(file) ? path.join(stage, 'previous', name) : null
      const mode = backup ? fs.statSync(file).mode & 0o777 : 0o666
      fs.writeFileSync(pending, bytes, { mode })
      if (backup) {
        fs.mkdirSync(path.dirname(backup), { recursive: true })
        fs.copyFileSync(file, backup)
      }
      return { file, pending, backup }
    })
    check(output)
    for (const entry of prepared) {
      fs.mkdirSync(path.dirname(entry.file), { recursive: true })
      fs.renameSync(entry.pending, entry.file)
      replaced.push(entry)
    }
    check(output)
  } catch (error) {
    const failures = []
    for (const { file, backup } of replaced.reverse()) {
      try {
        if (backup) fs.renameSync(backup, file)
        else fs.unlinkSync(file)
      } catch (failure) {
        failures.push(failure)
      }
    }
    if (failures.length) {
      keepBackups = true
      throw new AggregateError([error, ...failures], 'Export recovery incomplete. Backups retained in ' + stage)
    }
    throw error
  } finally {
    if (!keepBackups) fs.rmSync(stage, { recursive: true, force: true })
  }
}
if (require.main === module) exportSite()
module.exports = exportSite
