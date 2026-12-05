import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {baseline, faults, applyFixture, emptyState, runFailure} from '../src/fx/lab.mjs'
import {difference} from '../src/fx/model.mjs'
const inputs={}, expected={}
for(const key of [...baseline,'recover-d2','normal-d2',...faults.map(([key])=>key)]){
  const file=new URL('../official-assets/t04-real-information-board-public-v1/fixtures/'+key+'.json',import.meta.url)
  const {expected:oracle,...input}=JSON.parse(await readFile(file))
  inputs[key]=input
  expected[key]=oracle
}
for(const [key] of faults) test('공식 입력 '+key+' · 마지막 정상 행과 시각 보존',()=>{
  const a=applyFixture(emptyState(),inputs[baseline[0]])
  const b=applyFixture(a,inputs[baseline[1]])
  assert.equal(a.rows[0].reading.normalized_value,100)
  assert.equal(b.rows[0].reading.normalized_value,105)
  assert.equal(b.rows[0].record_id,a.rows[0].record_id)
  assert.equal(b.rows[0].reading.source_time,null)
  const actual=runFailure(inputs,key), oracle=expected[key]
  assert.deepEqual(actual.log.map(e=>e.fixture_id),[...baseline,key].map(k=>inputs[k].fixture_id))
  assert.equal(actual.freshness,oracle.freshness)
  assert.equal(actual.error_code,oracle.error_code)
  assert.equal(actual.rows.length,oracle.row_count)
  assert.equal(actual.rows[0].reading.normalized_value,oracle.stored_value)
  assert.equal(actual.rows[0].reading.unit,'pt')
  assert.deepEqual(actual.rows,b.rows)
  assert.equal(actual.rows[0].last_fetched_at,inputs[baseline[1]].payload.fetched_at)
  assert.match(actual.reason,({timeout:/5,000ms · 제한시간 1,500ms/,'auth-401':/HTTP 401/,'rate-429':/Retry-After 60초/,offline:/연결 중단/,'schema-break':/HTTP 200 · 숫자 필드에 문자열 수신/})[key])
})

for(const [key] of faults)test(key+' 실패 상태에서 D2 복구',()=>{
  const failed=runFailure(inputs,key)
  const before=structuredClone(failed.rows[0])
  const recovered=applyFixture(failed,inputs['recover-d2'])
  const oracle=expected['recover-d2']
  assert.deepEqual(recovered.log.slice(0,-1),failed.log)
  assert.equal(recovered.log.at(-1).fixture_id,'T04-RECOVER-D2')
  assert.equal(recovered.freshness,oracle.freshness)
  assert.equal(recovered.error_code,oracle.error_code)
  assert.equal(recovered.reason,'')
  assert.equal(recovered.rows.length,oracle.row_count)
  const [first,next]=recovered.rows
  assert.deepEqual(first,before)
  assert.equal(next.reading.record_date,oracle.record_date)
  assert.equal(next.reading.normalized_value,oracle.stored_value)
  assert.equal(difference(first.reading,next.reading),oracle.delta)
})
test('동일 복구 입력 두 번 처리해도 일별 행과 ID 유지',()=>{
  const first=applyFixture(runFailure(inputs,'timeout'),inputs['recover-d2'])
  const second=applyFixture(first,inputs['recover-d2'])
  assert.deepEqual(second.rows,first.rows)
  assert.equal(second.rows.filter(r=>r.reading.record_date==='2026-08-25').length,1)
})
test('정상 경로 1 → 1 → 2 및 첫 날짜 ID 유지',()=>{
  const result=[...baseline,'normal-d2'].reduce((s,k)=>applyFixture(s,inputs[k]),emptyState())
  assert.deepEqual(result.log.map(e=>e.count),[1,1,2])
  assert.equal(result.log[0].record_id,result.log[1].record_id)
  assert.equal(result.rows[0].record_id,result.log[0].record_id)
  assert.equal(result.rows[1].reading.normalized_value,expected['normal-d2'].stored_value)
})
