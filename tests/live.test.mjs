import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { sourceUrl } from '../src/config/live.mjs'
import { normalize, receiptFields } from '../src/core/normalize.mjs'
import { sourceTime, kstDay } from '../src/core/time.mjs'
import { readState, saveSample } from '../src/storage/live.mjs'
import { validateResponse } from '../src/core/validate.mjs'
const input={timezone:'Asia/Seoul',utc_offset_seconds:32400,current:{time:'2026-04-10T00:00',temperature_2m:0},current_units:{temperature_2m:'°C'}}
const sample={url:sourceUrl,status:200,fetched_at:'2026-04-09T15:01:00.000Z',duration_ms:20,body:JSON.stringify(input)}
test('유한한 숫자만 허용',()=>{
  for(const value of ['0',null,NaN,Infinity,-Infinity])assert.throws(()=>validateResponse({...input,current:{temperature_2m:value}}))
  assert.equal(normalize(sample).normalized_value,0)
})
test('단위·시간대·오프셋·current 검증',()=>{
  for(const changes of [{current:null},{current_units:{}},{timezone:'UTC'},{utc_offset_seconds:0}])assert.throws(()=>validateResponse({...input,...changes}))
})
test('HTTP 오류·잘못된 JSON·원천 URL 거부',()=>{
  for(const changes of [{status:429},{body:'?'},{url:'https://example.invalid/'}])assert.throws(()=>normalize({...sample,...changes}))
})
test('서울 현지 원천 시각 파싱',()=>{
  assert.equal(sourceTime('2026-04-10T00:00',32400),'2026-04-09T15:00:00.000Z')
  for(const time of [null,'2026-02-30T12:03','2026-04-10T24:00'])assert.throws(()=>sourceTime(time,32400))
})
test('UTC 날짜와 서울 자정 경계',()=>{
  assert.equal(kstDay('2026-04-09T14:59:59.999Z'),'2026-04-09')
  assert.equal(kstDay('2026-04-09T15:00:00.000Z'),'2026-04-10')
  assert.equal(normalize(sample).record_date,'2026-04-10')
})
test('공식 reading 스키마의 필수 키와 각 속성 제약 대조',async t=>{
  const schema=JSON.parse(await readFile(new URL('../official-assets/t04-real-information-board-public-v1/normalized-reading.schema.json',import.meta.url)))
  const root=await mkdtemp(join(tmpdir(),'sentinel-schema-'))
  t.after(()=>rm(root,{recursive:true,force:true}))
  await saveSample(sample,root)
  const {current,candidate}=await readState(root)
  for(const {reading} of [current,candidate]){
    assert.deepEqual(Object.keys(reading).sort(),[...schema.required].sort())
    for(const [key,spec] of Object.entries(schema.properties)){
      const value=reading[key]
      if(spec.type)assert.equal(typeof value,spec.type)
      if(spec.pattern)assert.match(value,new RegExp(spec.pattern))
      if(spec.minLength)assert.ok(value.length>=spec.minLength)
      if(spec.maxLength)assert.ok(value.length<=spec.maxLength)
      if(spec.const)assert.equal(value,spec.const)
      if(spec.format==='uri')assert.equal(new URL(value).protocol,'https:')
      if(spec.format==='date-time'||(spec.oneOf&&value!==null))assert.equal(new Date(value).toISOString(),value)
    }
    assert.equal(kstDay(reading.fetched_at),reading.record_date)
  }
})
test('격리된 임시 저장소에서 실패·첫 후보·같은 날 갱신·다음 날 분리',async()=>{
  const root=await mkdtemp(join(tmpdir(),'sentinel-unit-'))
  try {
    await assert.rejects(()=>saveSample({...sample,status:500},root))
    assert.equal((await readState(root)).count,0)
    const first=await saveSample(sample,root)
    const next={...sample,fetched_at:'2026-04-09T16:01:00.000Z',body:JSON.stringify({...input,current:{...input.current,temperature_2m:-2}})}
    await saveSample(next,root)
    const state=await readState(root)
    assert.equal(state.count,1)
    assert.equal(state.current.reading.normalized_value,-2)
    assert.deepEqual(state.candidate,first)
    assert.deepEqual(state.candidate.receipt_fields,receiptFields(first.reading))
    await saveSample({...next,fetched_at:'2026-04-10T15:01:00.000Z'},root)
    assert.equal((await readState(root)).count,2)
  } finally { await rm(root,{recursive:true,force:true}) }
})

