import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {currencies,chartHistory,phases,reading,replay,applyPhase,difference,toWon,getReplay,saveReplay,resetReplay} from '../src/fx/model.mjs'
import {kstDay} from '../src/core/time.mjs'
const file=async path=>JSON.parse(await readFile(new URL('../'+path,import.meta.url)))
const chart=await file('data/fx/chart.json')
const steps=replay()
test('30일 150건 결정성 및 9필드 스키마',async()=>{
 const schema=await file('official-assets/t04-real-information-board-public-v1/normalized-reading.schema.json')
 assert.deepEqual(chart,chartHistory());assert.equal(chart.length,150)
 for(const c of currencies){const group=chart.filter(r=>r.signal_id===c.signal);assert.equal(new Set(group.map(r=>r.record_date)).size,30)}
 for(const r of [...chart,...steps.flatMap(s=>s.rows.map(row=>row.reading))]){
 assert.deepEqual(Object.keys(r).sort(),[...schema.required].sort());assert.ok(Number.isFinite(r.normalized_value)&&r.normalized_value>0)
 assert.equal(r.unit,currencies.find(c=>c.signal===r.signal_id).unit);assert.equal(r.record_timezone,'Asia/Seoul');assert.equal(r.record_date,kstDay(r.fetched_at));assert.equal(new URL(r.source_url).protocol,'https:');assert.equal(r.source_name,'과제용 합성 환율')
 }
 for(const v of [0,-1,Infinity,NaN,'1'])assert.throws(()=>reading(currencies[0],v,phases[0].time))
})
test('0 → 5 → 5 → 10, 오전과 오후의 다섯 ID 유지',()=>{
 assert.deepEqual(steps.map(s=>s.rows.length),[5,5,10])
 assert.deepEqual(steps[0].rows.map(r=>r.record_id),steps[1].rows.map(r=>r.record_id))
 for(const [i,s] of steps.entries())assert.deepEqual(s.rows.slice(-5).map(r=>r.reading.normalized_value),phases[i].values)
 const ids=new Set(steps[1].rows.map(r=>r.record_id))
 assert.equal(steps[2].rows.filter(r=>!ids.has(r.record_id)).length,5)
 assert.ok(steps[2].rows.every(row=>!chart.some(r=>r.record_date===row.reading.record_date)))
})
for(const [i,c] of currencies.entries())test(c.code+' 전일 대비',()=>{
 const [a,b]=steps[2].rows.filter(r=>r.reading.signal_id===c.signal).map(r=>r.reading)
 assert.equal(difference(a,b),[5.5,-2.5,0,.8,-8][i]);assert.equal(difference(null,a),null)
 assert.equal(difference({...a,unit:'pt'},b),null)
})
test('중복 재생과 모드 격리',async()=>{
 const map=new Map([['fixture','100 pt'],['live','reserved']])
 const store={getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)}
 assert.deepEqual(getReplay(store),[]);assert.deepEqual(saveReplay(store),saveReplay(store))
 const rows=getReplay(store).at(-1).rows
 assert.deepEqual(phases.reduce(applyPhase,rows),rows)
 resetReplay(store);assert.deepEqual(getReplay(store),[])
 assert.deepEqual([...map],[['fixture','100 pt'],['live','reserved']]);assert.deepEqual(await file('data/fx/live.json'),[])
 assert.deepEqual(await file('data/fx/chart.json'),chart)
})
test('100엔 기준과 자정 경계',()=>{
 assert.equal(toWon(10000,927.50,currencies[1]),92750)
 assert.equal(kstDay('2026-08-24T14:59:59.999Z'),'2026-08-24');assert.equal(kstDay('2026-08-24T15:00:00.000Z'),'2026-08-25')
})
