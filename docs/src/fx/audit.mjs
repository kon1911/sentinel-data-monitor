import {currencies,phases,reading,difference} from './model.mjs'
export function sourceFor(currency,date,completed) {
  const index=currencies.indexOf(currency)
  if(index<0)return null
  for(const phase of phases.slice(0,completed).reverse()){
    const r=reading(currency,phase.values[index],phase.time)
    if(r.record_date===date)return {...r,quantity:currency.quantity}
  }
  return null
}
export function auditFields(r){
  if(!r)return null
  return {value:r.normalized_value,quantity:r.quantity??Number(/^KRW\/(\d+) /.exec(r.unit)?.[1]),unit:r.unit,url:r.source_url,time:r.source_time}
}
export function compareFields(raw,saved,screen) {
  const original=auditFields(raw),stored=auditFields(saved)
  return ['value','quantity','unit','url','time'].map(key=>{
    const values=[original?.[key],stored?.[key],screen?.[key]]
    let status='자료 없음'
    if(values.every(v=>v!==undefined&&v!==null)){
      const [a,b,c]=values
      const equal=key==='value'?a===b&&Number.isFinite(b)&&c===b.toLocaleString('ko-KR',{minimumFractionDigits:2,maximumFractionDigits:2})+'원':String(a)===String(b)&&String(b)===String(c)
      status=equal?'일치':'불일치'
    }
    return {key,values,status}
  })
}
export function runEvidence(lab){
  const proof=new Map()
  const [a,b,f,recovery]=lab.log
  if(a?.fixture_id!=='T04-NORMAL-D1-A'||b?.fixture_id!=='T04-NORMAL-D1-B')return proof
  if(a.count===1&&b.count===1&&a.record_id===b.record_id&&a.value===100&&b.value===105)
    proof.set('T04-C20','D1-A → D1-B · 동일 ID '+b.record_id+' · 1행')
  const faults=[['T04-TIMEOUT','timeout'],['T04-AUTH-401','auth'],['T04-RATE-429','rate_limit'],['T04-OFFLINE','offline'],['T04-SCHEMA-BREAK','schema_error']]
  faults.forEach(([id,code],i)=>{
    if(f?.fixture_id===id&&f.error_code===code&&f.freshness==='stale')proof.set('T04-C'+(12+i),id+' · stale / '+code)
  })
  const [first,second]=lab.rows
  if(f?.fixture_id==='T04-TIMEOUT'&&f.error_code==='timeout'&&f.freshness==='stale'&&f.count===1&&f.value===105&&
    recovery?.fixture_id==='T04-RECOVER-D2'&&recovery.count===2&&recovery.freshness==='fresh'&&recovery.error_code==='none'&&
    lab.rows.length===2&&first.record_id===b.record_id&&first.reading.record_date==='2026-08-24'&&second.reading.record_date==='2026-08-25'&&second.reading.normalized_value===120&&difference(first.reading,second.reading)===15){
    proof.set('T04-C19','TIMEOUT 후 다시 시도 · stale/timeout 1행 → fresh/none 2행')
    proof.set('T04-C21','8월 24일 행 보존 · 8월 25일 신규 1행 · '+second.record_id)
  }
  return proof
}
const methods={
  public_access:['새 시크릿 창에서 제출한 두 URL 열기','공개 배포·소스 URL 검수 대기'],
  live_and_deterministic:['실제 환율 원자료·일별 행·화면 대조','LIVE 대조표에서 실제 응답 근거 확인 필요'],
  live_receipt_and_review:['실제 조회·봉인 영수증·일별 행·화면 대조','실제 조회 또는 봉인 영수증의 조건별 검수 대기'],
  source_and_runtime_scan:['소스·실행 화면·배포물·최종 제출물 검사','최종 검수 결과 미확보'],
  deterministic_replay:['FIXTURE 실험실에서 지정 입력 재생','해당 조건의 전체 재생 근거 미확보'],
  submission_text:['최종 제출문에서 공식 요구 항목 확인','제출문 미확보'],
  submission_field:['최종 제출 필드와 연결된 URL 확인','제출 필드 미확보']
}
export function criterionRows(registry,lab){
  const proofs=runEvidence(lab)
  return registry.criteria.map(c=>{
    const [method,pending]=methods[c.verification_mode]
    const evidence=proofs.get(c.id)
    return [c.id,c.condition_text_ko,method+(c.fixture_ids.length?' · '+c.fixture_ids.join(', '):''),evidence??pending,evidence?'확인':'미확인']
  })
}

