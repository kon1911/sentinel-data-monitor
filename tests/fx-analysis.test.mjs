import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {currencies,replay,chartStats,convertAmount} from '../src/fx/model.mjs'
const chart=JSON.parse(await readFile(new URL('../data/fx/chart.json',import.meta.url)))
const final=replay().at(-1).rows
for(const [i,c] of currencies.entries())test(c.code+' 저장 환율 환산 및 차트 30건 통계',()=>{
  const points=chart.filter(r=>r.signal_id===c.signal)
  const r=final.filter(row=>row.reading.signal_id===c.signal).at(-1).reading
  assert.equal(c.quantity,c.code==='JPY'?100:1)
  assert.equal(convertAmount(c.code==='JPY'?'10,000':'100',r.normalized_value,c).won,[140550,92750,152000,19380,179200][i])
  const stats=chartStats(points)
  assert.equal(points.length,30)
  const [min,max,totalCents]=[[1396.36,1398.40,4192440],[927.26,929.37,2785020],[1515.90,1518.32,4551600],[190.02,192.75,574680],[1795.52,1798.16,5390760]][i]
  assert.equal(stats.min,min);assert.equal(stats.max,max);assert.ok(Math.abs(stats.mean-totalCents/3000)<1e-9)
})
test('환율 없음, 빈 입력, 0, 음수, 비숫자 및 잘못된 구분자',()=>{
  const convert=s=>convertAmount(s,1405.5,currencies[0])
  assert.equal(convert('0').won,0)
  assert.equal(convert(' ').message,'외화 금액 입력 대기')
  assert.equal(convertAmount('100',undefined,currencies[0]).message,'적용할 환율 없음')
  for(const input of ['-1','abc','1,00','Infinity'])assert.deepEqual(convert(input),{message:'0 이상의 숫자를 입력하세요.'})
  assert.equal(convert('1').won,1406)
})
test('평균의 소수점 정밀도를 표시 전까지 유지',()=>{
  assert.equal(chartStats([1,2,2].map(normalized_value=>({normalized_value}))).mean,5/3)
})
