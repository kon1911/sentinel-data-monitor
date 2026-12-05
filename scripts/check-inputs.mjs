import { lstat } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { fileURLToPath } from 'node:url'

// Accept the directory containing the original ZIP and its three loose documents.
const project = fileURLToPath(new URL('../', import.meta.url))
const directory = resolve(process.argv[2] ?? join(project, 'official-assets'))
const names = [
  't04-real-information-board-public-v1.zip',
  'README.md',
  'public-contract.json',
  'asset-manifest.json'
]

console.log(directory)
for (const name of names) {
  try {
    const entry = await lstat(join(directory, name))
    if (entry.isFile()) {
      console.log('FOUND', name, entry.size, 'bytes')
    } else {
      console.error('INVALID', name, 'expected regular file')
      process.exitCode = 1
    }
  } catch (error) {
    console.error(error.code === 'ENOENT' ? 'MISSING' : error.code, name)
    process.exitCode = 1
  }
}
