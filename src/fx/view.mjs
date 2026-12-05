import {checkAssetIntegrity} from './integrity.mjs'
import {faults,baseline,emptyState,applyFixture,runFailure} from './lab.mjs'
import {collectLive,readLive,liveKey} from './live-rates.mjs'
import {currencies,difference,getReplay,saveReplay,resetReplay,demoKey,chartStats,convertAmount} from './model.mjs'
import {sourceFor,compareFields,criterionRows} from './audit.mjs'
const el=id=>document.getElementById(id)
const fmt=v=>v.toLocaleString('ko-KR',{minimumFractionDigits:2,maximumFractionDigits:2})
const bases={USD:'1달러',JPY:'100엔',EUR:'1유로',CNY:'1위안',GBP:'1파운드'}
const unit=c=>'원/'+bases[c.code].replace(/^1(?!\d)/,'')
function delta(v) {
  if(v===null)return '비교 기록 없음'
  if(v===0)return '― 0.00원 보합'
  return (v>0?'▲ ':'▼ ')+fmt(Math.abs(v))+'원 '+(v>0?'상승':'하락')
}
const stamp=v=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul',dateStyle:'short',timeStyle:'medium'}).format(new Date(v))+' KST'
const node=(tag,value)=>{const n=document.createElement(tag);n.textContent=value;return n}
function table(headers,rows) {
  const box=document.createElement('div'), t=document.createElement('table')
  box.className='scroll'
  const head=t.createTHead().insertRow()
  for(const h of headers)head.append(node('th',h))
  const body=t.createTBody()
  for(const values of rows){const tr=body.insertRow();for(const v of values)tr.append(node('td',v))}
  box.append(t);return box
}
async function json(path){const r=await fetch(path);if(!r.ok)throw Error('데이터 읽기 실패');return r.json()}
let history=[],steps=[],selected=currencies[0],mode='DEMO',demoError=''
function plot(points,c=el('chart'),currency=selected){
  const w=c.clientWidth,h=c.clientHeight,scale=devicePixelRatio||1
  if(!w)return
  c.width=w*scale;c.height=h*scale
  if(!points.length){c.setAttribute('aria-label','차트 기록 없음');return}
  const g=c.getContext('2d');g.scale(scale,scale)
  const values=points.map(r=>r.normalized_value),lo=Math.min(...values),hi=Math.max(...values)
  const left=66,right=w-12,top=10,bottom=h-22
  if(points.length===1){
    g.fillStyle='#62e3cb';g.beginPath();g.arc(w/2,h/2,4,0,2*Math.PI);g.fill()
    g.textAlign='center';g.fillText(fmt(values[0]),w/2,h/2-12);g.fillText(points[0].record_date,w/2,bottom+16)
    c.setAttribute('aria-label',currency.name+' 일별 기록 1건 · '+fmt(values[0])+'원');return
  }
  g.font='11px sans-serif';g.fillStyle='#b3c7d8'
  for(const f of [0,.5,1]){const y=top+f*(bottom-top);g.fillText(fmt(hi-f*(hi-lo)),2,y+4);g.strokeStyle='#304156';g.beginPath();g.moveTo(left,y);g.lineTo(right,y);g.stroke()}
  g.beginPath();values.forEach((v,i)=>{const x=left+i*(right-left)/(values.length-1),y=bottom-(v-lo)*(bottom-top)/(hi-lo||1);if(i)g.lineTo(x,y);else g.moveTo(x,y)})
  g.strokeStyle='#62e3cb';g.lineWidth=2.5;g.stroke()
  g.lineTo(right,bottom);g.lineTo(left,bottom);g.closePath()
  const fill=g.createLinearGradient(0,top,0,bottom)
  fill.addColorStop(0,'rgba(80,219,193,.25)');fill.addColorStop(1,'rgba(80,219,193,.02)')
  g.fillStyle=fill;g.fill()
  const tickCount=Math.min(points.length,w<450?3:6)
  const ticks=Array.from({length:tickCount},(_,i)=>Math.round(i*(points.length-1)/(tickCount-1)))
  g.fillStyle='#b3c7d8'
  for(const i of ticks){
    g.textAlign=i===0?'left':i===points.length-1?'right':'center'
    g.fillText(points[i].record_date.slice(5).replace('-','.'),left+i*(right-left)/(points.length-1),h-2)
  }
  c.setAttribute('aria-label',currency.name+' '+points.length+'일 추이, '+currency.unit+', 최저 '+fmt(lo)+', 최고 '+fmt(hi))
}
function render(){
  const rows=steps.at(-1)?.rows??[]
  const rates=rows.length?rows.map(row=>row.reading):history
  const origin=rows.length?'이틀 재생 기록 · '+steps.at(-1).label:'30일 합성 추이 · 마지막 날'
  el('basis').textContent=rates.length?'카드 기준 '+rates.at(-1).record_date+' · '+origin+' · 과제용 합성 환율':'적용할 환율 없음'
  el('cards').replaceChildren()
  for(const c of currencies){
    const data=rates.filter(r=>r.signal_id===c.signal),latest=data.at(-1)
    const b=node('button','');b.className='card';b.setAttribute('aria-pressed',String(c===selected))
    const identity=node('span','');identity.className='identity'
    identity.append(node('b',c.name),node('small',c.code))
    if(c===selected){const check=node('span','✓');check.className='mark';check.setAttribute('aria-hidden','true');identity.append(check)}
    const quote=node('span','');quote.className='quote'
    quote.append(node('small',bases[c.code]+'당'),node('strong',latest?fmt(latest.normalized_value):'—'),node('small','원'))
    const change=difference(data.at(-2),latest)
    const movement=node('span',delta(change));movement.className='change '+(change>0?'up':change<0?'down':'flat')
    movement.setAttribute('aria-label','전일 대비 '+delta(change))
    b.dataset.code=c.code;b.append(identity,quote,movement)
    b.onclick=()=>{selected=c;render();el('cards').querySelector('[aria-pressed=true]').focus({preventScroll:true})}
    el('cards').append(b)
  }
  const points=history.filter(r=>r.signal_id===selected.signal), r=rates.filter(r=>r.signal_id===selected.signal).at(-1)
  el('amount-label').textContent='외화 금액 ('+selected.code+')'
  const amountUnit=bases[selected.code].replace(/^\d+/,'')
  el('amount-unit').textContent=amountUnit
  el('applied').textContent=r?'적용 환율 '+fmt(r.normalized_value)+' '+unit(selected)+' · '+r.record_date+' · '+r.source_name+' · '+origin:'적용할 환율 없음'
  function updateConversion(){
    const input=el('amount').value
    const result=convertAmount(input,r?.normalized_value,selected)
    el('won').textContent=result.message??result.won.toLocaleString('ko-KR')+'원'
    el('formula').textContent=result.message?'':input.trim()+amountUnit+' ÷ '+selected.quantity+' × '+fmt(r.normalized_value)+'원'
  }
  el('amount').oninput=updateConversion
  updateConversion()
  el('detail').textContent=selected.name+' · '+bases[selected.code]+'당 원화'
  el('range').textContent=points.length?points[0].record_date+' – '+points.at(-1).record_date.slice(5):'기록 없음'
  plot(points)
  const stats=chartStats(points)
  el('stats').replaceChildren()
  if(stats)for(const [label,value] of [['최저',stats.min],['최고',stats.max],['평균',stats.mean]]){
    const cell=node('div','');cell.append(node('small',label),node('b',fmt(value)+'원'));el('stats').append(cell)
  }
  const archive=el('history')
  archive.replaceChildren(node('summary',selected.code+' 일별 기록 '+points.length+'건 · 차트 전체 '+history.length+'건'),table(['KST 날짜',unit(selected)],points.map(p=>[p.record_date,fmt(p.normalized_value)])))
  el('metadata').replaceChildren()
  if(r)for(const [label,value] of [['통화',selected.name+' ('+selected.code+')'],['표시 단위',unit(selected)],['출처',r.source_name],['원천 시각',stamp(r.source_time)],['조회 시각',stamp(r.fetched_at)],['KST 날짜',r.record_date]]){
    const block=node('div','');block.append(node('dt',label),node('dd',value));el('metadata').append(block)
  }
  el('count').textContent='전체 '+rows.length+'건 · '+selected.name+' '+rows.filter(row=>row.reading.signal_id===selected.signal).length+'건'
  el('flow').textContent=steps.map(s=>s.label+' '+s.rows.length+'건').join(' → ')
  el('steps').hidden=!steps.length
  el('steps').replaceChildren()
  if(steps.length)el('steps').append(node('summary','시점별 5개 통화 저장값'),table(['가상 시점','저장 건수',...currencies.map(c=>c.quantity+' '+c.code)],steps.map(s=>[s.label,s.rows.length,...currencies.map(c=>fmt(s.rows.filter(row=>row.reading.signal_id===c.signal).at(-1).reading.normalized_value))])))
  el('dailyTitle').textContent=selected.code+' 재생 일별 기록'
  const daily=rows.filter(row=>row.reading.signal_id===selected.signal)
  el('daily').replaceChildren(daily.length?table(['KST 날짜','기록 ID',unit(selected),'전일 대비','기준 수량','단위','출처 URL','원천 시각 (UTC)'],daily.map(({record_id,reading},i)=>[reading.record_date,record_id,fmt(reading.normalized_value)+'원',delta(difference(daily[i-1]?.reading,reading)),selected.quantity,selected.unit,reading.source_url,reading.source_time])):node('p','재생 기록 없음 · 이틀 기록 재생을 눌러 시작하세요.'))
  const dailyTable=el('daily').querySelector('table')
  if(dailyTable){
    const toggle=node('button','출처·시각 전체 보기')
    toggle.setAttribute('aria-expanded','false')
    toggle.onclick=()=>{
      const expanded=dailyTable.classList.toggle('expanded')
      toggle.setAttribute('aria-expanded',String(expanded))
      toggle.textContent=expanded?'간단히 보기':'출처·시각 전체 보기'
    }
    el('daily').append(toggle)
    dailyTable.tHead.rows[0].append(node('th','검증'))
    for(const tr of dailyTable.tBodies[0].rows){
      const day=tr.cells[0].textContent
      const link=node('button','검증 센터에서 확인')
      link.dataset.verify=day
      link.setAttribute('aria-label',selected.code+' '+day+' 검증 센터에서 확인')
      link.onclick=()=>switchMode('AUDIT',day).catch(showError)
      tr.insertCell().append(link)
    }
  }
}
let dashboardCurrency=selected
let liveCurrency=currencies[0],liveAmount='',liveError='',liveBusy=false,liveCard=null,auditOrigin='DEMO'
let lab=emptyState()
let labInputs
let normalPreview
function renderLab(inputs) {
  const panel=el('other')
  const actions=node('div','')
  actions.className='lab-actions'
  for(const [key,label] of faults){
    const button=node('button',label)
    button.dataset.fault=key
    button.setAttribute('aria-pressed',String(lab.log.at(-1)?.fixture_id===inputs[key].fixture_id))
    button.onclick=()=>{lab=runFailure(inputs,key);renderLab(inputs);panel.querySelector('[data-fault="'+key+'"]').focus()}
    actions.append(button)
  }
  const reset=node('button','FIXTURE 초기화');reset.id='lab-reset'
  reset.onclick=()=>{lab=emptyState();renderLab(inputs);el('lab-reset').focus()}
  actions.append(reset)
  panel.replaceChildren(node('h2','장애 대응 실험실'),node('p','장애를 선택하면 평가 상태를 초기화하고 같은 날짜의 정상 조회 두 건부터 재생합니다.'),actions)
  const result=node('div','')
  result.id='lab-result';result.setAttribute('role','status');panel.append(result)
  const row=lab.rows.at(-1)
  if(row){
    const stale=lab.freshness==='stale'
    const value=row.reading.normalized_value+' '+row.reading.unit
    result.append(node('h3',stale?'마지막 정상값 '+value+' · 오래된 값':'복구 완료 · '+value))
    if(stale){
      const retry=node('button','다시 시도')
      retry.id='lab-retry'
      retry.onclick=()=>{
        if(lab.freshness!=='stale')return
        lab=applyFixture(lab,inputs['recover-d2'])
        renderLab(inputs)
        el('lab-result').focus()
      }
      result.append(node('p',lab.reason),retry)
    } else {
      const change=difference(lab.rows.at(-2)?.reading,row.reading)
      result.append(node('p',change===null?'비교 기록 없음':'전일 대비 '+(change>0?'+':'')+change+' '+row.reading.unit))
    }
    result.tabIndex=-1
    const dl=node('dl','')
    for(const [label,value] of [['freshness',lab.freshness],['error_code',lab.error_code],['일별 기록',lab.rows.length+'건'],['record_id',row.record_id],['마지막 정상 조회 시각',stamp(row.last_fetched_at)],['원천 시각',row.reading.source_time===null?'원천 시각 미제공':stamp(row.reading.source_time)]]){
      const pair=node('div','');pair.append(node('dt',label),node('dd',value));dl.append(pair)
    }
    const daily=table(['KST 날짜','record_id','저장값','정상 조회 시각'],lab.rows.map(r=>[r.reading.record_date,r.record_id,r.reading.normalized_value+' '+r.reading.unit,stamp(r.last_fetched_at)]))
    daily.id='lab-daily'
    result.append(dl,node('h3','FIXTURE 일별 기록'),daily,node('h3','RESET 이후 재생 이력'),table(['fixture','보존값','행 수','상태'],lab.log.map(e=>[e.fixture_id,e.value+' '+e.unit,e.count,e.freshness+' / '+e.error_code])))
  } else {
    result.append(node('p','FIXTURE 평가 기록 0건'))
  }
  const preview=node('details','')
  preview.append(node('summary','공식 정상 시나리오 미리보기'),table(['fixture','저장값','건수','상태'],normalPreview.log.map(e=>[e.fixture_id,e.value+' '+e.unit,e.count,e.freshness])))
  panel.append(preview)
}
async function switchMode(next,day=''){
  if(next==='AUDIT')auditOrigin=mode==='LIVE'?'LIVE':'DEMO'
  if(mode==='LIVE'&&next==='AUDIT'){
    const card=el('other').querySelector('[data-live-code="JPY"]')
    liveCard=card?{value:card.querySelector('strong').textContent,time:card.dataset.time}:null
  }
  if(mode==='DEMO'&&next==='AUDIT')dashboardCurrency=selected
  if(mode==='AUDIT'&&next!=='AUDIT')selected=dashboardCurrency
  mode=next;el('message').textContent=''
  document.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===mode)))
  el('demo').hidden=mode!=='DEMO';el('other').hidden=mode==='DEMO'
  el('context').textContent={DEMO:'DEMO · 과제용 합성 환율 · Asia/Seoul',FIXTURE:'FIXTURE · 공식 합성 시험 데이터',LIVE:'LIVE · 실제 환율 저장소',AUDIT:'검증 센터 · 읽기 전용'}[mode]
  if(mode==='DEMO'){el('message').textContent=demoError;render();return}
  el('other').replaceChildren()
  if(mode==='AUDIT'){await openAudit(day);return}
  if(mode==='LIVE'){renderLive();return}
  if(!labInputs){
    const names=[...baseline,'normal-d2','recover-d2',...faults.map(([name])=>name)]
    labInputs=Object.fromEntries(await Promise.all(names.map(async name=>[name,await json('assets/fixtures/'+name+'.json')])))
    normalPreview=[...baseline,'normal-d2'].reduce((s,k)=>applyFixture(s,labInputs[k]),emptyState())
  }
  if(mode===next)renderLab(labInputs)
}
function restoreDemo(){
  try{steps=getReplay(localStorage);demoError=''}
  catch(e){steps=[];demoError='DEMO 기록 복원 실패 · '+e.message+' · 재생 기록 초기화 후 다시 재생하세요.'}
  if(mode==='DEMO'){el('message').textContent=demoError;render()}
}
async function changeDemo(action){
  try{
    // Serialize replay and reset across tabs sharing this origin.
    await navigator.locks.request(demoKey,()=>action(localStorage))
    restoreDemo()
  }catch(e){
    restoreDemo()
    if(!demoError)demoError='DEMO 저장 실패 · '+e.message+' · 저장 공간을 확인하고 다시 시도하세요.'
    if(mode==='DEMO')el('message').textContent=demoError
  }
}
const showError=e=>{el('message').textContent=mode+' 읽기 실패 · '+e.message+' · 해당 모드 원본 파일을 확인하고 다시 여세요.'}
try{
  el('run').onclick=()=>changeDemo(saveReplay)
  el('reset').onclick=()=>changeDemo(resetReplay)
  document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>switchMode(b.dataset.mode).catch(showError))
  history=await json('data/fx/chart.json');restoreDemo()
  window.addEventListener('storage',e=>{if(e.key===demoKey||e.key===null)restoreDemo()})
  window.addEventListener('resize',()=>{if(mode==='DEMO')plot(history.filter(r=>r.signal_id===selected.signal))})
}catch(e){showError(e)}

async function openAudit(initialDay){
  const panel=el('other')
  const back=node('button','대시보드로 돌아가기')
  back.id='audit-back'
  back.onclick=()=>{switchMode(auditOrigin);el(auditOrigin==='LIVE'?'live-amount':'amount')?.focus()}
  const heading=node('div','');heading.className='heading'
  heading.append(node('h2','데이터 무결성 검증 센터'),back)
  panel.replaceChildren(heading)
  const demo=node('section',''),fixture=node('section',''),criteria=node('section','')
  panel.append(demo,fixture,criteria)
  const live=node('section','')
  if(auditOrigin==='LIVE')demo.before(live);else fixture.before(live)
  renderLiveAudit(live)
  const controls=node('div',''),body=node('div','')
  const currency=document.createElement('select'),date=document.createElement('select')
  currency.id='audit-currency';date.id='audit-date'
  for(const c of currencies)currency.add(new Option(c.name+' · '+c.code,c.code))
  currency.value=selected.code
  for(const [label,select] of [['통화 ',currency],['KST 날짜 ',date]]){
    const field=node('label',label);field.append(select);controls.append(field)
  }
  demo.append(node('h3','DEMO · 원본 → 저장 → 화면'),controls,body)
  function compare(){
    let stored=[],problem=''
    try{stored=getReplay(localStorage)}catch(e){problem='저장 기록 읽기 실패 · '+e.message}
    const rows=stored.at(-1)?.rows??[]
    const daily=rows.filter(row=>row.reading.signal_id===selected.signal)
    // Read the actual daily table (also available under DEMO), independently of the storage read above.
    const displayed=[...el('daily').querySelectorAll('tbody tr')].map(tr=>[...tr.cells].map(cell=>cell.textContent))
    const dates=[...new Set([...daily.map(r=>r.reading.record_date),...displayed.map(c=>c[0])])].sort()
    const prior=date.value||initialDay
    date.replaceChildren(...dates.map(d=>new Option(d,d)))
    date.value=dates.includes(prior)?prior:(dates.at(-1)??'')
    date.disabled=!dates.length
    const complete=stored.length===3&&rows.length===10
    body.replaceChildren(node('p',complete?'승인된 DEMO 이틀 시연 완료 · 전체 '+rows.length+'건':'DEMO 이틀 시연 미완료 · DEMO에서 이틀 기록 재생을 실행하세요.'))
    if(problem)body.append(node('p',problem))
    if(!dates.length){body.append(node('p','원본 입력 · 저장 행 · 화면값: 자료 없음'));return}
    const day=date.value, row=daily.find(r=>r.reading.record_date===day)
    const raw=sourceFor(selected,day,Math.max(steps.length,stored.length))
    const cells=displayed.find(c=>c[0]===day)
    const screen=cells?{value:cells[2],quantity:cells[4],unit:cells[5],url:cells[6],time:cells[7]}:null
    const labels={value:'원화 환율',quantity:'기준 수량',unit:'단위',url:'출처 URL',time:'원천 시각 (UTC)'}
    const results=compareFields(raw,row?.reading,screen)
    body.append(node('p','반영 원본 조회 '+(raw?stamp(raw.fetched_at):'자료 없음')+' · 저장 ID '+(row?.record_id??'자료 없음')),
      table(['필드','합성 재생 입력','저장소 재조회','DEMO 일별 표','판정'],results.map(x=>[labels[x.key],...x.values.map(v=>v??'자료 없음'),x.status])))
    const i=daily.indexOf(row)
    if(row&&i>0){
      const previous=daily[i-1].reading
      const change=difference(previous,row.reading)
      const actual=cells?.[3]
      body.append(node('p','전일 대비 · '+fmt(row.reading.normalized_value)+' − '+fmt(previous.normalized_value)+' = '+change?.toFixed(2)+'원 · 화면 '+(actual??'자료 없음')+' · '+(!actual?'자료 없음':delta(change)===actual?'일치':'불일치')))
    }
  }
  currency.onchange=()=>{selected=currencies.find(c=>c.code===currency.value);render();compare()}
  date.onchange=compare
  compare()
  if(initialDay)currency.focus()
  fixture.append(node('h3','FIXTURE · 현재 탭의 실행 근거'))
  const timeout=lab.log.find(e=>e.fixture_id==='T04-TIMEOUT')
  const recovered=lab.log.at(-1)?.fixture_id==='T04-RECOVER-D2'?lab.log.at(-1):null
  if(timeout){
    const events=[timeout,...(recovered?[recovered]:[])]
    fixture.append(table(['재생 입력','저장값','행 수','상태'],events.map(e=>[e.fixture_id,e.value+' '+e.unit,e.count,e.freshness+' / '+e.error_code])))
    if(recovered){
      const change=difference(lab.rows[0].reading,lab.rows[1].reading)
      fixture.append(node('p','저장 행 재계산 · '+lab.rows[1].reading.normalized_value+' − '+lab.rows[0].reading.normalized_value+' = '+(change>0?'+':'')+change+' pt'))
    }else fixture.append(node('p','FIXTURE에서 다시 시도를 누르면 복구 결과를 확인할 수 있습니다.'))
  }else fixture.append(node('p','TIMEOUT 복구 자료 없음 · FIXTURE → 응답 지연 → 다시 시도'))
  const summary=node('p','공식 조건 읽는 중…'), hashes=node('p','공식 파일 무결성 검사 중…'), tests=node('p','자동 테스트 실행 기록 읽는 중…')
  hashes.id='hash-status';hashes.setAttribute('role','status')
  criteria.append(node('h3','현재 탭에서 확인한 공식 조건'),summary,hashes,tests)
  await Promise.all([
    json('assets/criterion-registry.json').then(registry=>{
      const checks=criterionRows(registry,lab),met=checks.filter(r=>r[4]==='확인').length
      summary.textContent='탭의 FIXTURE 재생 이력 기준 · 확인 '+met+'개 · 미확인 '+(checks.length-met)+'개'
      const listing=table(['조건','공식 요구사항','확인 방법','현재 근거','상태'],checks)
      listing.id='audit-registry';criteria.append(listing)
    }).catch(()=>{summary.textContent='공식 조건 읽기 실패 · 검증 센터를 다시 여세요.'}),
    checkAssetIntegrity().then(result=>{
      const failed=result.files.filter(f=>!f.ok)
      hashes.textContent=(failed.length?'무결성 검사 실패':'무결성 검사 완료')+' · SHA-256 및 크기 일치 '+(result.files.length-failed.length)+'/'+result.files.length+' · '+stamp(result.checked_at)+(failed.length?' · '+failed.map(f=>f.path).join(', '):'')
    }).catch(()=>{hashes.textContent='무결성 검사 실패 · 로컬 서버 연결을 확인하고 검증 센터를 다시 여세요.'}),
    json('audit/tests.json').then(result=>{
      tests.textContent='최근 자동 테스트 · node --test 실행 기록 · 통과 '+result.pass+'개 · 실패 '+result.fail+'개 · '+stamp(result.checked_at)
    }).catch(()=>{tests.textContent='자동 테스트 실행 기록 · 자료 없음'})
  ])
}
function liveSeries(state,c){
  return state.rows.filter(row=>row.reading.signal_id===c.signal).map(row=>row.reading).sort((a,b)=>a.record_date.localeCompare(b.record_date))
}
function renderLive(){
  const state=readLive(localStorage),panel=el('other')
  const series=liveSeries(state,liveCurrency),r=series.at(-1),batch=state.days[r?.record_date]
  const source=node('a','Rates By Exchange Rate API');source.href='https://www.exchangerate-api.com';source.target='_blank';source.rel='noopener'
  const refresh=node('button',liveBusy?'조회 중…':liveError?'다시 조회':'실제 환율 조회');refresh.id='live-fetch';refresh.disabled=liveBusy
  const fetchNow=async()=>{
    if(liveBusy)return
    liveBusy=true;renderLive()
    try{await navigator.locks.request(liveKey,()=>collectLive(localStorage));liveError=''}
    catch(e){liveError=navigator.onLine?e.message:'오프라인 · 연결 중단'}
    finally{liveBusy=false;if(mode==='LIVE')renderLive()}
  }
  refresh.onclick=()=>{
    if(!liveError&&batch&&Date.now()<Date.parse(batch.next)){
      status.textContent='다음 원천 갱신 전 · 저장된 실제 환율 사용'
      return
    }
    return fetchNow()
  }
  const status=node('p',liveError?(r?'마지막 정상 환율':'조회 실패 · 저장된 환율 없음')+' · '+liveError:r?'저장된 실제 환율':'저장된 환율 없음')
  status.id='live-status';status.setAttribute('role','status')
  const heading=node('div','');heading.className='heading';heading.append(node('h2','LIVE 원화 환율'),refresh)
  panel.replaceChildren(heading,status,source)
  if(!r)return
  if(!liveError&&Date.now()<Date.parse(batch.next)){
    const force=node('button','원천에 다시 요청');force.id='live-force';force.disabled=liveBusy;force.onclick=fetchNow
    heading.append(force)
  }
  panel.append(node('p','원천 갱신 '+stamp(r.source_time)+' · 실제 조회 '+stamp(r.fetched_at)+' · Asia/Seoul'))
  panel.append(node('p','다음 원천 갱신 예정 '+stamp(batch.next)+(Date.now()<Date.parse(batch.next)?' · 저장한 응답 사용 중':' · 새 응답 조회 가능')))
  const cards=node('div','');cards.className='live-cards'
  for(const c of currencies){
    const data=liveSeries(state,c),last=data.at(-1)
    const b=node('button','');b.className='card';b.dataset.liveCode=c.code;b.dataset.time=last.fetched_at
    b.setAttribute('aria-pressed',String(c===liveCurrency))
    b.append(node('b',c.name+' · '+c.code),node('small',bases[c.code]+'당'),node('strong',fmt(last.normalized_value)+'원'),node('small',data.length===1?'비교할 이전 기록 없음':delta(last.normalized_value-data.at(-2).normalized_value)))
    b.onclick=()=>{liveCurrency=c;renderLive();el('other').querySelector('[aria-pressed=true]').focus()}
    cards.append(b)
  }
  panel.append(cards)
  const calc=node('section',''),label=node('label',liveCurrency.name+' 외화 금액 ('+bases[liveCurrency.code].replace(/^\d+/,'')+')')
  const input=node('input','');input.id='live-amount';input.inputMode='decimal';input.value=liveAmount;label.htmlFor=input.id
  const output=node('output','');output.id='live-won';output.setAttribute('for',input.id)
  const formula=node('p','')
  function calculate(){
    liveAmount=input.value
    const result=convertAmount(liveAmount,r.normalized_value,liveCurrency)
    output.textContent=result.message??result.won.toLocaleString('ko-KR')+'원'
    formula.textContent=result.message?'':liveAmount+' '+liveCurrency.code+' ÷ '+liveCurrency.quantity+' × '+r.normalized_value+'원'
  }
  input.oninput=calculate;calculate()
  const audit=node('button','검증 센터에서 같은 응답 확인');audit.id='live-audit';audit.onclick=()=>switchMode('AUDIT').catch(showError)
  calc.append(node('h3','원화 환산 계산기'),node('p','적용 환율 '+fmt(r.normalized_value)+' '+r.unit+' · '+r.record_date),label,input,output,formula,audit)
  const canvas=node('canvas','');canvas.setAttribute('role','img')
  panel.append(calc,node('h3',liveCurrency.name+' · LIVE 일별 기록 '+series.length+'건'),canvas)
  plot(series,canvas,liveCurrency)
}
function renderLiveAudit(panel){
  panel.append(node('h3','LIVE · 같은 USD 응답에서 100엔 재계산'))
  const state=readLive(localStorage),r=liveSeries(state,currencies.find(c=>c.code==='JPY')).at(-1)
  if(!r){panel.append(node('p','자료 없음 · LIVE에서 실제 환율 조회'));return}
  const batch=state.days[r.record_date],{KRW,JPY}=batch.rates
  const quantity=currencies.find(c=>c.code==='JPY').quantity
  const recomputed=quantity*KRW/JPY
  const shown=liveCard?.time===r.fetched_at?liveCard.value:null
  const match=shown===fmt(r.normalized_value)+'원'&&recomputed===r.normalized_value
  panel.append(node('p','HTTP '+batch.http+' · '+batch.result+' · 기준 '+batch.base_code+' · 수신 '+stamp(batch.fetched_at)),table(['원천 KRW','원천 JPY','100엔 환산식','저장값','LIVE 카드','판정'],[[KRW,JPY,quantity+' × '+KRW+' ÷ '+JPY,r.normalized_value,shown??'자료 없음',shown?(match?'일치':'불일치'):'LIVE에서 확인']]))
}

