import { mkdir, writeFile, readFile, readdir, mkdtemp, rename, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { randomUUID, createHash } from 'node:crypto'
import { normalize, receiptFields } from '../core/normalize.mjs'
export const liveRoot = fileURLToPath(new URL('../../data/live/', import.meta.url))
const json = value => JSON.stringify(value, null, 2) + '\n'
const load = async path => JSON.parse(await readFile(path, 'utf8'))
async function publishOnce(root, to, record) {
  const stage = await mkdtemp(join(root,'.publish-'))
  try {
    await writeFile(join(stage,'record.json'),json(record))
    try { await rename(stage,to) } catch (error) {
      if (!['EEXIST','ENOTEMPTY','EPERM','EACCES'].includes(error.code)) throw error
      const previous = await load(join(to,'record.json'))
      if (previous.record_id !== record.record_id) throw error
    }
  } finally { await rm(stage,{recursive:true,force:true}) }
}
export async function publishDaily(record,root = liveRoot) {
  const daily = join(root,'daily',record.record_id)
  await publishOnce(root,daily,record)
  const first = await load(join(daily,'record.json'))
  await publishOnce(root,join(root,'evidence',record.record_id),first)
}
export async function saveSample(sample, root = liveRoot) {
  const reading = normalize(sample)
  const day = reading.record_date
  const id = reading.fetched_at.replaceAll(':','-') + '_' + randomUUID()
  for (const dir of ['observations','daily','evidence']) await mkdir(join(root, dir), {recursive:true})
  const stage = await mkdtemp(join(root, '.pending-'))
  const observation = join(root, 'observations', id)
  const record = { record_id:reading.signal_id + '-' + day, observation_id:id, reading,
    receipt_fields:receiptFields(reading), receipt_status:'PENDING',
    http_status:sample.status, response_ms:sample.duration_ms,
    raw_sha256:createHash('sha256').update(sample.body).digest('hex') }
  try {
    await writeFile(join(stage,'raw.json'), sample.body)
    await writeFile(join(stage,'normalized.json'), json(reading))
    await writeFile(join(stage,'record.json'), json(record))
    await rename(stage, observation)
  } finally { await rm(stage,{recursive:true,force:true}) }
  await publishDaily(record,root)
  return record
}
async function names(path) {
  try { return (await readdir(path)).sort() } catch (e) { if (e.code === 'ENOENT') return []; throw e }
}
export async function readState(root = liveRoot) {
  const days = await names(join(root,'daily'))
  const ids = await names(join(root,'observations'))
  if (!ids.length || !days.length) return { current:null, candidate:null, count:0 }
  const latestDir = join(root,'observations',ids.at(-1))
  const current = await load(join(latestDir,'record.json'))
  const raw = await load(join(latestDir,'raw.json'))
  const normalized = await load(join(latestDir,'normalized.json'))
  const candidate = await load(join(root,'daily',days[0],'record.json'))
  return { current, raw, normalized, candidate, count:days.length }
}
