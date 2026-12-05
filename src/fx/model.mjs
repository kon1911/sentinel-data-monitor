import { kstDay } from '../core/time.mjs'
export const currencies = [
  ['USD','미국 달러',1],['JPY','일본 엔',100],['EUR','유로',1],
  ['CNY','중국 위안',1],['GBP','영국 파운드',1]
].map(([code,name,quantity])=>({code,name,quantity,signal:'fx-'+code.toLowerCase()+(quantity===100?'100':'')+'-krw',unit:'KRW/'+quantity+' '+code}))
export const phases = [
  {label:'1일차 오전',time:'2026-08-24T09:00:00+09:00',values:[1398,929,1518,192.5,1798]},
  {label:'1일차 오후',time:'2026-08-24T16:00:00+09:00',values:[1400,930,1520,193,1800]},
  {label:'2일차',time:'2026-08-25T09:00:00+09:00',values:[1405.5,927.5,1520,193.8,1792]}
]
export function reading(currency,value,time) {
  if (!Number.isFinite(value)||value<=0) throw Error('양수 환율이 필요합니다.')
  const instant=new Date(time).toISOString()
  return {signal_id:currency.signal,normalized_value:value,unit:currency.unit,source_name:'과제용 합성 환율',
    source_url:'https://sentinel.invalid/demo/'+currency.code.toLowerCase(),source_time:instant,
    fetched_at:instant,record_timezone:'Asia/Seoul',record_date:kstDay(instant)}
}
export function chartHistory() {
  const shifts=[-4,2,1,-3,5,2,-1,4,-2,1]
  return Array.from({length:30},(_,day)=>currencies.map((currency,i)=>{
    const cents=Math.round(phases[0].values[i]*100)+(day-29)*(i+4)+shifts[(day+i)%shifts.length]*(i+12)
    return reading(currency,cents/100,Date.UTC(2026,6,1+day,7))
  })).flat()
}
const fields=['signal_id','normalized_value','unit','source_name','source_url','source_time','fetched_at','record_timezone','record_date']
function timestamp(value) {
  if(typeof value!=='string'||!/^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/i.test(value)) throw Error('시간대가 포함된 시각이 필요합니다.')
  const millis=Date.parse(value)
  const day=value.slice(0,10)
  if(!Number.isFinite(millis)||new Date(day+'T00:00:00Z').toISOString().slice(0,10)!==day) throw Error('유효하지 않은 날짜입니다.')
  return millis
}
export function validateNormalized(r) {
  if(!r||Object.keys(r).length!==fields.length||!fields.every(f=>Object.hasOwn(r,f)))throw Error('정규화 필드는 정확히 9개여야 합니다.')
  if(typeof r.signal_id!=='string'||r.signal_id.length>100||!/^[a-z0-9][a-z0-9._-]*$/.test(r.signal_id))throw Error('signal_id 오류')
  if(typeof r.unit!=='string'||!r.unit.trim()||[...r.unit].length>24)throw Error('단위 오류')
  if(!Number.isFinite(r.normalized_value))throw Error(typeof r.normalized_value==='string'?'숫자 필드에 문자열 수신':'유한한 숫자 필요')
  if(typeof r.source_name!=='string'||!r.source_name.trim()||[...r.source_name].length>120)throw Error('출처 이름 오류')
  if(typeof r.source_url!=='string'||!/^https:\/\/[^\s]+$/.test(r.source_url)||!new URL(r.source_url).hostname)throw Error('HTTPS 출처 주소 오류')
  if(r.source_time!==null)timestamp(r.source_time)
  if(r.record_timezone!=='Asia/Seoul'||r.record_date!==kstDay(timestamp(r.fetched_at)))throw Error('KST 기록 날짜 오류')
}
export function validateReading(r) {
  validateNormalized(r)
  const currency=currencies.find(c=>c.signal===r.signal_id)
  if(!currency||r.unit!==currency.unit)throw Error('통화 또는 기준 단위 오류')
  if(r.normalized_value<=0)throw Error('양수 환율이 필요합니다.')
}
const dailyKey=r=>r.signal_id+'-'+r.record_date
export function upsertBatch(rows,batch) {
  batch.forEach(validateReading)
  if(batch.length!==5||new Set(batch.map(r=>r.signal_id)).size!==5||new Set(batch.map(r=>r.record_date)).size!==1)throw Error('같은 날짜의 다섯 통화가 필요합니다.')
  return upsertValidatedRows(rows,batch)
}
export function upsertValidatedRows(rows,batch) {
  const result=new Map(rows.map(row=>[dailyKey(row.reading),row]))
  for(const r of batch){
    const key=dailyKey(r), old=result.get(key)
    if(old && timestamp(r.fetched_at)<=timestamp(old.last_fetched_at))continue
    result.set(key,{record_id:old?.record_id??key,first_fetched_at:old?.first_fetched_at??r.fetched_at,last_fetched_at:r.fetched_at,reading:r})
  }
  return [...result.values()]
}
export function applyPhase(rows,phase) {
  return upsertBatch(rows,currencies.map((c,i)=>reading(c,phase.values[i],phase.time)))
}
export function difference(previous,current) {
  if(!previous||previous.signal_id!==current.signal_id||previous.unit!==current.unit||previous.record_date>=current.record_date)return null
  return (Math.round(current.normalized_value*100)-Math.round(previous.normalized_value*100))/100
}
export function toWon(amount,rate,currency) {
  return amount/currency.quantity*rate
}
export function chartStats(points) {
  if (!points.length) return null
  const values=points.map(r=>r.normalized_value)
  return {min:Math.min(...values),max:Math.max(...values),mean:values.reduce((a,b)=>a+b,0)/values.length}
}
export function convertAmount(input,rate,currency) {
  if (!Number.isFinite(rate)||rate<=0) return {message:'적용할 환율 없음'}
  const text=input.trim()
  if (!text) return {message:'외화 금액 입력 대기'}
  if (!/^(?:(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d*)?|\.\d+)$/.test(text)) return {message:'0 이상의 숫자를 입력하세요.'}
  const amount=Number(text.replaceAll(',',''))
  const won=Math.round(toWon(amount,rate,currency))
  if (!Number.isSafeInteger(won)) return {message:'환산할 수 있는 범위의 금액을 입력하세요.'}
  return {won}
}
export function replay() {
  let rows=[]
  return phases.map(phase=>{rows=applyPhase(rows,phase);return {label:phase.label,rows}})
}
export const demoKey='sentinel-fx.demo.replay.v1'
export function getReplay(storage) {
  return restoreSteps(JSON.parse(storage.getItem(demoKey)??'[]'))
}
function restoreSteps(saved) {
  if(!Array.isArray(saved)||saved.length>phases.length)throw Error('재생 단계 형식 오류')
  let prior=new Map()
  return saved.map((step,i)=>{
    if(step.label!==phases[i].label||!Array.isArray(step.rows)||step.rows.length!==(i===2?10:5))throw Error('재생 단계 또는 행 수 오류')
    const seen=new Map()
    const rows=step.rows.map(row=>{
      const r=row.reading
      validateReading(r)
      const key=dailyKey(r),old=prior.get(key)
      if(row.record_id!==key||seen.has(key))throw Error('일별 기록 ID 오류')
      const first=Object.hasOwn(row,'first_fetched_at')?row.first_fetched_at:(old?.first_fetched_at??r.fetched_at)
      const last=Object.hasOwn(row,'last_fetched_at')?row.last_fetched_at:r.fetched_at
      if(last!==r.fetched_at||timestamp(first)>timestamp(last)||kstDay(first)!==r.record_date||
        (old&&(first!==old.first_fetched_at||timestamp(last)<timestamp(old.last_fetched_at))))throw Error('저장 시각 오류')
      const restored={record_id:key,first_fetched_at:first,last_fetched_at:last,reading:r}
      seen.set(key,restored)
      return restored
    })
    if([...prior.keys()].some(key=>!seen.has(key)))throw Error('기존 일별 행 누락')
    const dates=[...new Set(rows.map(row=>row.reading.record_date))]
    if(dates.length!==(i===2?2:1)||dates.some(d=>rows.filter(row=>row.reading.record_date===d).length!==5))throw Error('통화별 일별 행 누락')
    prior=seen
    rows.sort((a,b)=>a.reading.record_date.localeCompare(b.reading.record_date))
    return {label:step.label,rows}
  })
}
export function savePhase(storage,steps,batch) {
  const phase=phases[steps.length]
  if(!phase)throw Error('재생이 완료되었습니다.')
  const rows=upsertBatch(steps.at(-1)?.rows??[],batch)
  const next=restoreSteps([...steps,{label:phase.label,rows}])
  storage.setItem(demoKey,JSON.stringify(next))
  return next
}
export function saveReplay(storage) {
  let steps=getReplay(storage)
  for(const phase of phases.slice(steps.length)){
    const batch=currencies.map((c,i)=>reading(c,phase.values[i],phase.time))
    steps=savePhase(storage,steps,batch)
  }
  return steps
}
export function resetReplay(storage) {storage.removeItem(demoKey)}

