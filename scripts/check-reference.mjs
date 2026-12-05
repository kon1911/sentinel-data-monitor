import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'

const root = new URL('../official-assets/t04-real-information-board-public-v1/', import.meta.url)
const bytes = path => readFileSync(new URL(path, root))
const json = path => JSON.parse(bytes(path))
const manifest = json('asset-manifest.json')
assert.equal(manifest.self_excluded, 'asset-manifest.json')
console.log('Official manifest entries:', manifest.files.length, '(request expected 16)')
assert.equal(new Set(manifest.files.map(file => file.path.toLowerCase())).size, manifest.files.length)
assert.ok(manifest.files.every(file => ![manifest.self_excluded, manifest.delivery_archive.path].includes(file.path)))
for (const file of manifest.files) {
  const content = bytes(file.path)
  const digest = createHash('sha256').update(content).digest('hex')
  assert.equal(content.length, file.bytes, file.path)
  assert.equal(digest, file.sha256, file.path)
  console.log('PASS', file.path, file.bytes, content.length, file.sha256, digest)
}
for (const name of ['README.md', 'public-contract.json', 'asset-manifest.json']) {
  assert.ok(bytes(name).equals(bytes('../' + name)), name)
  console.log('PASS byte comparison', name)
}
const contract = json('public-contract.json')
assert.equal(contract.package_id, 'aleph-t04-real-information-board-public-contract-v2')
assert.equal(contract.contract_version, '2.0.0')
assert.equal(contract.task_id, 'T04')
assert.equal(contract.condition_count, 35)
const criteria = json(contract.condition_registry).criteria
assert.deepEqual(criteria.map(c => c.id).sort(), Array.from({ length: 35 }, (_, i) => 'T04-C' + String(i + 1).padStart(2, '0')))
assert.ok(criteria.every(c => c.required))
const fc = contract.fixture_contract
assert.equal(fc.version, '1.1.0')
const fm = json(fc.manifest)
assert.equal(fm.contract_version, fc.version)
assert.deepEqual(fm.fixtures.map(f => 'fixtures/' + f.file).sort(), [...fc.fixture_files].sort())
const fixtures = new Map()
for (const entry of fm.fixtures) {
  const f = json('fixtures/' + entry.file)
  assert.equal(f.contract_version, fc.version)
  assert.equal(f.fixture_id, entry.fixture_id)
  fixtures.set(f.fixture_id, f)
}
assert.equal(fixtures.size, 9)
// The reviewed reference uses CommonJS. Load its original bytes independently of package.json's ESM setting.
const context = { module: { exports: {} }, URL }
runInNewContext(bytes(fc.reference_adapter).toString('utf8'), context)
const adapter = context.module.exports
const sequences = [
  ['normal', fc.success_sequence],
  ...fc.failure_fixtures.map(id => [id, [...fc.failure_baseline_sequence, id]]),
  ['recovery', fc.recovery_sequence]
]
for (const [name, ids] of sequences) {
  let state = adapter.resetEvaluationState()
  assert.equal(state.daily_readings.length, 0)
  assert.equal(state.current_reading, null)
  const recordIds = new Map()
  for (const id of ids) {
    const f = fixtures.get(id)
    const before = state
    state = adapter.runFixture(before, f)
    const e = f.expected
    assert.equal(state.status.freshness, e.freshness)
    assert.equal(state.status.error_code, e.error_code)
    assert.ok(adapter.validateStatus(state.status))
    assert.equal(state.last_run.virtual_now, f.virtual_now)
    assert.equal(state.last_run.retry_after_seconds, Number(f.transport.headers['retry-after']) || null)
    assert.equal(state.daily_readings.length, e.row_count)
    assert.equal(state.current_reading.normalized_value, e.stored_value)
    const row = state.daily_readings.at(-1)
    assert.equal(row.normalized_value, e.stored_value)
    assert.equal(state.last_delta, e.delta)
    if (e.freshness === 'stale') {
      assert.deepEqual(state.current_reading, before.current_reading)
      assert.deepEqual(state.daily_readings, before.daily_readings)
    } else {
      assert.equal(row.record_date, e.record_date)
      assert.equal(row.unit, f.payload.unit)
      assert.equal(state.daily_readings.filter(r => r.record_date === e.record_date).length, 1)
      if (e.same_record_id_as) assert.equal(row.record_id, recordIds.get(e.same_record_id_as))
      if (e.delta !== null) {
        assert.equal(state.last_comparison.direction, 'increase')
        assert.equal(state.last_comparison.unit, row.unit)
      }
      recordIds.set(id, row.record_id)
    }
    console.log('PASS', name, id, state.status.freshness, state.status.error_code, row.normalized_value, row.unit, 'rows', e.row_count, 'delta', state.last_delta, row.record_id)
  }
}
