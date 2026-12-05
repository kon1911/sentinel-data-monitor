import test from 'node:test'
import assert from 'node:assert/strict'
import {collectLive,readLive,liveKey,api} from '../src/fx/live-rates.mjs'
import {currencies,convertAmount} from '../src/fx/model.mjs'
const example=()=>({result:'success',base_code:'USD',time_last_update_unix:1787529600,time_next_update_unix:1787616000,
  rates:{USD:1,KRW:1500,JPY:160,EUR:.75,CNY:7.5,GBP:.5,EXTRA:123}})
const first='2026-08-24T14:59:59.000Z'
function setup(){
  const map=new Map()
  return {getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)}
}
function put(storage,raw=example(),time=first){
  return collectLive(storage,async url=>{assert.equal(url,api);return Response.json(raw)},()=>time)
}
test('단일 응답 환율 방향·100엔·최소 원천값',async()=>{
  const result=await put(setup())
  assert.deepEqual(result.rows.map(r=>r.reading.normalized_value),[1500,937.5,2000,200,3000])
  assert.equal(convertAmount('10,000',result.rows[1].reading.normalized_value,currencies[1]).won,93750)
  assert.equal(result.rows[0].reading.source_time,new Date(example().time_last_update_unix*1000).toISOString())
  assert.equal(Object.keys(result.days['2026-08-24'].rates).length,6)
})
test('통화 누락과 잘못된 분모·KRW는 전체 배치 거부',async()=>{
  const s=setup();await put(s);const before=s.getItem(liveKey)
  for(const v of [0,null,-1,'160',undefined]){
    for(const code of ['JPY','KRW','EUR','CNY','GBP']){
      const raw=example();raw.rates[code]=v
      await assert.rejects(put(s,raw));assert.equal(s.getItem(liveKey),before)
    }
  }
})
test('기준 통화·USD=1·결과·갱신 시각 검증',async()=>{
  for(const bad of [{base_code:'KRW'},{result:'error'},{rates:{...example().rates,USD:.9}},{time_last_update_unix:null},{time_next_update_unix:1}]){
    const s=setup();await assert.rejects(put(s,{...example(),...bad}));assert.equal(readLive(s).rows.length,0)
  }
})
test('같은 날 재조회는 ID를 보존하고 원천 스냅샷과 함께 교체',async()=>{
  const s=setup(),old=await put(s),data=example();data.rates.KRW=1601.234567
  const next=await put(s,data,'2026-08-24T14:59:59.900Z')
  assert.deepEqual(next.rows.map(r=>r.record_id),old.rows.map(r=>r.record_id))
  assert.equal(next.rows[1].reading.normalized_value,100*1601.234567/160)
  assert.equal(next.days['2026-08-24'].rates.KRW,1601.234567)
})
test('KST 자정 이후 캐시만 열면 기존 날짜·시각 유지, 실제 수신만 새 날짜 생성',async t=>{
  const s=setup(),old=await put(s)
  t.mock.timers.enable({apis:['Date'],now:new Date('2026-08-24T15:01:00Z')})
  assert.deepEqual(readLive(s),old);assert.equal(Object.keys(readLive(s).days).length,1)
  const next=await put(s,example(),new Date().toISOString())
  assert.equal(next.rows.length,10);assert.ok(next.days['2026-08-25'])
})
test('HTTP 429·잘못된 JSON·네트워크 실패 전후 내용 보존 및 재시도',async()=>{
  const s=setup()
  for(const initialized of [false,true]){
    if(initialized)await put(s)
    const before=s.getItem(liveKey)
    for(const request of [async()=>new Response('',{status:429}),async()=>new Response('{'),async()=>{throw Error('offline')}]){
      await assert.rejects(collectLive(s,request));assert.equal(s.getItem(liveKey),before)
    }
  }
  assert.equal((await put(s)).rows.length,5)
})

