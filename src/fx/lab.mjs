import { validateNormalized, upsertValidatedRows } from './model.mjs'

export const faults = [
  ['timeout','응답 지연'], ['auth-401','원천 인증 거절'], ['rate-429','호출 제한'],
  ['offline','오프라인'], ['schema-break','응답 형식 변경']
]
export const baseline = ['normal-d1-a','normal-d1-b']
export const emptyState = () => ({rows:[], log:[], freshness:null, error_code:null, reason:''})

export function applyFixture(state, fixture) {
  const {transport:t, payload, fixture_id, virtual_now} = fixture
  let rows = state.rows
  let error_code = 'none', reason = ''
  if (t.mode === 'offline') {
    error_code = 'offline'; reason = '합성 전송 연결 중단'
  } else if (t.mode === 'timeout' || t.delay_ms > t.deadline_ms) {
    error_code = 'timeout'
    reason = '가상 응답 지연 '+t.delay_ms.toLocaleString('ko-KR')+'ms · 제한시간 '+t.deadline_ms.toLocaleString('ko-KR')+'ms'
  } else if ([401,403].includes(t.status)) {
    error_code = 'auth'; reason = '외부 원천의 HTTP '+t.status+' 거절'
  } else if (t.status === 429) {
    error_code = 'rate_limit'; reason = 'HTTP 429 · Retry-After '+t.headers['retry-after']+'초'
  } else if (t.mode === 'http' && t.status >= 200 && t.status < 300) {
    try {
      validateNormalized(payload)
      rows = upsertValidatedRows(rows,[payload])
    } catch (error) {
      error_code = 'schema_error'; reason = 'HTTP '+t.status+' · '+error.message
    }
  } else {
    throw Error('지원하지 않는 합성 전송 상태')
  }
  const freshness = error_code === 'none' ? 'fresh' : 'stale'
  const row = rows.at(-1)
  const event = {fixture_id, virtual_now, freshness, error_code, count:rows.length,
    value:row?.reading.normalized_value, unit:row?.reading.unit, record_id:row?.record_id}
  return {rows, freshness, error_code, reason, log:[...state.log,event]}
}
export function runFailure(inputs, key) {
  if (!faults.some(([name])=>name===key)) throw Error('등록되지 않은 장애')
  return [...baseline,key].reduce((state,name)=>applyFixture(state,inputs[name]),emptyState())
}
