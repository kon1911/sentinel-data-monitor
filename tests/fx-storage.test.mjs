import test from 'node:test'
import assert from 'node:assert/strict'
import {currencies,phases,reading,replay,upsertBatch,getReplay,savePhase,saveReplay,demoKey} from '../src/fx/model.mjs'
const batch=(i,time=phases[i].time)=>currencies.map((c,n)=>reading(c,phases[i].values[n],time))
function store(){
 const map=new Map()
 return {getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)}
}
test('오후 저장 뒤 오전 재도착: 값·ID·두 조회 시각 유지',()=>{
 const am=upsertBatch([],batch(0)),pm=upsertBatch(am,batch(1))
 assert.deepEqual(upsertBatch(pm,batch(0)),pm)
 pm.forEach((r,i)=>{assert.equal(r.record_id,am[i].record_id);assert.equal(r.first_fetched_at,am[i].reading.fetched_at);assert.equal(r.last_fetched_at,r.reading.fetched_at);assert.equal(r.reading.normalized_value,phases[1].values[i])})
})
test('KST 자정 전후 5건씩, 원천 시각 별도 보존',()=>{
 const before=batch(0,'2026-08-24T14:59:59Z')
 const after=batch(2,'2026-08-24T15:00:00Z')
 after[0].source_time=before[0].source_time
 const rows=upsertBatch(upsertBatch([],before),after)
 assert.equal(rows.length,10)
 assert.deepEqual([...new Set(rows.map(r=>r.reading.record_date))],['2026-08-24','2026-08-25'])
 assert.equal(rows[5].reading.source_time,before[0].source_time)
})
test('다섯 번째 입력 오류: 저장된 다섯 행 전체 보존',()=>{
 const storage=store(),first=savePhase(storage,[],batch(0)),raw=storage.getItem(demoKey)
 for(const change of [{unit:'pt'},{normalized_value:'1800'},{normalized_value:null},{normalized_value:0},{normalized_value:Infinity},{record_id:'extra'},{record_date:'2026-08-25'},{source_time:'2026-02-30T10:00:00Z'}]){
 const inputs=batch(1);Object.assign(inputs[4],change)
 assert.throws(()=>savePhase(storage,first,inputs))
 assert.equal(storage.getItem(demoKey),raw);assert.deepEqual(getReplay(storage),first)
 }
})
test('두 번째 쓰기 실패 후 첫 배치로 복원, 재시도로 완료',()=>{
 const storage=store(),set=storage.setItem
 let writes=0
 storage.setItem=(k,v)=>{if(++writes===2)throw Error('quota');set(k,v)}
 assert.throws(()=>saveReplay(storage),/quota/)
 assert.deepEqual(getReplay(storage),replay().slice(0,1))
 assert.deepEqual(saveReplay(storage),replay())
})
test('STEP 02 스냅샷에서 최초 시각 복구 및 JPY 단위 보존',()=>{
 const old=replay().map(s=>({...s,rows:s.rows.map(({record_id,reading})=>({record_id,reading}))}))
 const storage=store();storage.setItem(demoKey,JSON.stringify(old))
 assert.deepEqual(getReplay(storage),replay())
})
test('손상 JSON 및 불완전 스냅샷 거부, 원문 보존',()=>{
 const storage=store()
 for(const raw of ['{','null',JSON.stringify([{label:phases[0].label,rows:[]}])]){
 storage.setItem(demoKey,raw);assert.throws(()=>saveReplay(storage));assert.equal(storage.getItem(demoKey),raw)
 }
})
