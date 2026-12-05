import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {auditFields,compareFields,criterionRows,sourceFor} from '../src/fx/audit.mjs'
import {currencies,replay} from '../src/fx/model.mjs'
import {applyFixture,emptyState} from '../src/fx/lab.mjs'
const read=path=>JSON.parse(readFileSync(new URL('../official-assets/t04-real-information-board-public-v1/'+path,import.meta.url)))
const jpy=currencies[1],day='2026-08-25',raw=sourceFor(jpy,day,3)
const saved=replay().at(-1).rows.find(r=>r.reading.signal_id===jpy.signal&&r.reading.record_date===day).reading
const screen={value:'927.50원',quantity:'100',unit:'KRW/100 JPY',url:'https://sentinel.invalid/demo/jpy',time:'2026-08-25T00:00:00.000Z'}
test('오후 원본 선택 및 모든 필드 일치',()=>{
 assert.equal(sourceFor(jpy,'2026-08-24',1).normalized_value,929)
 assert.equal(sourceFor(jpy,'2026-08-24',3).normalized_value,930)
 assert.ok(compareFields(raw,saved,screen).every(r=>r.status==='일치'))
})
test('저장 숫자와 두 자리 원화 문자열',()=>{
 assert.equal(saved.normalized_value,927.5)
 assert.equal(compareFields(raw,saved,screen)[0].status,'일치')
 assert.equal(compareFields(raw,saved,{...screen,value:'927.51원'})[0].status,'불일치')
})
test('1엔과 100엔 불일치',()=>{
 const copy={...screen,quantity:'1',unit:'KRW/1 JPY'}
 assert.deepEqual(compareFields(raw,saved,copy).slice(1,3).map(r=>r.status),['불일치','불일치'])
})
test('원본 누락과 빈 저장소',()=>{
 assert.equal(sourceFor(jpy,day,0),null);assert.equal(auditFields(null),null)
 assert.ok(compareFields(null,saved,screen).every(r=>r.status==='자료 없음'))
 assert.ok(compareFields(null,null,null).every(r=>r.status==='자료 없음'))
})
test('공식 35개 고유 ID 및 실행 근거 제한',()=>{
 const registry=read('criterion-registry.json')
 const before=criterionRows(registry,emptyState())
 assert.deepEqual(before.map(r=>r[0]).sort(),Array.from({length:35},(_,i)=>'T04-C'+String(i+1).padStart(2,'0')))
 assert.ok(before.every(r=>r[4]==='미확인'))
 const lab=['normal-d1-a','normal-d1-b','timeout','recover-d2'].reduce((state,key)=>applyFixture(state,read('fixtures/'+key+'.json')),emptyState())
 assert.deepEqual(criterionRows(registry,lab).filter(r=>r[4]==='확인').map(r=>r[0]),['T04-C12','T04-C19','T04-C20','T04-C21'])
})
