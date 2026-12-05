const el = id => document.getElementById(id)
const kst = value => new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',dateStyle:'medium',timeStyle:'medium',hour12:false}).format(new Date(value)) + ' KST'
function render(state) {
  if (!state.current) { el('status').textContent='데이터 없음 · 새로고침으로 실제 기온을 조회하세요.'; return }
  const {current, raw, normalized, candidate} = state
  const r = current.reading
  const display = r.normalized_value + ' ' + r.unit
  el('value').textContent = display
  const url = document.createElement('a')
  url.href = r.source_url
  url.textContent = r.source_url
  el('meta').replaceChildren()
  for (const [name,value] of [['출처',r.source_name],['원천 URL',url],['원천 데이터 시각',kst(r.source_time)],['조회 시각',kst(r.fetched_at)],['기준 시간대',r.record_timezone],['기록 날짜',r.record_date],['일별 기록 수',state.count+'건']]) {
    const dt=document.createElement('dt'), dd=document.createElement('dd')
    dt.textContent=name
    dd.append(value)
    el('meta').append(dt,dd)
  }
  const values = [[raw.current.temperature_2m,raw.current_units.temperature_2m],[normalized.normalized_value,normalized.unit],[r.normalized_value,r.unit]]
  const match = values.every(([value,unit])=>value===r.normalized_value && unit===r.unit) && el('value').textContent===display
  el('compare').textContent=values.map(([v,u],i)=>['원본','정규화','저장'][i]+' '+v+' '+u).concat(['화면 '+display,match?'일치':'불일치']).join('  /  ')
  el('candidate').textContent=JSON.stringify(candidate.receipt_fields,null,2)
  el('copy').disabled=false
  el('status').textContent='정상 수신 기록 · '+kst(r.fetched_at)
}
async function update(refresh=false) {
  el('refresh').disabled=true
  try {
    const res=await fetch(refresh?'/refresh':'/state',refresh?{method:'POST',headers:{'x-sentinel-refresh':'1'}}:{})
    const state=await res.json()
    if (!res.ok) throw Error(state.error || '응답 오류')
    render(state)
  } catch (err) { el('status').textContent='조회 실패 · '+err.message+' · 마지막 정상값을 유지합니다.' }
  finally { el('refresh').disabled=false }
}
el('refresh').onclick=()=>update(true)
el('copy').onclick=async()=>{try {await navigator.clipboard.writeText(el('candidate').textContent);el('copied').textContent=' 복사했습니다.'}catch{el('copied').textContent=' 위 JSON을 선택해 복사하세요.'}}
await update()
